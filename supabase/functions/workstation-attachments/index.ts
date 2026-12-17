import { createClient } from "npm:@supabase/supabase-js@2";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@5";

const PROJECT_ID = Deno.env.get("FIREBASE_PROJECT_ID") ?? "workstation-43811";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeysRaw = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
let defaultSecretKey = "";
try { defaultSecretKey = JSON.parse(secretKeysRaw).default ?? ""; } catch { /* legacy/manual secret fallback below */ }
const SUPABASE_SECRET_KEY = defaultSecretKey ||
  Deno.env.get("SUPABASE_SECRET_KEY") ||
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const BUCKET = Deno.env.get("ATTACHMENTS_BUCKET") ?? "workstation-attachments";
const MAX_BYTES = 25 * 1024 * 1024;
const ALLOWED_MODULES = new Set([
  "documents", "inspection", "maintenance", "stocktake", "tasks",
  "equipment-movement", "tool-measurement", "special-tools", "consumables",
]);
const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic",
  "application/pdf", "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const jwks = createRemoteJWKSet(new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"));
const corsOrigin = "https://shiftpaystudio.github.io";
const ROOT_OWNER_UID = "teACHgF4LPWK3L3pV11dkDDtbkf1";

function headers(origin: string | null, extra: Record<string, string> = {}) {
  const allowedOrigin = origin === corsOrigin ? corsOrigin : (origin === null ? corsOrigin : "null");
  return {
    "access-control-allow-origin": allowedOrigin,
    "access-control-allow-methods": "GET,POST,OPTIONS",
    "access-control-allow-headers": "authorization,content-type,x-file-name,x-file-type,x-file-size",
    "access-control-max-age": "86400",
    "vary": "Origin",
    "cache-control": "no-store",
    ...extra,
  };
}
function json(data: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: headers(origin, { "content-type": "application/json; charset=utf-8" }),
  });
}
function segment(value: string | null): value is string {
  return !!value && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}
function safeFilename(value: string) {
  return value.replace(/[\\/\x00-\x1f\x7f]/g, "_").slice(0, 180) || "attachment";
}
function firestoreString(document: any, key: string) {
  return document?.fields?.[key]?.stringValue ?? "";
}
function firestoreBool(document: any, key: string) {
  return document?.fields?.[key]?.booleanValue === true;
}
async function getFirestoreDocument(token: string, path: string) {
  const url = "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(PROJECT_ID) + "/databases/(default)/documents/" + path;
  const response = await fetch(url, { headers: { authorization: "Bearer " + token } });
  if (!response.ok) {
    if (response.status === 404) return null;
    throw new Error("Unable to verify the signed-in user's company access.");
  }
  return await response.json();
}
async function authorize(request: Request) {
  const bearer = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!bearer) throw new Error("Sign in is required.");
  const { payload } = await jwtVerify(bearer, jwks, {
    issuer: "https://securetoken.google.com/" + PROJECT_ID,
    audience: PROJECT_ID,
  });
  const uid = String(payload.sub ?? "");
  if (!uid || (payload.user_id && payload.user_id !== uid)) throw new Error("Firebase session is invalid.");
  const account = await getFirestoreDocument(bearer, "accounts/" + encodeURIComponent(uid));
  const companyId = firestoreString(account, "companyId");
  if (!account || !companyId || !firestoreBool(account, "active")) {
    // The single developer owner can still work with legacy root-level records.
    // Files are isolated to this UID and cannot be accessed by company members.
    if (uid === ROOT_OWNER_UID) return { uid, companyId: "root-" + uid, role: "owner" };
    throw new Error("An active company account is required.");
  }
  const member = await getFirestoreDocument(
    bearer,
    "companies/" + encodeURIComponent(companyId) + "/members/" + encodeURIComponent(uid),
  );
  if (!firestoreBool(member, "active")) {
    if (uid === ROOT_OWNER_UID) return { uid, companyId, role: "owner" };
    throw new Error("An active company membership is required.");
  }
  const role = firestoreString(member, "role");
  if (!["owner", "staff", "user", "viewer"].includes(role)) throw new Error("This account role cannot access attachments.");
  return { uid, companyId, role };
}
function storageClient() {
  if (!SUPABASE_URL || !SUPABASE_SECRET_KEY || !PROJECT_ID) {
    throw new Error("Attachment storage is not configured by the administrator.");
  }
  return createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
function objectPath(companyId: string, module: string, recordId: string, fileId: string) {
  return companyId + "/" + module + "/" + recordId + "/" + fileId;
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get("origin");
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: headers(origin) });
  }
  if (origin && origin !== corsOrigin) {
    return json({ error: "Origin is not allowed." }, 403, origin);
  }
  try {
    const user = await authorize(request);
    const url = new URL(request.url);
    const supabase = storageClient();

    if (request.method === "POST" && url.pathname.endsWith("/upload")) {
      const module = url.searchParams.get("module");
      const recordId = url.searchParams.get("recordId");
      if (!module || !ALLOWED_MODULES.has(module) || !segment(recordId)) {
        return json({ error: "Invalid attachment module or record ID." }, 400, origin);
      }
      const mimeType = (request.headers.get("x-file-type") ?? "").split(";")[0].toLowerCase();
      const size = Number(request.headers.get("x-file-size") ?? "0");
      let fileName = "attachment";
      try {
        fileName = safeFilename(decodeURIComponent(request.headers.get("x-file-name") ?? "attachment"));
      } catch {
        return json({ error: "Invalid file name." }, 400, origin);
      }
      if (!ALLOWED_TYPES.has(mimeType)) return json({ error: "This file type is not allowed." }, 415, origin);
      if (!Number.isSafeInteger(size) || size < 1 || size > MAX_BYTES) {
        return json({ error: "Each file must be between 1 byte and 25 MB." }, 413, origin);
      }
      const fileId = crypto.randomUUID();
      const path = objectPath(user.companyId, module, recordId, fileId);
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUploadUrl(path);
      if (error || !data?.token) throw new Error(error?.message ?? "Could not prepare a secure upload.");
      return json({
        id: fileId, module, recordId, fileName, mimeType, size,
        path, uploadToken: data.token,
        url: url.origin + url.pathname.replace(/\/upload$/, "") +
          "/file/" + encodeURIComponent(module) + "/" + encodeURIComponent(recordId) + "/" + encodeURIComponent(fileId),
      }, 200, origin);
    }

    const shareMatch = url.pathname.match(/\/share-file\/([a-zA-Z0-9_-]{1,100})\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f-]{36})$/i);
    if (request.method === "POST" && shareMatch) {
      const [, module, recordId, fileId] = shareMatch;
      if (!ALLOWED_MODULES.has(module)) return json({ error: "Invalid attachment module." }, 400, origin);
      const expirySeconds = 31536000;
      let storagePath = objectPath(user.companyId, module, recordId, fileId);
      let { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, expirySeconds);
      // Preserve access to the owner's legacy files while keeping all other users company-scoped.
      if ((error || !data?.signedUrl) && user.uid === ROOT_OWNER_UID) {
        const legacyPath = objectPath("root-" + ROOT_OWNER_UID, module, recordId, fileId);
        if (legacyPath !== storagePath) {
          const legacy = await supabase.storage.from(BUCKET).createSignedUrl(legacyPath, expirySeconds);
          data = legacy.data;
          error = legacy.error;
        }
      }
      if (error || !data?.signedUrl) return json({ error: "Attachment not found or access denied." }, 404, origin);
      return json({ signedUrl: data.signedUrl, expiresIn: expirySeconds }, 200, origin);
    }

    const match = url.pathname.match(/\/file\/([a-zA-Z0-9_-]{1,100})\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f-]{36})$/i);
    if (request.method === "GET" && match) {
      const [, module, recordId, fileId] = match;
      if (!ALLOWED_MODULES.has(module)) return json({ error: "Invalid attachment module." }, 400, origin);
      let storagePath = objectPath(user.companyId, module, recordId, fileId);
      let { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 1800);
      // The owner may have uploaded evidence before the account was linked to a company.
      // Keep those legacy objects readable without granting other members cross-company access.
      if ((error || !data?.signedUrl) && user.uid === ROOT_OWNER_UID) {
        const legacyPath = objectPath("root-" + ROOT_OWNER_UID, module, recordId, fileId);
        if (legacyPath !== storagePath) {
          const legacy = await supabase.storage.from(BUCKET).createSignedUrl(legacyPath, 1800);
          data = legacy.data;
          error = legacy.error;
        }
      }
      if (error || !data?.signedUrl) return json({ error: "Attachment not found or access denied." }, 404, origin);
      return json({ signedUrl: data.signedUrl, expiresIn: 1800 }, 200, origin);
    }
    return json({ error: "Not found." }, 404, origin);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed.";
    const unauthorized = /sign in|firebase session|active account|company membership|company access/i.test(message);
    return json({ error: message }, unauthorized ? 401 : 400, origin);
  }
});
