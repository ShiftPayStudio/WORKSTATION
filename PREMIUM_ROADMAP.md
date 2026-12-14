# WORKSTATION SaaS & Premium Roadmap

## Product direction
WORKSTATION is a multi-company Oil & Gas tools and equipment operations platform. Each company has an isolated workspace. The website and Android APK use the same live web application and Firebase data, so website feature updates are reflected in the APK after refresh/reopen.

## Plans

### Basic — Free
For evaluation and small operations.
- Existing core modules remain available: Equipment Movement, Record Storage, Tools & Measurement, Special Tools, Consumable Stock and Oil List.
- Maximum **4 new inventory items per company per Malaysia calendar day**.
- Existing records remain viewable and editable; editing an existing item does not consume a new-item allowance.
- Daily allowance resets at 00:00 Asia/Kuala_Lumpur.
- Usage indicator shows items added today and the next reset time.
- Basic is not intended to remove or hide customers' existing data when they reach the limit.

### Professional — proposed RM99/month
For operating teams.
- Higher/unlimited new-item allowance, subject to fair-use limits.
- Team member invitations and role management.
- Full activity/audit history (who created, edited, moved or returned an item, and when).
- QR asset labels and scan-to-view asset records.
- Equipment handover confirmation and outstanding-return alerts.
- Maintenance and calibration schedules/reminders.
- PDF/Excel reports and scheduled monthly summaries.
- Priority support.

### Enterprise — proposed RM199/month
For multi-site operators and larger contractors.
- Multiple stores, projects and locations.
- Stock/equipment transfer between locations.
- Department/project-level access and reporting.
- Advanced management dashboard and consolidated reports.
- Configurable approval workflows (purchase requests, transfers and write-offs).
- Extended backup/retention and onboarding support.
- Custom limits and additional integrations by agreement.

> Pricing and feature limits are proposals, not active billing entitlements. Final prices should be validated with pilot customers.

## Premium feature delivery phases

### Phase 1 — Trust and monetisation foundation
1. Add a clear plan/billing page and show each company's current plan.
2. Implement server-enforced Basic quota: four new inventory records per company per Malaysia calendar day.
3. Add quota counter and upgrade prompt without blocking reads or edits.
4. Add secure subscription status and expiry handling; do not rely on a browser-only premium flag.
5. Add owner-facing member invitation and role management.

### Phase 2 — Control and accountability
1. Activity/audit log for create, edit, delete, issue, return and transfer events.
2. Digital handover with recipient/sender confirmation and photo evidence.
3. Outstanding return, damaged/lost item and low-stock alerts.
4. QR code per asset with a safe authenticated detail view.

### Phase 3 — Maintenance and reporting
1. Calibration/inspection/maintenance schedules.
2. Due-date reminders and overdue dashboard.
3. PDF/Excel export and monthly management report.
4. Asset history and utilisation reporting.

### Phase 4 — Enterprise operations
1. Multi-store and multi-project hierarchy.
2. Transfer and approval workflows.
3. Role permissions by location/project.
4. Consolidated company dashboard, retention controls and integrations.

## Important implementation and security rules

- The quota is **company-wide**, not per individual user, so adding more free accounts does not multiply the allowance.
- Count one new master inventory record in Tools, Measurement, Special Tools, Consumables or Oil List as one item. Equipment Movement logs are operational transactions and do not consume this inventory-item quota.
- Updates to existing records, searches, viewing, exports and returns do not consume a new-item allowance.
- Do not implement the quota as localStorage or a client-only counter: users could bypass it or reset it. Enforce it on a trusted backend with an atomic transaction, and verify the subscription status on the server.
- Firebase Cloud Functions / trusted backend deployment may require moving the Firebase project from Spark to Blaze. Confirm billing, budget alerts and expected costs before enabling it. Do not enable paid billing without the owner's approval.
- Never delete, hide or overwrite existing Basic customer records when a quota is reached or a subscription expires. Block only new item creation; keep read/export and account data access available.
- Apply changes to the shared website code so the Android WebView APK stays in sync. Native Android changes still require a new APK build.
- Test company isolation, owner/staff/viewer permissions, quota concurrency, midnight reset in Malaysia time, subscription expiry and backup/restore before public launch.

## Current status
- Company registration and initial company-scoped Firestore structure have been added.
- This roadmap is a product plan. The quota, billing, invitations, audit log, QR workflow, maintenance system and enterprise features are not represented as completed until implemented and tested.