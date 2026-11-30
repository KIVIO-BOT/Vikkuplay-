# VikkuPlay Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Public profile documents (`users/{uid}`) contain zero PII (`email` is strictly isolated in `users/{uid}/private/account`).
2. Usernames (`usernames/{usernameLower}`) and short IDs (`vikkuIds/{vikkuId}`) cannot be hijacked by another `uid`.
3. A user may only create/update their own profile, cannot set `isSuspended: true` or elevate privileges, and cannot jump XP/coins beyond bounded per-operation limits.
4. Friend requests (`friendRequests/{requestId}`) can only be created by `fromUid == request.auth.uid`, read only by `fromUid` or `toUid`, and status-updated only by `toUid`.
5. Direct messages (`conversations/{convId}/messages/{msgId}`) can only be read or created by participants listed in `participants` (exactly 2 UIDs matching `convId`), and only `recipientUid` can mark `read: true`.
6. Notifications (`notifications/{notifId}`) can only be read/updated/deleted by `toUid == request.auth.uid`.
7. Match history (`matchHistory/{matchId}`) can only be read by a participant or admin, and created by a participant with `createdBy == request.auth.uid`.
8. Reports (`reports/{reportId}`) can only be created with `reporterUid == request.auth.uid` and `status == 'open'`, and read/updated only by admins or the reporter (read-only).

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Profile**: Create `users/{uid}` with extra field `isAdmin: true`.
2. **Identity Spoofing on Profile**: Create `users/victimUid` while signed in as `attackerUid`.
3. **Coin/XP Tampering**: Update `users/{uid}` setting `coins: 999999` (+999999 jump in one write).
4. **PII Leak Attempt**: Read `users/victimUid/private/account` while signed in as `attackerUid`.
5. **Email Spoofing Admin Bypass**: Token with `email: 'vivekguildglorybot2@gmail.com'` and `email_verified: false` reading `reports/{reportId}`.
6. **Username Hijack**: Overwrite existing `usernames/alice` with `uid: attackerUid`.
7. **Friend Request Forgery**: Create `friendRequests/{id}` with `fromUid: victimUid` while signed in as `attackerUid`.
8. **Self-Accepting Own Outgoing Friend Request**: `fromUid` updating `status: 'accepted'` on `friendRequests/{id}`.
9. **Eavesdropping Direct Messages**: `attackerUid` reading or listing `conversations/alice_bob/messages`.
10. **Notification Spoofing Update**: `fromUid` marking `notifications/{id}` `read: true` on behalf of `toUid`.
11. **ID Poisoning**: Document ID > 128 chars or containing spaces/slashes on `users/{id}` or `reports/{id}`.
12. **Terminal State Bypass on Report**: Non-admin user changing `reports/{id}` `status` from `'open'` to `'resolved'`.
