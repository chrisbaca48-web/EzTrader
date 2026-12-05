/**
 * Security Rules Verification Suite (Phase 0 TDD Specification)
 * Validates that all "Dirty Dozen" adversarial payloads are rejected
 * with PERMISSION_DENIED and legitimate owner operations succeed.
 */
export const dirtyDozenCases = [
  {
    name: '1. Unauthenticated read/write is denied',
    auth: null,
    path: 'users/u1/trades/t1',
    op: 'write',
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '2. Unverified email write is denied',
    auth: { uid: 'u1', email_verified: false },
    path: 'users/u1/trades/t1',
    op: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user access is denied',
    auth: { uid: 'u2', email_verified: true },
    path: 'users/u1/trades/t1',
    op: 'get',
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '4. UID spoofing on create is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/trades/t1',
    op: 'create',
    payload: { uid: 'u2', id: 't1' },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow field injection on create is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/trades/t1',
    op: 'create',
    payload: { uid: 'u1', id: 't1', isAdmin: true },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '6. Shadow field injection on update is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/trades/t1',
    op: 'update',
    payload: { ghostField: 'bad' },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '7. Immutable uid/id/createdAt modification on update is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/trades/t1',
    op: 'update',
    payload: { uid: 'u2' },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '8. Forged client timestamp is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/notes/n1',
    op: 'create',
    payload: { createdAt: new Date(0), updatedAt: new Date(0) },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '9. Invalid document ID poisoning is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/trades/bad$id',
    op: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '10. Oversized note body (>80000) is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/notes/n1',
    op: 'create',
    payload: { bodyLength: 80001 },
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '11. Arbitrary state bucket ID outside allowlist is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users/u1/state/arbitrary',
    op: 'create',
    expect: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unscoped query or user list scraping is denied',
    auth: { uid: 'u1', email_verified: true },
    path: 'users',
    op: 'list',
    expect: 'PERMISSION_DENIED',
  },
];
