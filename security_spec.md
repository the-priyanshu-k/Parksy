# Parksy Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Catch-All**: Every unmatched document path is explicitly denied for both read and write.
2. **PII Isolation**: `/users/{userId}` contains email, phone, and DOB and is strictly readable/writable only by `request.auth.uid == userId` (or verified admin). Blanket `isSignedIn()` reads are forbidden.
3. **Ownership Integrity**: Every private user collection (`/vehicles`, `/bookings`, `/payments`, `/favourites`, `/messages`, `/notifications`, `/supportTickets`) mandates `incoming().userId == request.auth.uid` on create and `existing().userId == request.auth.uid` on get/list/update/delete.
4. **Immutable Ownership & Timestamps**: `userId` and `createdAt` can never change on update. `createdAt == request.time` on create; `updatedAt == request.time` on update.
5. **Terminal State Locking**: Once a booking reaches `bookingStatus == 'cancelled'` or `bookingStatus == 'completed'` (except submitting `reviewSubmitted` once on completed), or a payment reaches `status == 'refunded'`, no further mutations are permitted by non-admins.
6. **Path ID Poisoning Guard**: Every single-document `get`, `create`, `update`, and `delete` checks `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars). `allow list` never invokes `isValidId` or `get()`/`exists()`.
7. **Verified Writes & Action-Based Updates**: All client writes require `request.auth.token.email_verified == true`. All updates wrap the full block with `isValid[Entity](incoming())` and partition actions using `incoming().diff(existing()).affectedKeys().hasOnly([...])`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile**: Creating `/users/u1` with an extra ghost field `isAdmin: true`.
2. **Identity Spoofing on Vehicle**: User `u1` creating `/vehicles/v1` with `userId: "u2"`.
3. **Cross-User PII Read**: Authenticated user `u2` executing `get` on `/users/u1`.
4. **Unscoped List Scraping on Bookings**: User `u1` querying `/bookings` without `where('userId', '==', 'u1')`.
5. **Path ID Poisoning**: Creating `/vehicles/../../evil$id` with invalid characters or > 128 chars.
6. **Unverified Email Spoofing**: Admin email with `email_verified: false` attempting admin write.
7. **Terminal Booking Mutation**: Updating `totalAmount` or `qrStatus` on a `cancelled` booking.
8. **Immutable Field Tampering**: Updating `createdAt` or `userId` on an existing `/vehicles/{id}`.
9. **Client Timestamp Forgery**: Creating a booking with backdated client `createdAt` != `request.time`.
10. **Value Poisoning on Whitelisted Update Field**: Updating `fullName` on `/users/u1` to a 500-char string (exceeds `maxLength: 120`) or boolean.
11. **Unbounded Array / Type Injection on Listing**: Creating a listing with 25 facilities (exceeds `<= 12`) or non-string first element.
12. **Privilege Escalation on Verification Flags**: User updating their own `identityStatus` to `'verified'` or `emailVerified: true` via profile update.
