# WORKSTATION — Oil & Gas Executive Edition

Gold + Black, mobile-first inventory and oil-stock workspace for field, workshop and store operations.

## Current source
- `index.html` — sign-in, operations overview, inventory register, oil register, issue/return control, timestamped photo records, CSV exports, print/PDF and JSON backup.
- `firestore.rules` — server-side Owner / Viewer permissions.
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
- Edits made through the shared save helper write a before-edit snapshot to `activity_logs`; this is an audit aid, not a tamper-proof immutable ledger.

## Important setup
1. In Firebase Console, ensure Email/Password Authentication is enabled.
2. Under Authentication → Settings → Authorized domains, add `shiftpaystudio.github.io`.
3. Publish the contents of `firestore.rules` in Firestore Rules.
4. For each invited Viewer, create their Authentication account and add their user document as described above.
5. In GitHub, open Settings → Pages and select **GitHub Actions** as the build/deployment source if it is not already selected.
6. Wait for the Deploy WORKSTATION web app workflow to complete. The Pages URL will be `https://shiftpaystudio.github.io/WORKSTATION/` when Pages is enabled for this repository.

## Photo storage note
The first implementation stores resized photo data in Firestore photo-log documents. Firestore has a 1 MiB document limit; very large images may be rejected. A dedicated Firebase Storage bucket with Storage Security Rules is the recommended next step for production-scale photo libraries.

## Build status
The Android wrapper source and automated debug-APK workflow are included. A compiled APK is available only after the GitHub Actions build succeeds; check the Actions run and download the `WORKSTATION-debug-apk` artifact. The debug APK is for testing, not a signed Play Store release.
