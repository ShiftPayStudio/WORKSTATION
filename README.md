# WORKSTATION — Oil & Gas Executive Edition

Release update: 14 December 2026 — Home timestamp camera routing, three access roles, read-only image snapshots and append-only audit history.

Gold + Black, mobile-first inventory and oil-stock workspace for field, workshop and store operations.

## Current source
- `index.html` — sign-in, three dashboard KPIs, Home camera/timestamp capture routed to List Barang / List Minyak / Barang Keluar Masuk, separate registers, issue/return, read-only sharing with selected images, CSV exports, active-page print/PDF, JSON backup and audit history.
- `firestore.rules` — server-side Owner / Staff / Public Viewer access and append-only audit log permissions.
- `manifest.webmanifest`, `icon.svg`, `sw.js` — installable PWA shell.
- `android/` — native Android WebView wrapper (package `com.workstation.oilandgas`).
- `.github/workflows/deploy.yml` — GitHub Pages deployment workflow.
- `.github/workflows/build-apk.yml` — Android debug APK build and artifact upload.

## Firebase connection
- Project ID: `workstation-43811`
- Firestore region: `asia-southeast1`
- Android package reserved: `com.workstation.oilandgas`

The web client uses the registered Firebase Web App configuration. Firebase web API keys identify the project and are not passwords. Never commit passwords, OTPs, private keys or service-account JSON.

## Roles
- **Owner**: read, create, edit and delete all records.
- **Staff / Viewer**: read, create and edit records; delete is denied by Firestore rules.
- **Public Viewer**: no sign-in; can only read a published snapshot through its unique share link. The shared snapshot cannot modify source records.
- Staff accounts must first exist in Firebase Authentication. The Owner then creates `users/{uid}` with `{ "role": "staff", "active": true }`. Legacy `{ "role": "viewer", "active": true }` profiles are also accepted as Staff permissions.
- Edits and removals preserve before-state snapshots in `activity_logs`. Firestore rules make this collection append-only (no update/delete). Movement and oil stock transactions also append audit events. This is an audit trail, not a cryptographically tamper-proof ledger.

## Important setup
1. In Firebase Console, ensure Email/Password Authentication is enabled.
2. Under Authentication → Settings → Authorized domains, add `shiftpaystudio.github.io`.
3. Publish the contents of `firestore.rules` in Firestore Rules.
4. Create invited Staff accounts in Firebase Authentication. As Owner, open Reports → Team access management and paste the user UID to activate Staff access. Legacy `viewer` role documents are also treated as Staff. Public Viewer is a no-login read-only snapshot link.
5. In GitHub, open Settings → Pages and select **GitHub Actions** as the build/deployment source if it is not already selected.
6. Wait for the Deploy WORKSTATION web app workflow to complete. The Pages URL will be `https://shiftpaystudio.github.io/WORKSTATION/` when Pages is enabled for this repository.

## Photo storage note
Photos are resized and watermarked in the browser before being stored in Firestore photo-log documents. Firestore has a 1 MiB document limit. Public share snapshots include up to five recent images and are rejected if the payload is too large. A dedicated Firebase Storage bucket with Storage Security Rules is recommended for larger production photo libraries.

## Build status
The Android wrapper source and automated debug-APK workflow are included. A compiled APK is available only after the GitHub Actions build succeeds; check the Actions run and download the `WORKSTATION-debug-apk` artifact. The debug APK is for testing, not a signed Play Store release.
