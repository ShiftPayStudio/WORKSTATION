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

## Operations modules (December 2026)

The Operations Hub now adds four dedicated workflows without duplicating existing registers:

- **Inspection** stores inspection date, result, inspector, findings and next due date against an existing inventory item. Measurement calibration remains in Tools & Measurement; uploaded certificates and manuals remain in Documents.
- **Maintenance** stores service/repair history, technician, cost and next service due date. It does not change the equipment's master condition or Equipment Movement history.
- **Stock Take** snapshots existing inventory for physical verification and records Found / Missing / Damaged / Unchecked against that snapshot only. It never edits or deletes the source inventory records.
- **Task Assignment** lets the company Owner assign work to a team member; the assignee can mark their task complete.
- **Notifications** consolidates existing return, calibration, stock, lost/damaged and document alerts with inspection, maintenance and task due reminders. These are in-app alerts refreshed when opened; background push notifications are not enabled.

New Firestore collections: `inspection_records`, `maintenance_records`, `stocktake_sessions`, and `task_assignments`. Publish the updated `firestore.rules` in Firebase Console before using the new modules. Existing records are not migrated, overwritten or deleted.
