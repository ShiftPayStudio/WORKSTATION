# WORKSTATION attachments storage (Cloudflare R2)

## What this component does
- Keeps original image/file bytes unchanged (no image compression or resizing).
- Supports multiple attachments per operational record.
- Uses Firebase Authentication ID tokens and checks the caller's active Firestore account and company membership before upload/download.
- Stores files in a private R2 bucket, partitioned by company, module, record and generated file ID.
- Limits each file to 25 MB and accepts JPEG, PNG, WebP, HEIC, PDF, TXT, DOCX and XLSX.
- Does not delete existing Firestore records or old attachment data.

## Important: not live yet
This repository addition does not create a Cloudflare account resource, R2 bucket, Worker deployment, DNS route, or secret. Do not tell users uploads are active until those steps and browser/device tests pass. No existing production Worker is modified by this source.

## Cloudflare setup (Owner action required)
1. In Cloudflare, create a private R2 bucket named `workstation-attachments`.
2. From this directory, deploy the Worker using Wrangler and the included `wrangler.attachments.toml` configuration (or configure the same values in the dashboard).
3. Set the Worker variable `FIREBASE_PROJECT_ID=workstation-43811`.
4. Bind the R2 bucket to the Worker as the `ATTACHMENTS` binding.
5. Deploy to a dedicated Worker name/URL. Do not replace `workstation-payment` or `chatai-backend`.
6. Configure the website's attachment API base URL to this dedicated Worker URL after the frontend integration is reviewed.
7. Test Owner, User and Viewer accounts, cross-company access denial, invalid tokens, file-type rejection, 25 MB limit, multiple files, and Android gallery selection before enabling in production.

## Security notes
- Never make the bucket public.
- Do not put R2 access keys in browser code or GitHub.
- Worker verifies Firebase ID tokens against Google's published Secure Token JWKs and uses the same token to read account/membership documents under Firestore rules.
- Each upload/download is scoped to the company ID derived from the authenticated Firestore account.
- The Worker has no file-delete endpoint in this first iteration; removing a record must not silently erase stored history.
- CORS is permissive for browser reachability; authentication and company-scoped authorization are enforced server-side. Tighten allowed origins to the production site and Android WebView origin before production.

## Integration status
This is the storage service foundation only. The existing Documents form and the Inspection, Maintenance, Stock Take and Task Assignment forms still need UI wiring to call this Worker, save returned attachment metadata on the corresponding Firestore record, and render multiple previews/download links. Existing inline/base64 image fields remain unchanged until migration is separately designed and tested.
