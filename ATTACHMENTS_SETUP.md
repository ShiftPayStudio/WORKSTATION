# WORKSTATION private attachments — Supabase Storage

## Current design

- Storage bucket: `workstation-attachments` (private; Public must remain OFF).
- Project: `yocvddrvfvwhxkksmrha` in `ap-southeast-1`.
- Keeps original image/file bytes unchanged; no image compression or resizing.
- Supports multiple attachments per operational record, including Documents, Inspection, Maintenance, Stock Take, Task Assignment, Equipment Movement, Tools, Measurement and Special Tools.
- Accepts JPEG, PNG, WebP, HEIC, PDF, TXT, DOCX and XLSX.
- Enforces a maximum of 25 MB per file.
- Uses the existing Firebase Authentication session and verifies the Firebase ID token.
- Verifies the active Firestore account and active company membership before issuing short-lived upload/download URLs.
- Stores objects under `companyId/module/recordId/fileId`; no public object URLs are stored.
- Firestore records keep only attachment metadata and the private API route. No existing Firestore records or legacy inline/base64 fields are migrated or deleted.

## Not live until deployed and tested

Creating the bucket does not deploy the Edge Function or activate uploads. Do not tell users that uploads work until the function is deployed, the secrets are configured, and real browser plus Android gallery tests pass.

## Supabase setup (owner action)

1. Keep `workstation-attachments` private and keep its 25 MB file limit.
2. Deploy `supabase/functions/workstation-attachments/index.ts` as the function named `workstation-attachments`.
3. Configure these Edge Function secrets in Supabase Dashboard → Edge Functions → Secrets (menu wording may vary):
   - `SUPABASE_SECRET_KEY` = the project's server-side Secret API key (`sb_secret_...`). A legacy `service_role` key can be used only if the new Secret API key is unavailable.
   - `FIREBASE_PROJECT_ID` = `workstation-43811`.
   - `ATTACHMENTS_BUCKET` = `workstation-attachments`.
   - Supabase normally injects `SUPABASE_URL` automatically. The function reads that built-in value; only set it manually if the deployed environment does not provide it.
4. Never put `SUPABASE_SECRET_KEY` or a `service_role` key in browser code, APK assets, GitHub, screenshots, or chat. The frontend publishable key is public by design and is not a secret.
5. The function config sets `verify_jwt = false` because the app authenticates with Firebase. The function itself verifies Firebase ID tokens and Firestore membership. Do not remove that verification.
6. Keep the bucket private. Do not create permissive public Storage policies; the Edge Function uses the server-side key only after Firebase authorization.
7. Ensure the Supabase project allows the deployed function and the production website origin `https://shiftpaystudio.github.io`.

## Frontend integration

The frontend uses the public Supabase project URL and publishable key, then requests a one-time signed upload token from the Edge Function. The file bytes are uploaded directly to the private bucket using that token. Downloads request a 60-second signed URL after Firebase authorization. The secret key is never sent to the browser.

The existing WebView APK loads the hosted website, so the same frontend and attachment service can be shared after the website is deployed. This must still be verified on a real Android device. Existing profile photos remain in the profile field; the private attachment service is used for operational record images and files.

## Required verification before production

- Owner, User/Staff and Viewer accounts.
- Inactive accounts and inactive memberships are rejected.
- Cross-company access is rejected.
- Invalid/expired Firebase tokens are rejected.
- Disallowed file types and files over 25 MB are rejected.
- Multiple images/files upload with original bytes and filenames intact.
- Downloads work only for an authenticated member of the owning company.
- Android gallery/file picker works in the installed APK.
- Existing records and old inline/base64 photos still render.
- No subscription expiry, quota warning or app upgrade deletes or hides stored records.

## Data retention

This integration deliberately has no delete-object endpoint. Deleting an attachment record in the app must not silently delete its underlying file. Existing Firestore records are not migrated or removed by this change. Supabase Free plan quotas still apply; monitor Storage and egress usage.
