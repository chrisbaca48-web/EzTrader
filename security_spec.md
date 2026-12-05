# EzTrader Security Specification (Phase 0)

## 1. Data Invariants
1. Every document under `/users/{userId}` and its subcollections (`trades`, `notes`, `state`) is strictly private to the verified owner (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. Every document stores an immutable `uid` field matching `request.auth.uid` and `userId`, plus immutable `id` matching the document ID and immutable `createdAt == request.time`.
3. Every collection read (`list`) enforces `resource.data.uid == request.auth.uid` directly in the rule so queries cannot bypass ownership checks.
4. No document permits unvalidated shadow keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update) or unbounded strings/arrays.
5. All user profile PII (`email`, `displayName`) is restricted exclusively to owner-only `get`, with `list` denied (`if false`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated read/write**: Read or write `/users/u1/trades/t1` with `request.auth == null` -> `PERMISSION_DENIED`.
2. **Unverified email write**: Create `/users/u1/trades/t1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-user access**: Signed in as `u2`, read/list/write `/users/u1/trades/...` -> `PERMISSION_DENIED`.
4. **UID spoofing on create**: Signed in as `u1`, create `/users/u1/trades/t1` with `uid: "u2"` -> `PERMISSION_DENIED`.
5. **Shadow field injection on create**: Signed in as `u1`, create `/users/u1/trades/t1` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
6. **Shadow field injection on update**: Signed in as `u1`, update `/users/u1/trades/t1` adding `ghost: 1` -> `PERMISSION_DENIED`.
7. **Immutable field tampering on update**: Signed in as `u1`, change `uid`, `id`, or `createdAt` on `/users/u1/trades/t1` -> `PERMISSION_DENIED`.
8. **Forged server timestamp**: Create or update a trade/note/state with a past client `Date` for `createdAt` or `updatedAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **ID poisoning**: Create `/users/u1/trades/bad$id` or a >128-character trade ID -> `PERMISSION_DENIED`.
10. **Oversized payload / string**: Create a note with `body.size() > 80000` or trade `why.size() > 10000` -> `PERMISSION_DENIED`.
11. **Invalid state bucket ID**: Write `/users/u1/state/arbitraryBucket` outside `['workspace', 'settings', 'background', 'extras']` -> `PERMISSION_DENIED`.
12. **Unscoped query / user list scraping**: Attempt `list` on `/users` or `list` on `/users/u1/trades` without `where('uid', '==', 'u1')` -> `PERMISSION_DENIED`.
