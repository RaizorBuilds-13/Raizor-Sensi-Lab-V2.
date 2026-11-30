# RAIZOR SENSI LAB V2 Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Every user-scoped record (`deviceProfiles`, `calibrationSessions`, `configurationHistory`, `purchases`) must bind `userId == request.auth.uid` on create and keep `userId` immutable on update.
2. **No Self-Assigned Privileges**: Users creating or updating `/users/{userId}` can only set `role: 'user'` and `isPremium: false` unless already granted by an admin. Role escalation (`role: 'admin'`) and entitlement unlocking (`isPremium: true`) are strictly restricted to verified admins.
3. **No Fake Payment Verification**: Users creating `/purchases/{purchaseId}` may only submit `status: 'pending_verification'`; transitions to `'verified'`, `'rejected'`, or `'refunded'` are restricted to verified admins / server verification.
4. **Catalog Integrity**: `brands`, `devices`, `sensitivityProfiles`, and `appVersions` are readable by authenticated or public clients as catalog reference data, while all mutations (`create`, `update`, `delete`) require `isAdmin()`.
5. **Verified Email Gate**: All authenticated writes require `request.auth.token.email_verified == true`.
6. **Temporal & Structural Integrity**: All `createdAt` / `updatedAt` timestamps must match `request.time`, all strings must have bounded `.size()`, and all document IDs must match `^[a-zA-Z0-9_\-]+$`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Privilege Escalation on Signup**: `POST /users/u1` with `{ uid: 'u1', role: 'admin', isPremium: true }` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Profile Update**: `PATCH /users/u1` with `{ displayName: 'Pro', isPremium: true }` -> `PERMISSION_DENIED`.
3. **Fake Purchase Confirmation**: `POST /purchases/p1` with `{ userId: 'u1', status: 'verified', ... }` -> `PERMISSION_DENIED`.
4. **Purchase Status Tampering**: `PATCH /purchases/p1` by owner changing `status` from `'pending_verification'` to `'verified'` -> `PERMISSION_DENIED`.
5. **Cross-User PII Read**: `GET /users/u2` as `u1` -> `PERMISSION_DENIED`.
6. **Unfiltered List Scraping**: `LIST /configurationHistory` without `userId == request.auth.uid` -> `PERMISSION_DENIED`.
7. **Spoofed Owner on Calibration**: `POST /calibrationSessions/c1` as `u1` with `{ userId: 'u2', ... }` -> `PERMISSION_DENIED`.
8. **Immutable Field Overwrite**: `PATCH /deviceProfiles/dp1` changing `createdAt` or `userId` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: `POST /configurationHistory/ch1` with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> `PERMISSION_DENIED`.
10. **Non-Admin Device Database Mutation**: `POST /devices/d1` as standard user -> `PERMISSION_DENIED`.
11. **Unverified Email Admin Spoof**: Token with `email: 'chandulayashan446@gmail.com'` and `email_verified: false` writing `/brands/b1` -> `PERMISSION_DENIED`.
12. **Resource Poisoning via Oversized ID / String**: `POST /deviceProfiles/${'A'.repeat(300)}` or `notes` > 300 chars -> `PERMISSION_DENIED`.
