# WORKSTATION — Tools & Equipment

Gold + black, mobile-first Oil & Gas equipment movement register.

## App scope
- Firebase Email/Password login.
- Home menu: Equipment Movement and Record Storage.
- Movement record: borrower date/time and name, multiple photos, numbered tools list, delivery date/time and sender name.
- One master Record Storage table with photo preview, full photo viewer, search and edit.
- Owner can edit and delete. Staff can add and edit but cannot delete.
- One global Share All Tools & Equipment action creates a read-only snapshot link.
- Records remain in Firestore until the Owner deletes them.

## Firebase setup
Project: workstation-43811. Enable Email/Password under Firebase Authentication and add shiftpaystudio.github.io to Authentication → Settings → Authorized domains.

The Owner account is identified by the existing owner UID in firestore.rules. Staff accounts must first be created in Firebase Authentication, then the Owner creates users/{uid} with:
```json
{ "role": "staff", "active": true }
```

Publish the updated firestore.rules in Firebase Console → Firestore Database → Rules. The app requires permissions for equipment_records and read-only public shared_views/{shareId}/records snapshots. The Owner alone can delete source records and manage user role documents.

## Photo size
To avoid requiring a paid Firebase Storage upgrade, this version compresses photos in the browser and stores them with each Firestore record. Total compressed photo data is limited to 700 KB per record. Firestore has a 1 MiB document limit. Larger photo archives may need Firebase Storage; no billing plan is changed automatically.

## Deployment
Website: https://shiftpaystudio.github.io/WORKSTATION/  
Android package: com.workstation.oilandgas  
The Android wrapper loads this website. Treat any automatic debug build as an internal build only; final APK should wait until website review approval.
