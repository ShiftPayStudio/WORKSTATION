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

These changes are on `audit/security-hardening-dec-2026` only. They have not been merged to `main`, published to Firebase, or deployed.

## Automated validation
- GitHub Actions run 49480045743 completed successfully.
- All four JavaScript syntax checks passed.
- Firestore Emulator security tests: **12 passed, 0 failed**. Coverage includes first company Owner registration, Owner/User/Viewer inventory access, deletion boundaries, account role protection, invitation acceptance, blocked-email lookup, member UID integrity, immutable shared snapshots and audit actor integrity.
- This is still not a real-device or production Firebase end-to-end test.

## Important findings / blockers
- **Payment is not implemented.** The Premium cards are display-only; there is no checkout, verified payment callback, subscription activation, or server-enforced plan entitlement.
- **Cloudflare payment Worker is not in this repository and its currently reported deployed code is only a Hello World response.** Do not point any payment callback at it until real code is implemented and tested.
- **No provider credentials are available for WORKSTATION.** Do not reuse ShiftPay credentials. Do not put payment secrets in frontend code or GitHub.
- **Firebase Spark constraint:** do not enable Blaze or Cloud billing without explicit Owner approval. Keep payment verification on a separately secured Worker if the selected gateway supports it.
- **Android gallery picker still needs device testing.** The QR scanner and Android CAMERA declarations are removed. MainActivity retains image file selection through ACTION_GET_CONTENT; verify gallery selection on the target Android device.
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
4. Implement and test Android WebView camera permission and file picker; rebuild signed APK only after device validation.
5. Confirm gateway eligibility, API/webhook docs, settlement, fees and subscription support with M1Pay.
6. Implement payment Worker using encrypted secrets and verified webhook signatures/status; test sandbox transactions before live mode.
7. Enforce quotas and plan entitlements in trusted server-side code and Firestore rules. Never delete records on expiry.
8. Run the GitHub Actions release workflow and verify both website and signed APK deployment before calling the release complete.
