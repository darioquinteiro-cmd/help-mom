# Security Specification (KinBeam)

## Data Invariants
1. Private caregiver records (`/users/{userId}/tvProfiles/{profileId}` and `/users/{userId}/apkLinks/{apkId}`) may only be read, listed, created, updated, or deleted by the authenticated, email-verified user whose `uid` matches `userId`.
2. Public TV lookup collections (`/shortCodes/{code}` and `/tvRooms/{roomCode}`) allow **single-document `get` only** for exact 6-digit numeric IDs (`^[0-9]{6}$`). `list` is strictly denied (`false`) to prevent scraping.
3. No PII (email, phone, physical address, device remote IDs, or private notes) may be stored in `/shortCodes` or `/tvRooms`.
4. All APK download URLs across `apkLinks`, `shortCodes`, and `tvRooms` must use `https://` with no whitespace (`^https://[^\s]+$`).
5. `ownerId`, `createdAt`, `code`, `shortCode`, and `roomCode` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. Creating a private `tvProfile` requires the paired `/tvRooms/{roomCode}` document to exist in the same atomic batch (`existsAfter`). Creating a private `apkLink` requires `/shortCodes/{shortCode}` to exist in the same atomic batch (`existsAfter`).

## Dirty Dozen Adversarial Payloads
1. **Identity Spoofing on Profile**: Create `/users/userA/tvProfiles/p1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/shortCodes/123456`. Expected: `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Create `/shortCodes/123456` with extra key `isAdmin: true`. Expected: `PERMISSION_DENIED`.
4. **JavaScript Protocol URL**: Create `/shortCodes/123456` with `url: "javascript:alert(1)"`. Expected: `PERMISSION_DENIED`.
5. **Plain HTTP Downgrade**: Update `/users/userA/apkLinks/a1` with `url: "http://example.com/app.apk"`. Expected: `PERMISSION_DENIED`.
6. **Public Scraping Attempt**: Query `list` on `/shortCodes` or `/tvRooms`. Expected: `PERMISSION_DENIED`.
7. **ID Poisoning**: Create `/shortCodes/abc-not-six-digits` or a 1.5KB document ID. Expected: `PERMISSION_DENIED`.
8. **Cross-Tenant Overwrite**: `userB` attempts to update `/shortCodes/123456` owned by `userA`. Expected: `PERMISSION_DENIED`.
9. **Immutable Timestamp Tampering**: Update `/users/userA/tvProfiles/p1` setting `createdAt` to a client-supplied past timestamp. Expected: `PERMISSION_DENIED`.
10. **Forged `updatedAt`**: Create `/users/userA/apkLinks/a1` with `updatedAt` not equal to `request.time`. Expected: `PERMISSION_DENIED`.
11. **Orphaned APK Link**: Create `/users/userA/apkLinks/a1` with `shortCode: "654321"` without creating `/shortCodes/654321` in the same batch. Expected: `PERMISSION_DENIED`.
12. **Value Poisoning on Update**: Update `/tvRooms/123456` setting `caregiverMessage` to a 5,000-character string or non-string boolean. Expected: `PERMISSION_DENIED`.
