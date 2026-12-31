# MOE Cross-Device Cloud Sync — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Owner Isolation**: Every document under `/users/{userId}` and its subcollections (`profile`, `vaultItems`) is readable and writable ONLY by the authenticated, email-verified user whose `request.auth.uid == userId` and `data.ownerId == request.auth.uid`.
2. **Master Gate Parent Existence**: No `profile` or `vaultItems` subcollection document can be created or updated unless the parent `/users/{userId}` document exists and belongs to `request.auth.uid`.
3. **Immutable Ownership & Creation Time**: `ownerId` and `createdAt` cannot be modified after creation (`incoming().ownerId == existing().ownerId && incoming().createdAt == existing().createdAt`).
4. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
5. **No Ghost Fields or Oversized Strings**: Every document enforces strict `hasAll` / `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, `isValidId()` regex + length guards on path IDs, and bounded `.size()` limits on every string.
6. **Zero Blanket Reads**: Default-deny catch-all at top; `allow list` on `vaultItems` explicitly enforces `resource.data.ownerId == request.auth.uid`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated read** of `/users/uid1/vaultItems/item1`.
2. **Cross-user read** by `uid2` on `/users/uid1/profile/settings` (PII / EFT bank leak).
3. **Unverified email write** where `request.auth.token.email_verified == false`.
4. **Identity spoofing create** where `uid1` writes `ownerId: "uid2"` under `/users/uid1/vaultItems/item1`.
5. **Ghost field injection (Shadow Update)** adding `isAdmin: true` to `/users/uid1/profile/settings`.
6. **Oversized ID poisoning** with a 200-char or slash-injected `{itemId}`.
7. **Oversized string DoS** with a 500-char `title` in `vaultItems` (max 240).
8. **Orphaned subcollection create** under `/users/uid1/vaultItems/item1` before `/users/uid1` parent exists.
9. **Immutable `createdAt` tampering** on update.
10. **Immutable `ownerId` transfer** on update.
11. **Client-forged timestamp** where `updatedAt != request.time`.
12. **Invalid `kind` enum** (e.g., `kind: "arbitrary_exec"`) or non-map `payload` on `vaultItems`.
