import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { DEFAULT_AVATAR_CONFIG } from '../data/catalog';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  AvatarConfig,
  DirectMessage,
  FriendEdge,
  FriendRequest,
  MatchRecord,
  NotificationItem,
  PrivacySettings,
  UserPrivateAccount,
  UserProfile,
  UserReport,
} from '../types/vikku';

export function pairDocId(a: string, b: string): string {
  return a < b ? `${a}_${b}` : `${b}_${a}`;
}

export function sanitizeUsername(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_ ]/g, '').slice(0, 24);
}

export function toUsernameLower(username: string): string {
  return username.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 24);
}

function generateVikkuId(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `VP-${num}`;
}

export async function ensureUserProfile(
  authUser: User,
  desiredUsername?: string
): Promise<{ profile: UserProfile; privateAccount: UserPrivateAccount }> {
  const userRef = doc(db, 'users', authUser.uid);
  const privRef = doc(db, 'users', authUser.uid, 'private', 'account');

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const privSnap = await getDoc(privRef);
      const profile = snap.data() as UserProfile;
      let privateAccount: UserPrivateAccount;
      if (privSnap.exists()) {
        privateAccount = privSnap.data() as UserPrivateAccount;
      } else {
        privateAccount = {
          uid: authUser.uid,
          email: (authUser.email || '').slice(0, 160),
          blockedUsers: [],
          mutedUsers: [],
          lastDailyClaimDay: '',
          dailyMissions: {},
          updatedAt: serverTimestamp(),
        };
        await setDoc(privRef, privateAccount);
      }
      return { profile, privateAccount };
    }

    // Create brand new profile with unique username & VikkuId
    const baseName = sanitizeUsername(
      desiredUsername || authUser.displayName || authUser.email?.split('@')[0] || 'Player'
    );
    const safeBase = baseName.length >= 3 ? baseName : `Player_${authUser.uid.slice(0, 4)}`;
    let finalUsername = safeBase;
    let finalLower = toUsernameLower(finalUsername);
    if (finalLower.length < 3) {
      finalLower = `player_${authUser.uid.slice(0, 4).toLowerCase()}`;
      finalUsername = finalLower;
    }

    const existingClaim = await getDoc(doc(db, 'usernames', finalLower));
    if (existingClaim.exists()) {
      const suffix = Math.floor(100 + Math.random() * 899);
      finalUsername = `${finalUsername.slice(0, 19)}_${suffix}`;
      finalLower = `${finalLower.slice(0, 19)}_${suffix}`;
    }

    let vikkuId = generateVikkuId();
    for (let i = 0; i < 4; i++) {
      const idSnap = await getDoc(doc(db, 'vikkuIds', vikkuId));
      if (!idSnap.exists()) break;
      vikkuId = generateVikkuId();
    }

    const batch = writeBatch(db);
    const newProfile: UserProfile = {
      uid: authUser.uid,
      vikkuId,
      username: finalUsername,
      usernameLower: finalLower,
      bio: 'Ready to play party games on VikkuPlay.',
      photoURL: (authUser.photoURL || '').slice(0, 512),
      avatarConfig: DEFAULT_AVATAR_CONFIG,
      level: 1,
      xp: 0,
      weeklyXp: 0,
      coins: 150,
      gamesPlayed: 0,
      wins: 0,
      streakDays: 0,
      unlockedItems: [
        'hair_sleek',
        'hair_spiky',
        'hair_bob',
        'outfit_hoodie',
        'outfit_jacket',
        'acc_none',
        'acc_headphones',
        'frame_slate',
        'frame_violet',
      ],
      achievements: ['first_steps'],
      privacy: { showLastSeen: 'everyone', allowInvites: 'everyone' },
      online: true,
      lastSeen: serverTimestamp(),
      currentRoomId: '',
      currentGame: '',
      isSuspended: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const newPrivate: UserPrivateAccount = {
      uid: authUser.uid,
      email: (authUser.email || '').slice(0, 160),
      blockedUsers: [],
      mutedUsers: [],
      lastDailyClaimDay: '',
      dailyMissions: {},
      updatedAt: serverTimestamp(),
    };

    batch.set(userRef, newProfile);
    batch.set(privRef, newPrivate);
    batch.set(doc(db, 'usernames', finalLower), {
      uid: authUser.uid,
      vikkuId,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'vikkuIds', vikkuId), {
      uid: authUser.uid,
      username: finalUsername,
      createdAt: serverTimestamp(),
    });

    await batch.commit();
    const saved = await getDoc(userRef);
    const savedPriv = await getDoc(privRef);
    return {
      profile: saved.data() as UserProfile,
      privateAccount: savedPriv.data() as UserPrivateAccount,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${authUser.uid}`);
  }
}

export function subscribeUserProfile(
  uid: string,
  cb: (profile: UserProfile | null) => void
): Unsubscribe {
  const path = `users/${uid}`;
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => cb(snap.exists() ? (snap.data() as UserProfile) : null),
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export function subscribePrivateAccount(
  uid: string,
  cb: (priv: UserPrivateAccount | null) => void
): Unsubscribe {
  const path = `users/${uid}/private/account`;
  return onSnapshot(
    doc(db, 'users', uid, 'private', 'account'),
    (snap) => cb(snap.exists() ? (snap.data() as UserPrivateAccount) : null),
    (err) => handleFirestoreError(err, OperationType.GET, path)
  );
}

export async function updateUsernameUnique(
  currentProfile: UserProfile,
  nextRawUsername: string
): Promise<void> {
  const cleaned = sanitizeUsername(nextRawUsername);
  const nextLower = toUsernameLower(cleaned);
  if (cleaned.length < 3 || nextLower.length < 3) {
    throw new Error('Username must be at least 3 letters or numbers.');
  }
  if (nextLower === currentProfile.usernameLower && cleaned === currentProfile.username) return;

  try {
    if (nextLower !== currentProfile.usernameLower) {
      const claimRef = doc(db, 'usernames', nextLower);
      const claimSnap = await getDoc(claimRef);
      if (claimSnap.exists() && claimSnap.data().uid !== currentProfile.uid) {
        throw new Error('That username is already taken.');
      }
      const batch = writeBatch(db);
      batch.delete(doc(db, 'usernames', currentProfile.usernameLower));
      batch.set(claimRef, {
        uid: currentProfile.uid,
        vikkuId: currentProfile.vikkuId,
        createdAt: serverTimestamp(),
      });
      batch.update(doc(db, 'users', currentProfile.uid), {
        username: cleaned,
        usernameLower: nextLower,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } else {
      await updateDoc(doc(db, 'users', currentProfile.uid), {
        username: cleaned,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('already taken')) throw error;
    handleFirestoreError(error, OperationType.UPDATE, `users/${currentProfile.uid}`);
  }
}

export async function updateProfileDetails(
  uid: string,
  updates: {
    bio?: string;
    avatarConfig?: AvatarConfig;
    privacy?: PrivacySettings;
    online?: boolean;
    currentRoomId?: string;
    currentGame?: string;
  }
): Promise<void> {
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.bio !== undefined) payload.bio = updates.bio.slice(0, 160);
  if (updates.avatarConfig !== undefined) payload.avatarConfig = updates.avatarConfig;
  if (updates.privacy !== undefined) payload.privacy = updates.privacy;
  if (updates.online !== undefined) {
    payload.online = updates.online;
    payload.lastSeen = serverTimestamp();
  }
  if (updates.currentRoomId !== undefined) payload.currentRoomId = updates.currentRoomId.slice(0, 20);
  if (updates.currentGame !== undefined) payload.currentGame = updates.currentGame.slice(0, 40);

  try {
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function searchPlayers(searchTerm: string, myUid: string): Promise<UserProfile[]> {
  const trimmed = searchTerm.trim();
  if (!trimmed) return [];

  try {
    const results = new Map<string, UserProfile>();
    const upper = trimmed.toUpperCase();

    // Lookup by exact VikkuID
    if (upper.startsWith('VP-') && /^VP-[0-9]{6}$/.test(upper)) {
      const idSnap = await getDoc(doc(db, 'vikkuIds', upper));
      if (idSnap.exists()) {
        const targetUid = idSnap.data().uid as string;
        if (targetUid !== myUid) {
          const userSnap = await getDoc(doc(db, 'users', targetUid));
          if (userSnap.exists()) {
            const p = userSnap.data() as UserProfile;
            if (!p.isSuspended) results.set(p.uid, p);
          }
        }
      }
    }

    // Prefix search on usernameLower
    const lower = toUsernameLower(trimmed);
    if (lower.length >= 2) {
      const q = query(
        collection(db, 'users'),
        where('isSuspended', '==', false),
        where('usernameLower', '>=', lower),
        where('usernameLower', '<=', `${lower}\uf8ff`),
        limit(12)
      );
      const snap = await getDocs(q);
      snap.forEach((d) => {
        const p = d.data() as UserProfile;
        if (p.uid !== myUid) results.set(p.uid, p);
      });
    }

    return Array.from(results.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function getUsersByIds(uids: string[]): Promise<Record<string, UserProfile>> {
  const map: Record<string, UserProfile> = {};
  const unique = Array.from(new Set(uids)).filter(Boolean);
  await Promise.all(
    unique.map(async (uid) => {
      try {
        const snap = await getDoc(doc(db, 'users', uid));
        if (snap.exists()) {
          map[uid] = snap.data() as UserProfile;
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `users/${uid}`);
      }
    })
  );
  return map;
}

export function subscribeFriends(uid: string, cb: (friends: FriendEdge[]) => void): Unsubscribe {
  const path = `users/${uid}/friends`;
  return onSnapshot(
    collection(db, 'users', uid, 'friends'),
    (snap) => {
      const list: FriendEdge[] = [];
      snap.forEach((d) => list.push(d.data() as FriendEdge));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export function subscribeFriendRequests(
  uid: string,
  cb: (incoming: FriendRequest[], outgoing: FriendRequest[]) => void
): Unsubscribe {
  const incomingQ = query(
    collection(db, 'friendRequests'),
    where('toUid', '==', uid),
    where('status', '==', 'pending')
  );
  const outgoingQ = query(
    collection(db, 'friendRequests'),
    where('fromUid', '==', uid),
    where('status', '==', 'pending')
  );

  let inc: FriendRequest[] = [];
  let out: FriendRequest[] = [];

  const u1 = onSnapshot(
    incomingQ,
    (snap) => {
      inc = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
      cb(inc, out);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
  );
  const u2 = onSnapshot(
    outgoingQ,
    (snap) => {
      out = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FriendRequest, 'id'>) }));
      cb(inc, out);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'friendRequests')
  );

  return () => {
    u1();
    u2();
  };
}

export async function sendFriendRequest(
  me: UserProfile,
  target: UserProfile
): Promise<void> {
  const reqId = pairDocId(me.uid, target.uid);
  const reqRef = doc(db, 'friendRequests', reqId);

  try {
    const existing = await getDoc(reqRef);
    if (existing.exists()) {
      const data = existing.data();
      if (data.status === 'pending') {
        throw new Error('A friend request is already pending.');
      }
      if (data.status === 'accepted') {
        throw new Error('You are already friends.');
      }
      await deleteDoc(reqRef);
    }

    await setDoc(reqRef, {
      fromUid: me.uid,
      toUid: target.uid,
      fromUsername: me.username.slice(0, 32),
      fromVikkuId: me.vikkuId,
      toUsername: target.username.slice(0, 32),
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await createNotification({
      toUid: target.uid,
      fromUid: me.uid,
      fromUsername: me.username,
      type: 'friend_request',
      title: 'New Friend Request',
      body: `${me.username} (${me.vikkuId}) wants to be your friend on VikkuPlay.`,
    });
  } catch (error) {
    if (error instanceof Error && (error.message.includes('already') || error.message.includes('pending'))) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `friendRequests/${reqId}`);
  }
}

export async function acceptFriendRequest(req: FriendRequest, me: UserProfile): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'friendRequests', req.id), {
      status: 'accepted',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', me.uid, 'friends', req.fromUid), {
      friendUid: req.fromUid,
      username: req.fromUsername,
      vikkuId: req.fromVikkuId,
      addedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'users', req.fromUid, 'friends', me.uid), {
      friendUid: me.uid,
      username: me.username,
      vikkuId: me.vikkuId,
      addedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `friendRequests/${req.id}`);
  }
}

export async function rejectFriendRequest(reqId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'friendRequests', reqId), {
      status: 'rejected',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `friendRequests/${reqId}`);
  }
}

export async function removeFriend(myUid: string, friendUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', myUid, 'friends', friendUid));
    batch.delete(doc(db, 'users', friendUid, 'friends', myUid));
    const reqRef = doc(db, 'friendRequests', pairDocId(myUid, friendUid));
    const reqSnap = await getDoc(reqRef);
    if (reqSnap.exists()) {
      batch.delete(reqRef);
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${myUid}/friends/${friendUid}`);
  }
}

export function subscribeConversation(
  myUid: string,
  friendUid: string,
  cb: (msgs: DirectMessage[]) => void
): Unsubscribe {
  const convId = pairDocId(myUid, friendUid);
  const path = `conversations/${convId}/messages`;
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    where('participants', 'array-contains', myUid),
    orderBy('createdAt', 'asc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DirectMessage, 'id'>) }));
      cb(list);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, path)
  );
}

export async function sendDirectMessage(
  me: UserProfile,
  recipientUid: string,
  text: string
): Promise<void> {
  const clean = text.trim().slice(0, 600);
  if (!clean) return;
  const convId = pairDocId(me.uid, recipientUid);
  const msgRef = doc(collection(db, 'conversations', convId, 'messages'));
  const participants = [me.uid, recipientUid].sort();
  try {
    await setDoc(msgRef, {
      senderUid: me.uid,
      recipientUid,
      senderUsername: me.username.slice(0, 32),
      participants,
      text: clean,
      read: false,
      createdAt: serverTimestamp(),
    });
    await createNotification({
      toUid: recipientUid,
      fromUid: me.uid,
      fromUsername: me.username,
      type: 'message',
      title: `Message from ${me.username}`,
      body: clean.slice(0, 120),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `conversations/${convId}/messages`);
  }
}

export async function markDirectMessageRead(convId: string, msgId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msgId), { read: true });
  } catch {
    // non-fatal if already read
  }
}

export function subscribeNotifications(
  uid: string,
  cb: (notifs: NotificationItem[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('toUid', '==', uid),
    orderBy('createdAt', 'desc'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NotificationItem, 'id'>) })));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
  );
}

export async function createNotification(input: {
  toUid: string;
  fromUid: string;
  fromUsername?: string;
  type: NotificationItem['type'];
  title: string;
  body: string;
  roomId?: string;
}): Promise<void> {
  const ref = doc(collection(db, 'notifications'));
  try {
    const payload: Record<string, unknown> = {
      toUid: input.toUid,
      fromUid: input.fromUid,
      type: input.type,
      title: input.title.slice(0, 80),
      body: input.body.slice(0, 240),
      read: false,
      createdAt: serverTimestamp(),
    };
    if (input.fromUsername) payload.fromUsername = input.fromUsername.slice(0, 32);
    if (input.roomId) payload.roomId = input.roomId.slice(0, 20);
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'notifications');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), { read: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(notifs: NotificationItem[]): Promise<void> {
  const unread = notifs.filter((n) => !n.read);
  if (unread.length === 0) return;
  try {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'notifications', n.id), { read: true });
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'notifications');
  }
}

export async function toggleBlockUser(
  uid: string,
  currentBlocked: string[],
  targetUid: string
): Promise<string[]> {
  const exists = currentBlocked.includes(targetUid);
  const next = exists
    ? currentBlocked.filter((x) => x !== targetUid)
    : [...currentBlocked, targetUid].slice(0, 100);
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'account'), {
      blockedUsers: next,
      updatedAt: serverTimestamp(),
    });
    return next;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/account`);
  }
}

export async function submitUserReport(input: {
  reporterUid: string;
  targetUid: string;
  targetUsername?: string;
  reason: string;
  details?: string;
  roomId?: string;
}): Promise<void> {
  const ref = doc(collection(db, 'reports'));
  try {
    const payload: Record<string, unknown> = {
      reporterUid: input.reporterUid,
      targetUid: input.targetUid,
      reason: input.reason.slice(0, 80),
      status: 'open',
      createdAt: serverTimestamp(),
    };
    if (input.targetUsername) payload.targetUsername = input.targetUsername.slice(0, 32);
    if (input.details) payload.details = input.details.slice(0, 500);
    if (input.roomId) payload.roomId = input.roomId.slice(0, 20);
    await setDoc(ref, payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, 'reports');
  }
}

export function subscribeReportsForAdmin(cb: (reports: UserReport[]) => void): Unsubscribe {
  const q = query(collection(db, 'reports'), orderBy('createdAt', 'desc'), limit(40));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<UserReport, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'reports')
  );
}

export async function updateReportStatus(reportId: string, status: 'reviewed' | 'resolved'): Promise<void> {
  try {
    await updateDoc(doc(db, 'reports', reportId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${reportId}`);
  }
}

export async function adminToggleSuspendUser(targetUid: string, suspend: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', targetUid), {
      isSuspended: suspend,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
  }
}

export async function fetchLeaderboard(mode: 'weekly' | 'alltime' = 'weekly'): Promise<UserProfile[]> {
  try {
    const field = mode === 'weekly' ? 'weeklyXp' : 'xp';
    const q = query(
      collection(db, 'users'),
      where('isSuspended', '==', false),
      orderBy(field, 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export function subscribeMatchHistory(uid: string, cb: (matches: MatchRecord[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'matchHistory'),
    where('participantUids', 'array-contains', uid),
    orderBy('playedAt', 'desc'),
    limit(15)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<MatchRecord, 'id'>) }))),
    (err) => handleFirestoreError(err, OperationType.LIST, 'matchHistory')
  );
}

export async function saveMatchHistory(record: Omit<MatchRecord, 'id' | 'playedAt'>): Promise<void> {
  const ref = doc(db, 'matchHistory', `${record.roomId}_${Date.now()}`);
  try {
    await setDoc(ref, {
      ...record,
      playedAt: serverTimestamp(),
    });
  } catch {
    // ignore duplicate write if multiple clients submit same match
  }
}
