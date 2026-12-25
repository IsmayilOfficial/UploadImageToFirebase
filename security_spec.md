# LumaDrop Firestore Security Specification

## 1. Data Invariants

1. Every `ImageAsset` document in `/images/{imageId}` must be owned by a verified authenticated user (`ownerId == request.auth.uid` and `request.auth.token.email_verified == true`).
2. `imageId` and `ownerId` must match `^[a-zA-Z0-9_-]+$` and stay within 128 characters.
3. `mimeType` is restricted to `image/jpeg`, `image/png`, `image/webp`, `image/gif`, `image/avif`; `sizeBytes` must be `> 0` and `<= 10485760` (10 MB).
4. `createdAt` and `updatedAt` must equal `request.time` on creation, and `createdAt`, `id`, `ownerId`, `storagePath` are immutable on update.
5. `users/{userId}` documents contain PII (`email`) and may only be read, created, or updated by the owning user (`userId == request.auth.uid`); listing `/users` is denied.
6. Collection `list` queries on `/images` must be explicitly scoped by `resource.data.ownerId == request.auth.uid`.
7. `album` must be a non-empty string (`<= 60` chars) and `tags` must be a bounded list (`<= 10` items, each `<= 32` chars).

## 2. Adversarial Test Payloads ("Dirty Dozen")

1. **Unauthenticated Create**: Create `/images/img1` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Create**: Create `/images/img1` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Owner Spoofing**: Create `/images/img1` with `ownerId: "victim-uid"` while signed in as `"attacker-uid"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: Create `/images/img1` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
5. **Disallowed MIME Type**: Create `/images/img1` with `mimeType: "application/x-msdownload"` -> `PERMISSION_DENIED`.
6. **Oversized File Payload**: Create `/images/img1` with `sizeBytes: 50000000` -> `PERMISSION_DENIED`.
7. **Forged Timestamp**: Create `/images/img1` with backdated `createdAt` not matching `request.time` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: Create `/images/bad$id` with invalid characters -> `PERMISSION_DENIED`.
9. **Cross-Tenant Read**: Get or list `/images/{id}` owned by another user -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: Update `ownerId` or `storagePath` on an existing `/images/{id}` -> `PERMISSION_DENIED`.
11. **User Enumeration**: List `/users` collection -> `PERMISSION_DENIED`.
12. **PII Cross-Read**: Get `/users/other-uid` -> `PERMISSION_DENIED`.
