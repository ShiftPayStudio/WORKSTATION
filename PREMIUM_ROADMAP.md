# WORKSTATION — Premium Features & Rollout

## Current plans (payment not connected)
- Basic: Free; 6 new master inventory items per company per Malaysia calendar day.
- Starter: RM50/month; up to 5 users.
- Business: RM200/month; up to 25 users.
- Enterprise Annual: RM1,000/year; launch offer RM500 for the first 100 customers only; up to 80 users.
- Enterprise renewal after the first year: RM1,000/year.

These are the latest proposed prices. No checkout, payment verification, subscription activation, or paid-plan entitlement is connected yet.

## Ten Premium functions

1. **Team Management** — Owner creates email-bound invitations; invitees join with a code; Owner can change User/Viewer roles and deactivate members.
2. **Role-Based Access** — Owner, User (stored internally as staff), and Viewer. Owner can delete; User and Viewer can add and edit but cannot delete.
3. **Activity & Audit History** — Append-only activity events for inventory, movement, team and Operations Hub actions.
4. **Lost & Damaged Equipment** — Register missing or damaged items, last known location and responsible person; Owner can resolve reports.
5. **Purchase Requests** — Team submits requests; Owner approves or rejects.
6. **Equipment QR Code** — Generate QR labels for master inventory records. Scanning opens the linked record after company sign-in.
7. **Return Reminders** — Add an expected return date to equipment movement and track outstanding/overdue returns.
8. **Management Overview** — Operational counts for inventory, movement records, overdue returns, purchase requests, open lost/damaged reports and team size.
9. **Document Management** — Store PDF/JPG/PNG documents with category and review date; maximum 450 KB per file on the current Firestore-only setup.
10. **Smart Alerts** — In-app alerts for low stock, overdue returns, calibration due dates, unresolved lost/damaged reports and expiring documents.

## Technical constraints on the current Firebase Spark setup
- The app uses Firestore; no paid Firebase Storage or Cloud Functions are enabled.
- Documents are stored in Firestore records, not Firebase Storage. Keep each file at or below 450 KB.
- Smart Alerts are calculated when the app is opened. Background push notifications and scheduled server alerts are not enabled.
- QR artwork is generated through an external QR image service; QR links require the user to sign in to the matching company.
- Client-side UI checks are not a substitute for server-enforced subscription billing or secure entitlements.
- Firestore security rules must be published in Firebase Console before the new team invitations and Operations Hub collections can be used.
- Do not enable Firebase Blaze billing without the Owner's explicit approval.

## Rollout status
- Operations Hub UI and client-side workflows have been added to the website code.
- Team invitations and Owner role management have been added.
- Firestore rules for invitations, audit logs and Operations Hub collections have been updated in firestore.rules, but still require publication in Firebase Console.
- GitHub Pages deployment must show Success before testing the website.
- End-to-end testing with an Owner, User and Viewer account is still required before calling the ten functions production-ready.
- The Android APK loads the same live website UI; website-only updates appear after the app is refreshed/reopened. Native Android changes still require an APK rebuild.

## Data safety
- Existing inventory and movement records must remain available.
- Reaching the Basic daily allowance or a future subscription expiry must not delete or hide existing records.
- User and Viewer cannot delete existing records; Owner retains deletion rights.
