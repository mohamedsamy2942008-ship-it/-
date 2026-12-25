# GOAL FIGHT — Security Rules Specification

## 1. Data Invariants
- Users can only read/write their own `users/{userId}/private/info` document (PII email isolation).
- Users can only create/update their own `users/{userId}/public/profile`, `users/{userId}/inventory/{itemId}`, and `leaderboard/{userId}` documents.
- Users cannot grant themselves admin privileges (`admins/{uid}` is strictly read-self / write-never from client).
- Only verified admins (`request.auth.token.email == 'samy.eid2025@gmail.com' && request.auth.token.email_verified == true`, or existing `admins/{uid}` doc) may manage `players`, `stadiums`, `shopItems`, `tournaments`, `announcements`, and moderate `reports`.
- Every `matches/{matchId}` and `reports/{reportId}` record requires strict `ownerId`/`reporterId == request.auth.uid` on creation.
- Every document ID and string field is length-bounded and type-checked.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unverified Admin Spoof**: `email == 'samy.eid2025@gmail.com'`, `email_verified == false` writing to `/announcements/main_banner` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection**: Writing `{ uid, displayName, isAdmin: true, ... }` to `/users/{uid}/public/profile` -> `PERMISSION_DENIED` (`hasOnly`).
3. **Cross-User PII Read**: User A reading `/users/{userB}/private/info` -> `PERMISSION_DENIED`.
4. **Self-Admin Escalation**: User A creating `/admins/{userA}` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Match Record**: User A creating `/matches/m1` with `ownerId: userB` -> `PERMISSION_DENIED`.
6. **ID Poisoning**: Creating `/matches/<200-char junk>` -> `PERMISSION_DENIED` (`isValidId`).
7. **Oversized DisplayName**: `displayName` of 500 characters -> `PERMISSION_DENIED`.
8. **Negative Coin Balance**: Updating `coins: -999` -> `PERMISSION_DENIED`.
9. **Unauthorized Report Scraping**: Non-admin listing `/reports` -> `PERMISSION_DENIED`.
10. **Non-Admin Shop Tampering**: Non-admin updating `/shopItems/ball_gold` -> `PERMISSION_DENIED`.
11. **Report Status Override**: Regular user setting `status: 'resolved'` on report creation -> `PERMISSION_DENIED`.
12. **Client-Forged Timestamp**: Setting `createdAt` to arbitrary past string instead of `request.time` -> `PERMISSION_DENIED`.
