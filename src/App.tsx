import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Bell,
  Coins,
  Gamepad2,
  Home,
  MessageSquare,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import { computeLevelAndRemainder, DAILY_MISSIONS_DEF } from './data/catalog';
import {
  createNotification,
  ensureUserProfile,
  getUsersByIds,
  markAllNotificationsRead,
  markNotificationRead,
  saveMatchHistory,
  subscribeFriendRequests,
  subscribeFriends,
  subscribeMatchHistory,
  subscribeNotifications,
  subscribePrivateAccount,
  subscribeUserProfile,
  toggleBlockUser,
  updateProfileDetails,
} from './services/firestoreService';
import { ServerEvent, socketClient } from './services/socketClient';
import { VoiceStatus, WebRTCVoiceManager } from './services/webrtcVoice';
import { soundFx } from './utils/soundFx';
import {
  FriendEdge,
  FriendRequest,
  GameType,
  MatchRecord,
  MiniGameSubMode,
  NavTab,
  NotificationItem,
  PublicRoomSummary,
  RoomState,
  UserPrivateAccount,
  UserProfile,
} from './types/vikku';
import { AuthScreen } from './components/AuthScreen';
import { AvatarSvg } from './components/AvatarSvg';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsView } from './components/FriendsView';
import { GamesView } from './components/GamesView';
import { HomeView } from './components/HomeView';
import { MessagesView } from './components/MessagesView';
import {
  AndroidPackagingModal,
  CreateRoomModal,
  DailyRewardsModal,
  JoinRoomModal,
  LeaderboardModal,
  NotificationsModal,
  ReportUserModal,
} from './components/Modals';
import { ProfileView } from './components/ProfileView';
import { RoomArena } from './components/RoomArena';

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateAccount, setPrivateAccount] = useState<UserPrivateAccount | null>(null);

  // Social & Firestore state
  const [friends, setFriends] = useState<FriendEdge[]>([]);
  const [friendProfiles, setFriendProfiles] = useState<UserProfile[]>([]);
  const [incomingReqs, setIncomingReqs] = useState<FriendRequest[]>([]);
  const [outgoingReqs, setOutgoingReqs] = useState<FriendRequest[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [recentMatches, setRecentMatches] = useState<MatchRecord[]>([]);

  // Navigation & Modals
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [selectedChatFriendUid, setSelectedChatFriendUid] = useState<string | null>(null);
  const [showCreateRoom, setShowCreateRoom] = useState<GameType | null>(null);
  const [showJoinRoom, setShowJoinRoom] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showDailyRewards, setShowDailyRewards] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showAndroidGuide, setShowAndroidGuide] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ uid: string; username: string; roomId?: string } | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);

  // Live Multiplayer & Presence State
  const [publicRooms, setPublicRooms] = useState<PublicRoomSummary[]>([]);
  const [activeRoom, setActiveRoom] = useState<RoomState | null>(null);
  const [roomError, setRoomError] = useState('');
  const [presenceMap, setPresenceMap] = useState<
    Record<string, { online: boolean; roomId?: string; gameType?: string }>
  >({});
  const [liveToast, setLiveToast] = useState<{
    title: string;
    body: string;
    roomId?: string;
  } | null>(null);

  // WebRTC Voice State
  const [voiceStatus, setVoiceStatus] = useState<VoiceStatus>('disconnected');
  const [voiceError, setVoiceError] = useState('');
  const [voiceJoined, setVoiceJoined] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [speakerMuted, setSpeakerMuted] = useState(false);
  const [speakingLevels, setSpeakingLevels] = useState<Record<string, number>>({});
  const [peerVolumes, setPeerVolumes] = useState<Record<string, number>>({});

  const voiceRef = useRef<WebRTCVoiceManager | null>(null);
  const claimedMatchesRef = useRef<Set<string>>(new Set());
  const profileRef = useRef<UserProfile | null>(null);
  profileRef.current = profile;
  const activeRoomRef = useRef<RoomState | null>(null);
  activeRoomRef.current = activeRoom;

  // Initialize WebRTC Voice Manager
  useEffect(() => {
    voiceRef.current = new WebRTCVoiceManager({
      onSignal: (toUid, kind, payload) => {
        socketClient.send({ type: 'webrtc:signal', toUid, kind, payload });
      },
      onSpeakingLevels: (levels) => setSpeakingLevels(levels),
      onStatusChange: (status, err) => {
        setVoiceStatus(status);
        if (err) setVoiceError(err);
        else if (status === 'connected') setVoiceError('');
      },
    });
    return () => {
      voiceRef.current?.leaveVoice();
    };
  }, []);

  // Auth lifecycle
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      if (!u) {
        setProfile(null);
        setPrivateAccount(null);
        setActiveRoom(null);
        voiceRef.current?.leaveVoice();
        socketClient.disconnect();
        setAuthReady(true);
        return;
      }

      try {
        const { profile: p, privateAccount: priv } = await ensureUserProfile(u);
        setProfile(p);
        setPrivateAccount(priv);
        await updateProfileDetails(u.uid, { online: true });
        socketClient.connect();
      } catch (err) {
        console.error(err);
      } finally {
        setAuthReady(true);
      }
    });
    return () => unsub();
  }, []);

  // Firestore real-time subscriptions once authenticated
  useEffect(() => {
    if (!authUser) return;
    const uid = authUser.uid;
    const u1 = subscribeUserProfile(uid, setProfile);
    const u2 = subscribePrivateAccount(uid, setPrivateAccount);
    const u3 = subscribeFriends(uid, setFriends);
    const u4 = subscribeFriendRequests(uid, (inc, out) => {
      setIncomingReqs(inc);
      setOutgoingReqs(out);
    });
    const u5 = subscribeNotifications(uid, setNotifications);
    const u6 = subscribeMatchHistory(uid, setRecentMatches);

    const onUnload = () => {
      updateProfileDetails(uid, { online: false, currentRoomId: '', currentGame: '' }).catch(() => {});
    };
    window.addEventListener('beforeunload', onUnload);

    return () => {
      u1();
      u2();
      u3();
      u4();
      u5();
      u6();
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [authUser]);

  // Hydrate friend profile cards whenever friends list changes
  useEffect(() => {
    if (friends.length === 0) {
      setFriendProfiles([]);
      return;
    }
    const ids = friends.map((f) => f.friendUid);
    getUsersByIds(ids).then((map) => {
      setFriendProfiles(ids.map((id) => map[id]).filter(Boolean));
    });
  }, [friends]);

  // Verify & Persist Match Rewards via Express Backend + Firestore
  const handleMatchCompletion = useCallback(async (room: RoomState) => {
    const receipt = room.matchReceipt;
    const curProfile = profileRef.current;
    if (!receipt || !curProfile || claimedMatchesRef.current.has(receipt.matchId)) return;
    claimedMatchesRef.current.add(receipt.matchId);

    soundFx.playVictory();

    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/rewards/claim-match', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ matchReceipt: receipt }),
      });
      if (!res.ok) return;
      const verified = (await res.json()) as {
        xpEarned: number;
        coinsEarned: number;
        isWinner: boolean;
      };

      const nextXp = curProfile.xp + verified.xpEarned;
      const nextLevel = computeLevelAndRemainder(nextXp).level;
      const nextWins = curProfile.wins + (verified.isWinner ? 1 : 0);
      const nextAch = [...curProfile.achievements];
      if (verified.isWinner && !nextAch.includes('first_win')) nextAch.push('first_win');
      if (nextWins >= 5 && !nextAch.includes('five_wins')) nextAch.push('five_wins');

      await updateDoc(doc(db, 'users', curProfile.uid), {
        xp: nextXp,
        weeklyXp: curProfile.weeklyXp + verified.xpEarned,
        level: nextLevel,
        coins: curProfile.coins + verified.coinsEarned,
        gamesPlayed: curProfile.gamesPlayed + 1,
        wins: nextWins,
        achievements: nextAch,
        updatedAt: serverTimestamp(),
      });

      // Update daily mission counters locally in private doc
      const today = new Date().toISOString().slice(0, 10);
      const curMissions = { ...(privateAccount?.dailyMissions || {}) };
      const playCur = curMissions.play_match?.day === today ? curMissions.play_match : { progress: 0, claimed: false, day: today };
      curMissions.play_match = { ...playCur, progress: playCur.progress + 1 };
      if (verified.isWinner) {
        const winCur = curMissions.win_match?.day === today ? curMissions.win_match : { progress: 0, claimed: false, day: today };
        curMissions.win_match = { ...winCur, progress: winCur.progress + 1 };
      }
      await updateDoc(doc(db, 'users', curProfile.uid, 'private', 'account'), {
        dailyMissions: curMissions,
        updatedAt: serverTimestamp(),
      });

      // Host persists match history record once
      if (room.hostUid === curProfile.uid) {
        const winnerObj = receipt.results.find((r) => r.uid === receipt.winnerUid) || receipt.results[0];
        await saveMatchHistory({
          roomId: receipt.roomId,
          gameType: receipt.gameType,
          winnerUid: receipt.winnerUid,
          winnerUsername: winnerObj?.username || 'Winner',
          participantUids: receipt.results.map((r) => r.uid),
          results: receipt.results,
          createdBy: curProfile.uid,
        });
      }
    } catch {
      // ignore if already synced
    }
  }, [privateAccount]);

  // WebSocket event handler
  useEffect(() => {
    const unsub = socketClient.subscribe((ev: ServerEvent) => {
      if (ev.type === 'rooms:list') {
        setPublicRooms(ev.rooms);
      } else if (ev.type === 'room:state') {
        setRoomError('');
        setActiveRoom(ev.room);
        if (ev.room.status === 'RESULTS' && ev.room.matchReceipt) {
          handleMatchCompletion(ev.room);
        }
      } else if (ev.type === 'room:closed') {
        setActiveRoom(null);
        setVoiceJoined(false);
        voiceRef.current?.leaveVoice();
        setLiveToast({ title: 'Room Closed', body: ev.reason });
      } else if (ev.type === 'room:error') {
        setRoomError(ev.message);
        soundFx.playWrong();
      } else if (ev.type === 'room:invite') {
        soundFx.playNotify();
        setLiveToast({
          title: `Invite from ${ev.fromUsername}`,
          body: `Join ${ev.roomName} (${ev.roomId})`,
          roomId: ev.roomId,
        });
      } else if (ev.type === 'presence:snapshot') {
        setPresenceMap(ev.users);
      } else if (ev.type === 'presence:update') {
        setPresenceMap((prev) => ({
          ...prev,
          [ev.uid]: { online: ev.online, roomId: ev.roomId, gameType: ev.gameType },
        }));
      } else if (ev.type === 'voice:peer_joined') {
        voiceRef.current?.handlePeerJoinedVoice(ev.uid);
      } else if (ev.type === 'voice:peer_left') {
        voiceRef.current?.handlePeerLeftVoice(ev.uid);
      } else if (ev.type === 'webrtc:signal') {
        voiceRef.current?.handleIncomingSignal(ev.fromUid, ev.kind, ev.payload);
      }
    });
    return () => unsub();
  }, [handleMatchCompletion]);

  // Sync user's currentRoomId to Firestore when entering/leaving room
  useEffect(() => {
    if (!profile) return;
    const roomId = activeRoom?.roomId || '';
    const gameType = activeRoom?.gameType || '';
    if (profile.currentRoomId !== roomId || profile.currentGame !== gameType) {
      updateProfileDetails(profile.uid, { currentRoomId: roomId, currentGame: gameType }).catch(() => {});
    }
  }, [activeRoom?.roomId, activeRoom?.gameType, profile]);

  const playerPayload = useMemo(() => {
    if (!profile) return null;
    return {
      username: profile.username,
      vikkuId: profile.vikkuId,
      avatarConfig: profile.avatarConfig,
      level: profile.level,
    };
  }, [profile]);

  const handleCreateRoom = (opts: {
    name: string;
    gameType: GameType;
    miniSubMode: MiniGameSubMode;
    isPrivate: boolean;
    maxPlayers: number;
  }) => {
    if (!playerPayload) return;
    soundFx.playJoin();
    socketClient.send({ type: 'room:create', ...opts, player: playerPayload });
    setShowCreateRoom(null);
  };

  const handleJoinRoom = (roomId: string) => {
    if (!playerPayload) return;
    soundFx.playJoin();
    socketClient.send({ type: 'room:join', roomId, player: playerPayload });
    setShowJoinRoom(false);
    setLiveToast(null);
  };

  const handleQuickPlay = (gameType: GameType) => {
    if (!playerPayload) return;
    soundFx.playJoin();
    socketClient.send({ type: 'room:quick_play', gameType, player: playerPayload });
  };

  const handleLeaveRoom = () => {
    if (voiceJoined) {
      voiceRef.current?.leaveVoice();
      setVoiceJoined(false);
    }
    socketClient.send({ type: 'room:leave' });
    setActiveRoom(null);
    setRoomError('');
  };

  // Voice Controls
  const handleJoinVoice = async () => {
    if (!profile || !activeRoom || !voiceRef.current) return;
    setVoiceError('');
    const ok = await voiceRef.current.joinVoice(profile.uid, activeRoom.players);
    if (ok) {
      setVoiceJoined(true);
      setMicMuted(false);
      socketClient.send({ type: 'voice:join' });
    }
  };

  const handleLeaveVoice = () => {
    voiceRef.current?.leaveVoice();
    setVoiceJoined(false);
    socketClient.send({ type: 'voice:leave' });
  };

  const handleToggleMic = () => {
    const next = !micMuted;
    setMicMuted(next);
    voiceRef.current?.setMicMuted(next);
    socketClient.send({ type: 'voice:mic_mute', muted: next });
  };

  const handleToggleSpeaker = () => {
    const next = !speakerMuted;
    setSpeakerMuted(next);
    voiceRef.current?.setSpeakerMuted(next);
  };

  const handlePeerVolume = (uid: string, vol: number) => {
    setPeerVolumes((prev) => ({ ...prev, [uid]: vol }));
    voiceRef.current?.setPeerVolume(uid, vol);
  };

  // Invite Friend to Active Room
  const handleInviteFriend = async (friendUid: string) => {
    if (!profile || !activeRoom) return;
    socketClient.send({ type: 'room:invite_friend', toUid: friendUid });
    await createNotification({
      toUid: friendUid,
      fromUid: profile.uid,
      fromUsername: profile.username,
      type: 'room_invite',
      title: 'Party Room Invitation',
      body: `${profile.username} invited you to ${activeRoom.name} (${activeRoom.roomId})`,
      roomId: activeRoom.roomId,
    });
    setLiveToast({ title: 'Invitation Sent', body: 'Your friend received a live room invite.' });
  };

  // Daily Rewards & Missions Claims (Server Validated)
  const handleClaimDaily = async (): Promise<string | null> => {
    if (!profile || !privateAccount) return 'Profile not loaded.';
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/rewards/claim-daily', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentStreakDays: profile.streakDays,
          clientLastClaimDay: privateAccount.lastDailyClaimDay,
        }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Unable to claim daily reward.';

      const nextXp = profile.xp + data.xp;
      const nextLevel = computeLevelAndRemainder(nextXp).level;
      const nextAch = [...profile.achievements];
      if (data.streakDays >= 3 && !nextAch.includes('streak_3')) nextAch.push('streak_3');

      try {
        await updateDoc(doc(db, 'users', profile.uid), {
          xp: nextXp,
          weeklyXp: profile.weeklyXp + data.xp,
          level: nextLevel,
          coins: profile.coins + data.coins,
          streakDays: data.streakDays,
          achievements: nextAch,
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'users', profile.uid, 'private', 'account'), {
          lastDailyClaimDay: data.day,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${profile.uid}`);
      }
      soundFx.playCorrect();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Network error.';
    }
  };

  const handleClaimMission = async (missionId: string): Promise<string | null> => {
    if (!profile || !privateAccount) return 'Profile not loaded.';
    const today = new Date().toISOString().slice(0, 10);
    const prog = privateAccount.dailyMissions?.[missionId]?.day === today
      ? privateAccount.dailyMissions[missionId].progress
      : 0;
    const def = DAILY_MISSIONS_DEF.find((m) => m.id === missionId);
    if (!def) return 'Unknown mission.';

    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch('/api/rewards/claim-mission', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ missionId, clientProgress: prog }),
      });
      const data = await res.json();
      if (!res.ok) return data.error || 'Could not claim mission.';

      const nextXp = profile.xp + data.xp;
      const nextLevel = computeLevelAndRemainder(nextXp).level;
      const nextMissions = {
        ...(privateAccount.dailyMissions || {}),
        [missionId]: { progress: Math.max(def.target, prog), claimed: true, day: today },
      };

      await updateDoc(doc(db, 'users', profile.uid), {
        xp: nextXp,
        weeklyXp: profile.weeklyXp + data.xp,
        level: nextLevel,
        coins: profile.coins + data.coins,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'users', profile.uid, 'private', 'account'), {
        dailyMissions: nextMissions,
        updatedAt: serverTimestamp(),
      });
      soundFx.playCorrect();
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Mission claim failed.';
    }
  };

  const handleToggleBlock = async (targetUid: string) => {
    if (!profile || !privateAccount) return;
    await toggleBlockUser(profile.uid, privateAccount.blockedUsers || [], targetUid);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0B0D17] flex items-center justify-center text-slate-300 text-sm">
        Loading VikkuPlay...
      </div>
    );
  }

  if (!authUser || !profile) {
    return <AuthScreen />;
  }

  if (profile.isSuspended) {
    return (
      <div className="min-h-screen bg-[#0B0D17] flex items-center justify-center p-6">
        <div className="max-w-md w-full p-6 rounded-2xl bg-[#131728] border border-rose-500/40 text-center space-y-4">
          <h1 className="text-xl font-bold text-white">Account Suspended</h1>
          <p className="text-sm text-slate-300">
            This account has been suspended by a VikkuPlay moderator due to community guideline violations.
          </p>
          <button
            type="button"
            onClick={() => auth.signOut()}
            className="min-h-[42px] px-5 py-2 rounded-xl bg-white/10 text-white text-sm font-semibold"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const todayStr = new Date().toISOString().slice(0, 10);
  const dailyClaimedToday = privateAccount?.lastDailyClaimDay === todayStr;

  const navItems: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'games', label: 'Games', icon: Gamepad2 },
    { id: 'friends', label: 'Friends', icon: Users },
    { id: 'messages', label: 'Messages', icon: MessageSquare },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  return (
    <div className="min-h-screen bg-[#0B0D17] text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#101322] border-r border-white/10 p-5 justify-between z-30">
        <div className="space-y-7">
          <div className="flex items-center gap-3 px-2">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-600 to-pink-500 flex items-center justify-center">
              <Gamepad2 className="w-5 h-5 text-white" />
            </div>
            <span className="text-xl font-extrabold font-display tracking-tight text-white">
              VikkuPlay
            </span>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = !activeRoom && activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    soundFx.playClick();
                    if (activeRoom) {
                      setActiveTab(item.id);
                    } else {
                      setActiveTab(item.id);
                    }
                  }}
                  className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between text-sm font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/15 text-white border border-violet-500/35'
                      : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </span>
                  {item.id === 'friends' && incomingReqs.length > 0 && (
                    <span className="text-xs font-mono-nums text-pink-400">{incomingReqs.length}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {activeRoom && (
            <button
              type="button"
              onClick={() => setActiveTab('games')}
              className="w-full p-3.5 rounded-2xl bg-violet-600/20 border border-violet-500/40 text-left space-y-1"
            >
              <div className="text-xs font-bold text-violet-300">Active Room</div>
              <div className="text-sm font-bold text-white truncate">{activeRoom.name}</div>
              <div className="text-xs font-mono-nums text-slate-300">{activeRoom.roomId}</div>
            </button>
          )}
        </div>

        {/* Bottom Profile Strip */}
        <div className="p-3 rounded-2xl bg-[#131728] border border-white/10 flex items-center gap-3">
          <AvatarSvg config={profile.avatarConfig} size={40} />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-white truncate">{profile.username}</div>
            <div className="text-[11px] font-mono-nums text-amber-300">{profile.coins} Coins</div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-20 h-14 bg-[#0B0D17]/90 backdrop-blur-md border-b border-white/10 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-600 to-pink-500 flex items-center justify-center">
              <Gamepad2 className="w-4 h-4 text-white" />
            </div>
            <span className="text-base font-extrabold font-display text-white">VikkuPlay</span>
          </div>

          <div className="hidden lg:block text-xs text-slate-400 font-medium">
            {activeRoom ? `Room ${activeRoom.roomId} · ${activeRoom.name}` : 'Social Party Gaming Platform'}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowDailyRewards(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#131728] border border-white/10 text-xs font-mono-nums font-semibold text-amber-300 inline-flex items-center gap-1.5 hover:border-amber-500/40"
            >
              <Coins className="w-3.5 h-3.5" />
              {profile.coins}
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !sfxMuted;
                setSfxMuted(next);
                soundFx.setMuted(next);
              }}
              aria-label={sfxMuted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#131728] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center"
            >
              {sfxMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => setShowNotifications(true)}
              aria-label="Notifications"
              className="relative min-h-[38px] min-w-[38px] rounded-xl bg-[#131728] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-pink-600 text-[10px] font-mono-nums font-bold text-white flex items-center justify-center">
                  {unreadNotifCount}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Main Scrollable Viewport */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-24 lg:pb-8">
          {activeRoom ? (
            <RoomArena
              room={activeRoom}
              myUid={profile.uid}
              friends={friendProfiles}
              roomError={roomError}
              voiceStatus={voiceStatus}
              voiceError={voiceError}
              voiceJoined={voiceJoined}
              micMuted={micMuted}
              speakerMuted={speakerMuted}
              speakingLevels={speakingLevels}
              peerVolumes={peerVolumes}
              onJoinVoice={handleJoinVoice}
              onLeaveVoice={handleLeaveVoice}
              onToggleMic={handleToggleMic}
              onToggleSpeaker={handleToggleSpeaker}
              onChangePeerVolume={handlePeerVolume}
              onInviteFriend={handleInviteFriend}
              onReportPlayer={(uid, username) =>
                setReportTarget({ uid, username, roomId: activeRoom.roomId })
              }
              onLeaveRoom={handleLeaveRoom}
            />
          ) : (
            <>
              {activeTab === 'home' && (
                <HomeView
                  profile={profile}
                  friendProfiles={friendProfiles}
                  presenceMap={presenceMap}
                  publicRooms={publicRooms}
                  recentMatches={recentMatches}
                  dailyClaimedToday={dailyClaimedToday}
                  onQuickPlay={handleQuickPlay}
                  onOpenCreateRoom={(g) => setShowCreateRoom(g || 'spy')}
                  onOpenJoinRoom={() => setShowJoinRoom(true)}
                  onJoinPublicRoom={handleJoinRoom}
                  onOpenDailyRewards={() => setShowDailyRewards(true)}
                  onOpenLeaderboard={() => setShowLeaderboard(true)}
                  onGoToTab={setActiveTab}
                />
              )}
              {activeTab === 'games' && (
                <GamesView
                  publicRooms={publicRooms}
                  onQuickPlay={handleQuickPlay}
                  onOpenCreateRoom={(g) => setShowCreateRoom(g || 'spy')}
                  onOpenJoinRoom={() => setShowJoinRoom(true)}
                  onJoinPublicRoom={handleJoinRoom}
                />
              )}
              {activeTab === 'friends' && (
                <FriendsView
                  me={profile}
                  friends={friends}
                  friendProfiles={friendProfiles}
                  incomingRequests={incomingReqs}
                  outgoingRequests={outgoingReqs}
                  blockedUsers={privateAccount?.blockedUsers || []}
                  presenceMap={presenceMap}
                  activeRoomId={undefined}
                  onMessageFriend={(uid) => {
                    setSelectedChatFriendUid(uid);
                    setActiveTab('messages');
                  }}
                  onInviteToRoom={handleInviteFriend}
                  onJoinFriendRoom={handleJoinRoom}
                  onReportUser={(uid, username) => setReportTarget({ uid, username })}
                  onToggleBlock={handleToggleBlock}
                />
              )}
              {activeTab === 'messages' && (
                <MessagesView
                  me={profile}
                  friendProfiles={friendProfiles}
                  selectedFriendUid={selectedChatFriendUid}
                  blockedUsers={privateAccount?.blockedUsers || []}
                  onSelectFriend={setSelectedChatFriendUid}
                  onToggleBlock={handleToggleBlock}
                  onReportUser={(uid, username) => setReportTarget({ uid, username })}
                />
              )}
              {activeTab === 'profile' && (
                <ProfileView
                  profile={profile}
                  privateAccount={privateAccount}
                  friendsCount={friends.length}
                  recentMatches={recentMatches}
                  onOpenAndroidGuide={() => setShowAndroidGuide(true)}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed 5-Tab Bottom Bar (< 15% viewport height) */}
      {!activeRoom && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 bg-[#101322]/95 backdrop-blur-md border-t border-white/10 grid grid-cols-5 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  soundFx.playClick();
                  setActiveTab(item.id);
                }}
                className={`h-full flex flex-col items-center justify-center gap-1 text-[11px] font-semibold ${
                  active ? 'text-violet-400' : 'text-slate-400'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Live Toast Banner (Room Invites & Alerts) */}
      {liveToast && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 max-w-sm w-[calc(100%-2rem)] p-4 rounded-2xl bg-[#131728] border border-violet-500/50 shadow-2xl flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">{liveToast.title}</div>
            <div className="text-xs text-slate-300 truncate">{liveToast.body}</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {liveToast.roomId && (
              <button
                type="button"
                onClick={() => handleJoinRoom(liveToast.roomId!)}
                className="min-h-[36px] px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold"
              >
                Join
              </button>
            )}
            <button
              type="button"
              onClick={() => setLiveToast(null)}
              className="text-xs text-slate-400 hover:text-white px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Global Modals */}
      {showCreateRoom && (
        <CreateRoomModal
          initialGame={showCreateRoom}
          onClose={() => setShowCreateRoom(null)}
          onCreate={handleCreateRoom}
        />
      )}
      {showJoinRoom && (
        <JoinRoomModal onClose={() => setShowJoinRoom(false)} onJoin={handleJoinRoom} />
      )}
      {showNotifications && (
        <NotificationsModal
          notifications={notifications}
          onClose={() => setShowNotifications(false)}
          onMarkRead={markNotificationRead}
          onMarkAllRead={() => markAllNotificationsRead(notifications)}
          onJoinRoom={(id) => {
            setShowNotifications(false);
            handleJoinRoom(id);
          }}
        />
      )}
      {showDailyRewards && (
        <DailyRewardsModal
          profile={profile}
          privateAccount={privateAccount}
          onClose={() => setShowDailyRewards(false)}
          onClaimDaily={handleClaimDaily}
          onClaimMission={handleClaimMission}
        />
      )}
      {showLeaderboard && (
        <LeaderboardModal myUid={profile.uid} onClose={() => setShowLeaderboard(false)} />
      )}
      {showAndroidGuide && (
        <AndroidPackagingModal onClose={() => setShowAndroidGuide(false)} />
      )}
      {reportTarget && (
        <ReportUserModal
          reporterUid={profile.uid}
          target={reportTarget}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
