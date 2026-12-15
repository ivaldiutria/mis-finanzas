# Firestore Security Specification (`security_spec.md`)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every path not explicitly matched is denied (`match /{document=**} { allow read, write: if false; }`).
2. **PII Isolation (`users/{userId}`)**: A user profile contains PII (`email`, `displayName`, `photoURL`) and may only be read (`get`), created, updated, or deleted by the verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Collection listing (`allow list`) on `/users` is strictly forbidden.
3. **Master Gate on Vault Subcollection (`users/{userId}/vault/{sliceId}`)**: No vault slice can exist or be accessed without an existing parent `users/{userId}` document whose `uid` equals `request.auth.uid`, and every slice document must enforce `ownerId == request.auth.uid`, `sliceKey == sliceId`, and server timestamp `request.time`.
4. **Immutable Ownership & Identifiers**: `uid` and `createdAt` on `UserProfile`, and `ownerId` and `sliceKey` on `VaultSlice`, cannot change after creation.
5. **No Shadow Keys or Client-Forged Timestamps**: Both `UserProfile` and `VaultSlice` enforce `keys().hasAll(...)` and `keys().hasOnly(...)` on write, `affectedKeys().hasOnly(...)` on update, and `== request.time` on `createdAt`/`updatedAt`.

## 2. The "Dirty Dozen" Adversarial Payloads
All 12 payloads below MUST evaluate to `PERMISSION_DENIED`:
1. Unauthenticated read on `/users/userA` -> Denied (`isOwner` requires verified auth).
2. Unauthenticated write on `/users/userA/vault/settings` -> Denied.
3. Unverified email token (`email_verified: false`) creating `/users/userA` -> Denied (`isVerifiedUser` requires `email_verified == true`).
4. Cross-user `get` on `/users/userB` while signed in as `userA` -> Denied (`uid != userId`).
5. Collection `list` scraping on `/users` -> Denied (`allow list: if false`).
6. Cross-user `list` query on `/users/userB/vault` without `ownerId == request.auth.uid` -> Denied (`allow list` requires `isOwner(userId) && existing().ownerId == request.auth.uid`).
7. Identity spoofing creating `/users/userA/vault/wallets` with `ownerId: "userB"` -> Denied (`isValidVaultSlice` enforces `ownerId == request.auth.uid`).
8. Shadow field injection (`{ ..., isAdmin: true }`) when creating `/users/userA` -> Denied (`keys().hasOnly(...)`).
9. Shadow field injection (`{ ..., extraFlag: 1 }`) when updating `/users/userA/vault/wallets` -> Denied (`affectedKeys().hasOnly(...)` and `keys().hasOnly(...)`).
10. Client-forged `createdAt` or `updatedAt` timestamp (not `request.time`) -> Denied (`== request.time`).
11. Path poisoning with oversized or invalid characters in `sliceId` (e.g. `../bad` or 200 chars) -> Denied (`isValidId(sliceId)`).
12. Mutating immutable `ownerId` or `sliceKey` on vault update, or `createdAt` on profile update -> Denied.
