# Security Specification — MeeshoLedger CRM

## 1. Data Invariants
1. **Strict Seller Ownership & PII Isolation**: `/users/{userId}` contains private email PII and may only be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Parent Integrity**: Subcollection tables under `/users/{userId}/orders`, `/users/{userId}/orderPayments`, `/users/{userId}/adsCharges`, `/users/{userId}/platformCharges`, `/users/{userId}/batches`, `/users/{userId}/skuCosts`, and `/users/{userId}/skuMedia` require an existing parent seller document at `/users/{userId}` and strict ownership (`userId == request.auth.uid` and `ownerId == request.auth.uid`).
3. **Immutable Ownership & Temporal Integrity**: `ownerId`, `docId`/`id`/`skuKey`, and `createdAt` cannot be modified after creation. Server timestamps (`request.time`) are mandatory on `createdAt` (create) and `updatedAt` (create/update).
4. **No Shadow Fields or Oversized Strings**: Every document write must satisfy `hasAll(...)` and `hasOnly(...)` matching `firebase-blueprint.json`, with explicit `.size()` bounds (`imageDataUrl <= 160000` with image base64 MIME allowlist, numeric `desktop`/`tablet`/`mobile` pixel bounds), status allowlists, and ID regex validation (`^[a-zA-Z0-9_-]+$`).

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated read of `/users/u1/orders`**: `auth = null` -> DENIED.
2. **Cross-tenant read of `/users/u2/orderPayments/p1` by `u1`**: DENIED.
3. **Unverified email write**: `auth.token.email_verified = false` -> DENIED.
4. **Shadow field injection on order create**: `{ ..., isAdmin: true }` -> DENIED by `hasOnly`.
5. **Identity spoofing on order create**: `ownerId: "u2"` inside `/users/u1/orders/ord_1` -> DENIED.
6. **Orphan order create**: creating `/users/u1/orders/ord_1` when `/users/u1` does not exist -> DENIED by Master Gate `exists()`.
7. **ID poisoning**: creating `/users/u1/orders/bad$id!!` or 200-char ID -> DENIED by `isValidId()`.
8. **Backdated timestamp spoofing**: `updatedAt != request.time` -> DENIED.
9. **Invalid order status enum**: `status: "HACKED"` -> DENIED by enum allowlist.
10. **Oversized string DoS**: `productName` with 500 characters (>240) -> DENIED by `.size() <= 240`.
11. **Negative quantity or negative ads spend**: `quantity: 0` or `totalDeduction: -50` -> DENIED by range check.
12. **Cross-tenant list scraping on `/users/u2/orders` by `u1`**: DENIED by `isOwner(userId) && existing().ownerId == request.auth.uid`.
