# WORKSTATION — Oil & Gas Executive Edition

Gold + Black, mobile-first inventory and oil-stock workspace for field, workshop and store operations.

## Current source
- `index.html` — sign-in, operations overview, inventory register, oil register, issue/return control, timestamped photo records, CSV exports, print/PDF and JSON backup.
- `firestore.rules` — server-side Owner / Viewer permissions.
- `manifest.webmanifest`, `icon.svg`, `sw.js` — installable PWA shell.
- `.github/workflows/deploy.yml` — GitHub Pages deployment workflow.

## Firebase connection
- Project ID: `workstation-43811`
- Firestore region: `asia-southeast1`
- Android package reserved: `com.workstation.oilandgas`

The web client uses the registered Firebase Web App configuration. Firebase web API keys identify the project and are not passwords. Never commit passwords, OTPs, private keys or service-account JSON.

## Roles
- Owner UID is fixed in the client and Firestore rules.
- Viewer accounts must first exist in Firebase Authentication. The Owner then creates `users/{uid}` with `{ "role": "viewer", "active": true }`.
- Owner: read, create, edit and delete.
- Active Viewer: read, create and edit; delete is denied by Firestore rules.

## Important setup
1. In Firebase Console, ensure Email/Password Authentication is enabled.
2. Publish the contents of `firestore.rules` in Firestore Rules.
3. For each invited Viewer, create their Authentication account and add their user document as described above.
4. In GitHub, open Settings → Pages and select **GitHub Actions** as the build/deployment source if it is not already selected.
5. Wait for the Deploy WORKSTATION web app workflow to complete. The Pages URL will be `https://shiftpaystudio.github.io/WORKSTATION/` when Pages is enabled for this repository.

## Photo storage note
The first implementation stores resized photo data in Firestore photo-log documents. Firestore has a 1 MiB document limit; very large images may be rejected. A dedicated Firebase Storage bucket with Storage Security Rules is the recommended next step for production-scale photo libraries.

## Build status
This repository currently contains the web/PWA source. It is not a compiled Android APK. An APK must be built and tested separately before it can be called installable.
