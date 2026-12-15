# WORKSTATION Audit — 15 December 2026

## Scope checked
- Premium roadmap and current plan descriptions
- Firestore security rules
- Main website entry point and deployment workflow
- Team-management module
- Operations Hub modules
- Android WebView wrapper, manifest and Gradle release configuration
- Service worker cache/update strategy

This is a source-level review, not a production end-to-end test. No live Firestore records were read or changed.

## Safe fixes prepared on this audit branch
1. Invitation lookup now checks the invitation document's stored email against the signed-in user's email. The previous expression referenced an undefined `emailId` wildcard in the invitation path.
2. Blocked-email lookup now compares the normalized email document ID with the authenticated email. This allows invitees to check a non-existent block document without a failed rules evaluation.
3. Fixed a company-registration blocker: the authenticated user named as a new company's `ownerUid` can now create the first active Owner membership, after which the matching account document can be created.
4. Account creation requires the account role and active state to match the company membership. Members cannot edit their own account role or company assignment. Company owners can only toggle an existing member account's active state.
5. Company owners cannot create member documents with a mismatched UID, promote staff/viewers to Owner, or rewrite member identity fields. Role/status updates are restricted to the fields used by Team Management.
6. Activity log creation now requires `actorUid` to match the authenticated user; activity logs remain append-only.
7. Published shared-view snapshots cannot be edited after creation, preventing staff from silently changing the content behind an existing public link.
8. Legacy root shared-view snapshot records restrict deletion to the designated legacy Owner.
9. Removed unused Android CAMERA permission and camera hardware declaration. Gallery file selection remains supported by the Android WebView file picker.
10. Removed the QR camera scanner from Operations Hub while retaining QR generation, download and print.
11. Chunked movement and Special Tools share exports into groups of 400 records so large exports do not exceed Firestore's 500-write batch limit.
12. Hardened activity logging so optional metadata cannot overwrite the authenticated actor UID/email.
13. Restricted company creation to the authenticated email and Basic trial defaults. Company owners can update profile fields only; plan, payment status and expiry fields are server-managed and cannot be self-upgraded from the client.
14. Restricted task completion metadata so an assignee can only mark a task completed under their own authenticated UID.
15. Added a recovery path for company registration interrupted after the company document was created. A company owner can query only their own company record and complete missing membership/account setup on the next sign-in. If company creation itself fails, the newly-created Auth user is deleted where possible.
16. Updated paid-plan recognition to include the displayed Starter and Business plan codes.
17. Added an Android debug build workflow using Gradle 8.9, so the repository can build a debug APK without a checked-in Gradle Wrapper.
18. Fixed Android Back navigation: it now closes the topmost app modal or returns from a module to Home before exiting the app.

These changes are on `audit/security-hardening-dec-2026` only. They have not been merged to `main`, published to Firebase, or deployed.

## Automated validation
- GitHub Actions run **49482860884** completed successfully after the Android Back-navigation change.
- All four JavaScript syntax checks passed.
- Firestore Emulator security tests: **14 passed, 0 failed**. Coverage includes first company Owner registration and owner-only company lookup, billing self-upgrade denial, Owner/User/Viewer inventory access, deletion boundaries, account role protection, invitation acceptance, blocked-email lookup, member UID integrity, immutable shared snapshots, activity actor integrity and task completion identity.
- Android debug APK build run **49482860896** completed successfully after the Android Back-navigation change and uploaded the `workstation-debug-apk` artifact. This is a debug APK, not a signed production release.
- These checks still do not replace real-device testing or production Firebase end-to-end validation.

## Important findings / blockers
- **Payment is not implemented.** The Premium cards are display-only; there is no checkout, verified payment callback, subscription activation, or server-enforced plan entitlement.
- **Cloudflare payment Worker is not in this repository and its currently reported deployed code is only a Hello World response.** Do not point any payment callback at it until real code is implemented and tested.
- **No provider credentials are available for WORKSTATION.** Do not reuse ShiftPay credentials. Do not put payment secrets in frontend code or GitHub.
- **Firebase Spark constraint:** do not enable Blaze or Cloud billing without explicit Owner approval. Keep payment verification on a separately secured Worker if the selected gateway supports it.
- **Android gallery picker still needs device testing.** The QR scanner and Android CAMERA declarations are removed. MainActivity retains image file selection through ACTION_GET_CONTENT; verify gallery selection and multi-image selection on the target Android device. The debug build is not a signed production release.
- **Basic daily quota remains client-side only.** The UI guard currently counts six new master inventory items per Malaysia day, but a user can bypass a client-only check. Server-side quota enforcement still needs a trusted backend and must be completed before treating paid plans or the Basic cap as secure.
- **Gradle Wrapper is not checked into the Android folder.** The new GitHub Actions build installs Gradle 8.9 directly and successfully produced a debug APK; add a standard wrapper if local command-line builds are required.
- **Firestore rules publication is unverified.** The repository contains rules for company-scoped data and legacy root-level collections. Publish only after reviewing the proposed branch and validating rules in the Firebase Rules Playground; do not replace live rules blindly.
- **Legacy root-level data rules and company-scoped rules coexist.** Verify which collections and paths are actually used before removing any legacy path.
- **Release workflow builds and signs an APK on pushes to main.** It requires the configured keystore and password secrets. The most recently confirmed historical successful run in the available context is run 49459440068; this does not prove the current branch or latest main state is deployed.
- **Website-only changes load in the WebView app when refreshed/reopened.** Native Android changes (such as camera permission handling) require a new signed APK build and installation/update.
- **Service worker uses a versioned cache and network-first fetch.** Verify update behavior on Android WebView and PWA after each website deployment.

## Access model to preserve
- Owner: read/create/update/delete according to the application.
- User (stored as `staff`) and Viewer: read/create/update; no deletion of existing source records.
- Removing or blocking a member must revoke access without deleting that member's inventory or movement history.
- Subscription expiry or quota exhaustion must never delete or hide existing records.

## Payment plan values currently documented
- Basic: free; 6 new master inventory items per company per Malaysia calendar day.
- Starter: RM50/month, up to 5 users.
- Business: RM200/month, up to 25 users.
- Enterprise: RM1,000/year; launch RM500/year for the first 100 customers, up to 80 users.
- These remain proposed entitlements until payment verification and server-side enforcement are implemented. Never show the public claimed/remaining count for the first-100 offer.

## Next validation sequence
1. Confirm the audit branch changes with the Owner before merging.
2. Validate Firestore rules in a test project or Rules Playground, including invitation join, blocked-email lookup, account creation, member removal/restore, and Owner/User/Viewer delete permissions. Then publish the reviewed rules from Firebase Console.
3. Test Owner, User and Viewer accounts against both company-scoped and legacy paths.
4. Test the gallery image picker (including multiple photos) on the target Android device; camera capture remains intentionally removed. Rebuild and sign a production APK only after device validation.
5. Confirm gateway eligibility, API/webhook docs, settlement, fees and subscription support with M1Pay.
6. Implement payment Worker using encrypted secrets and verified webhook signatures/status; test sandbox transactions before live mode.
7. Enforce quotas and plan entitlements in trusted server-side code and Firestore rules. Never delete records on expiry.
8. Run the GitHub Actions release workflow and verify both website and signed APK deployment before calling the release complete.
