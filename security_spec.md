# Security Specification — E·POS Multi-Device Cloud Sync

## 1. Data Invariants
1. **Default-Deny Catch-All**: No unauthenticated or unmatched Firestore path is readable or writable.
2. **Verified Identity**: All authenticated reads/writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Private User Isolation**: `/users/{userId}` is strictly readable and writable only by `request.auth.uid == userId` (`allow list: if false`).
4. **Workspace Ownership & Atomic Membership**: Creating `/workspaces/{workspaceId}` requires `ownerUid == request.auth.uid` and atomically creating `/workspaces/{workspaceId}/members/{request.auth.uid}` (`role == 'owner'`) in the same batch (`existsAfter` / `getAfter`).
5. **Master Gate RBAC**: Every workspace subcollection (`merchants`, `categories`, `products`, `transactions`, `payLaterOrders`, `promotions`, `recipes`, `staff`, `staffPrivate`, `config`, `invites`) verifies via `get()` that `/workspaces/{workspaceId}/members/{request.auth.uid}` exists and has `isActive == true`.
6. **Anti-Privilege Escalation**:
   - Users joining via a `shareCode` can only self-register as `role: 'kasir'` and only when both the workspace (`allowCodeJoin`) and `/workspaceCodes/{shareCode}` (`joinEnabled`) are active.
   - Users accepting an `invite` must have a verified Google email matching `invite.invitedEmail` and can only receive the exact non-owner `invite.role`.
   - Self-updates to `/members/{uid}` cannot touch `role`, `isActive`, `workspaceId`, or `uid`.
   - `config/rolePermissions` is writable exclusively by workspace `owner`.
   - Kasir writes to `products` are strictly limited to `['stock', 'updatedAt']` (stock deductions/restorations); catalog edits require `owner`, `manager`, or `admin`.
7. **PII Isolation**: Staff phone numbers and emails live in `/workspaces/{workspaceId}/staffPrivate/{staffId}` readable only by Workspace `owner`/`manager` or the matching member (`staffId`), never in open subcollections; raw plaintext passwords are never stored in Firestore.
8. **Strict Schema & Bounds**: Every document enforces `isValidId()` on IDs, `keys().hasAll(...)` + `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` + `isValid[Entity]()` on update, bounded `.size()` on every string and array, and server `request.time` on `createdAt`/`updatedAt`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Shadow Field Injection on Product Create**: `{ id: 'p1', ..., isAdminOverride: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Privilege Escalation on Member Self-Join**: Non-owner creates `/workspaces/ws1/members/attackerUid` with `{ role: 'owner', joinCode: 'VALIDCODE' }` -> Rejected because code-join enforces `role == 'kasir'`.
3. **Email Spoof Attack on Invite Acceptance**: Unverified auth token (`email_verified: false`) with matching `invitedEmail` attempts to join via invite -> Rejected by `isVerifiedUser()`.
4. **PII Scraping on `/users/{otherUid}`**: Authenticated user attempts `get` or `list` on another user's `/users` doc -> Rejected (`uid == request.auth.uid`, `list: if false`).
5. **PII Scraping on `staffPrivate`**: Kasir attempts to `get` or `list` another staff member's `/workspaces/ws1/staffPrivate/staff2` -> Rejected (restricted to owner/manager or matching `staffId`).
6. **ID Poisoning / Denial of Wallet**: Oversized 1500-char document ID or invalid characters (`../hack`) in `/workspaces/ws1/products/{productId}` -> Rejected by `isValidId()`.
7. **Client Timestamp Forgery**: Creating a transaction with `createdAt: '2020-01-01T00:00:00Z'` instead of `request.time` -> Rejected by `incoming().createdAt == request.time`.
8. **Immutable Field Mutation**: Updating `createdAt`, `workspaceId`, or `ownerUid` on an existing workspace or product -> Rejected by immutability checks.
9. **Tier-2 Privilege Bypass on Product Update**: Kasir tries to update `{ price: 1, updatedAt: serverTimestamp() }` on `/workspaces/ws1/products/p1` -> Rejected because Kasir updates are restricted to `affectedKeys().hasOnly(['stock', 'updatedAt'])`.
10. **Role Permissions Tampering**: Manager or Kasir attempts to write `/workspaces/ws1/config/rolePermissions` -> Rejected (Owner-only).
11. **Unscoped List Query Scraping**: Attacker runs `collectionGroup` or `list` on `/workspaces` -> Rejected because `allow list` enforces `resource.data.ownerUid == request.auth.uid`.
12. **Orphaned Workspace Creation**: Creating `/workspaces/ws_orphan` without atomically creating `/workspaces/ws_orphan/members/{uid}` in the same batch -> Rejected by `existsAfter(...)`.
