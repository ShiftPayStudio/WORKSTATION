# WORKSTATION — Oil & Gas Executive Edition

A separate Gold + Black inventory and oil-register application for field and workshop operations.

## Project
- Firebase project: workstation-43811
- Android package: com.workstation.oilandgas
- Firestore region: asia-southeast1
- Web app ID: 1:355401270198:web:d6f0f8757565f24d427717

## Planned modules
- Inventory register with item photos and timestamped photo logs
- Oil register for stock on hand
- Issue / borrow and return movements
- Reports and data backup
- Owner and Viewer access roles

## Access model
- Owner: view, create, edit, issue/return, and delete.
- Viewer: view, create, edit, and issue/return; cannot delete.

## Security
Do not commit passwords, OTPs, private keys, or service-account JSON files. Firestore rules must enforce roles on the server, not only hide buttons in the interface.

## Build status
Source project initialization only. An installable APK is not available until the Android build workflow completes successfully.
