const ALLOWED_MODULES = new Set([
  "documents", "inspection", "maintenance", "stocktake", "tasks",
  "equipment-movement", "tool-measurement", "special-tools"
]);
const ALLOWED_TYPES = new Set([
  "image/jpeg", "image/png", "image/webp", "image/heic",
  "application/pdf", "text/plain",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
]);
const MAX_FILE_BYTES = 25 * 1024 * 1024;

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store", "access-control-allow-origin": "https://shiftpaystudio.github.io" }
  });
}
function decodeBase64Url(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "="));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
async function verifyFirebaseToken(token, env) {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("Invalid Firebase ID token.");
  const header = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decodeBase64Url(parts[1])));
  if (header.alg !== "RS256" || !header.kid) throw new Error("Unsupported token.");
  const keysResponse = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!keysResponse.ok) throw new Error("Could not verify Firebase signing keys.");
  const keys = await keysResponse.json();
  const jwk = keys.keys.find(k => k.kid === header.kid);
  if (!jwk) throw new Error("Unknown Firebase signing key.");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decodeBase64Url(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  const now = Math.floor(Date.now() / 1000);
  if (!valid || claims.aud !== env.FIREBASE_PROJECT_ID ||
      claims.iss !== "https://securetoken.google.com/" + env.FIREBASE_PROJECT_ID ||
      !claims.sub || claims.sub !== claims.user_id && claims.user_id ||
      claims.exp <= now || claims.iat > now || !claims.auth_time) {
    throw new Error("Firebase session is invalid or expired.");
  }
  return { uid: claims.sub, email: claims.email || "" };
}
async function firestoreDocument(env, token, path) {
  const url = "https://firestore.googleapis.com/v1/projects/" +
    encodeURIComponent(env.FIREBASE_PROJECT_ID) + "/databases/(default)/documents/" + path;
  const response = await fetch(url, { headers: { authorization: "Bearer " + token } });
  if (!response.ok) throw new Error(response.status === 404 ? "Account or membership not found." : "Could not verify company access.");
  return response.json();
}
function fieldString(doc, key) { return doc.fields?.[key]?.stringValue || ""; }
function fieldBool(doc, key) { return doc.fields?.[key]?.booleanValue === true; }
async function authorize(request, env) {
  const match = (request.headers.get("authorization") || "").match(/^Bearer\s+(.+)$/i);
  if (!match) throw new Error("Sign in is required.");
  const token = match[1];
  const identity = await verifyFirebaseToken(token, env);
  const account = await firestoreDocument(env, token, "accounts/" + encodeURIComponent(identity.uid));
  const companyId = fieldString(account, "companyId");
  if (!companyId || fieldBool(account, "active") === false) throw new Error("Active company account required.");
  const member = await firestoreDocument(env, token, "companies/" + encodeURIComponent(companyId) + "/members/" + encodeURIComponent(identity.uid));
  if (!fieldBool(member, "active")) throw new Error("Active company membership required.");
  const role = fieldString(member, "role");
  if (!["owner", "staff", "viewer"].includes(role)) throw new Error("Unsupported company role.");
  return { ...identity, companyId, role };
}
function validSegment(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
}
function safeFilename(value) {
  return String(value || "attachment").replace(/[\\/\\0-\\x1f\\x7f]/g, "_").slice(0, 180);
}
function keyFor(companyId, module, recordId, fileId) {
  return companyId + "/" + module + "/" + recordId + "/" + fileId;
}
export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": "https://shiftpaystudio.github.io",
      "access-control-allow-methods": "GET,POST,OPTIONS",
      "access-control-allow-headers": "authorization,content-type,x-file-name,x-file-type",
      "access-control-max-age": "86400"
    }});
    try {
      if (!env.ATTACHMENTS) return json({ error: "R2 bucket binding ATTACHMENTS is not configured." }, 503);
      if (!env.FIREBASE_PROJECT_ID) return json({ error: "FIREBASE_PROJECT_ID is not configured." }, 503);
      const url = new URL(request.url);
      const user = await authorize(request, env);
      if (request.method === "POST" && url.pathname === "/upload") {
        const module = url.searchParams.get("module"), recordId = url.searchParams.get("recordId");
        if (!ALLOWED_MODULES.has(module) || !validSegment(recordId)) return json({ error: "Invalid module or record ID." }, 400);
        const contentType = (request.headers.get("x-file-type") || "application/octet-stream").split(";")[0].toLowerCase();
        const fileName = safeFilename(decodeURIComponent(request.headers.get("x-file-name") || "attachment"));
        if (!ALLOWED_TYPES.has(contentType)) return json({ error: "File type is not allowed." }, 415);
        const body = await request.arrayBuffer();
        const size = body.byteLength;
        if (!size || size > MAX_FILE_BYTES) return json({ error: "Each file must be between 1 byte and 25 MB." }, 413);
        const fileId = crypto.randomUUID();
        const key = keyFor(user.companyId, module, recordId, fileId);
        await env.ATTACHMENTS.put(key, body, {
          httpMetadata: { contentType, cacheControl: "private, no-store" },
          customMetadata: { companyId: user.companyId, ownerUid: user.uid, module, recordId, fileId, fileName, size: String(size) }
        });
        return json({ id: fileId, module, recordId, fileName, mimeType: contentType, size,
          url: "/file/" + encodeURIComponent(module) + "/" + encodeURIComponent(recordId) + "/" + encodeURIComponent(fileId) });
      }
      const match = url.pathname.match(/^\/file\/([a-zA-Z0-9_-]{1,100})\/([a-zA-Z0-9_-]{1,100})\/([0-9a-f-]{36})$/i);
      if (request.method === "GET" && match) {
        const [, module, recordId, fileId] = match;
        if (!ALLOWED_MODULES.has(module)) return json({ error: "Invalid module." }, 400);
        const object = await env.ATTACHMENTS.get(keyFor(user.companyId, module, recordId, fileId));
        if (!object) return json({ error: "File not found." }, 404);
        const headers = new Headers();
        object.writeHttpMetadata(headers);
        headers.set("content-disposition", "attachment; filename*=UTF-8''" + encodeURIComponent(object.customMetadata?.fileName || "attachment"));
        headers.set("cache-control", "private, no-store");
        headers.set("x-content-type-options", "nosniff");
        headers.set("access-control-allow-origin", "https://shiftpaystudio.github.io");
        return new Response(object.body, { headers });
      }
      return json({ error: "Not found." }, 404);
    } catch (error) {
      const message = error?.message || "Request failed.";
      const status = /sign in|session|membership|company access|account or membership/i.test(message) ? 401 : 400;
      return json({ error: message }, status);
    }
  }
};
