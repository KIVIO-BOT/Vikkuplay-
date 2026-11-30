import React, { useState } from 'react';
import {
  Check,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  UserMinus,
  UserPlus,
  X,
  Gamepad2,
} from 'lucide-react';
import {
  acceptFriendRequest,
  rejectFriendRequest,
  removeFriend,
  searchPlayers,
  sendFriendRequest,
} from '../services/firestoreService';
import { FriendEdge, FriendRequest, UserProfile } from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';

interface FriendsViewProps {
  me: UserProfile;
  friends: FriendEdge[];
  friendProfiles: UserProfile[];
  incomingRequests: FriendRequest[];
  outgoingRequests: FriendRequest[];
  blockedUsers: string[];
  presenceMap: Record<string, { online: boolean; roomId?: string; gameType?: string }>;
  activeRoomId?: string;
  onMessageFriend: (friendUid: string) => void;
  onInviteToRoom: (friendUid: string) => void;
  onJoinFriendRoom: (roomId: string) => void;
  onReportUser: (targetUid: string, targetUsername: string) => void;
  onToggleBlock: (targetUid: string) => void;
}

function formatLastSeen(lastSeen: unknown, privacy: UserProfile['privacy']): string {
  if (privacy?.showLastSeen === 'nobody') return 'Last seen hidden';
  if (!lastSeen) return 'Offline';
  const ms =
    typeof (lastSeen as { toMillis?: () => number })?.toMillis === 'function'
      ? (lastSeen as { toMillis: () => number }).toMillis()
      : typeof lastSeen === 'number'
        ? lastSeen
        : 0;
  if (!ms) return 'Offline';
  const diffMin = Math.max(1, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 60) return `Last seen ${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `Last seen ${diffHr}h ago`;
  return `Last seen ${Math.floor(diffHr / 24)}d ago`;
}

export const FriendsView: React.FC<FriendsViewProps> = ({
  me,
  friends,
  friendProfiles,
  incomingRequests,
  outgoingRequests,
  blockedUsers,
  presenceMap,
  activeRoomId,
  onMessageFriend,
  onInviteToRoom,
  onJoinFriendRoom,
  onReportUser,
  onToggleBlock,
}) => {
  const [queryText, setQueryText] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<UserProfile[]>([]);
  const [feedback, setFeedback] = useState('');
  const [busyUid, setBusyUid] = useState('');

  const friendUidSet = new Set(friends.map((f) => f.friendUid));
  const outgoingUidSet = new Set(outgoingRequests.map((r) => r.toUid));

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryText.trim()) return;
    setSearching(true);
    setFeedback('');
    try {
      const found = await searchPlayers(queryText, me.uid);
      setResults(found.filter((u) => !blockedUsers.includes(u.uid)));
      if (found.length === 0) {
        setFeedback('No players matched that username or VP-ID.');
      }
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async (target: UserProfile) => {
    setBusyUid(target.uid);
    setFeedback('');
    try {
      await sendFriendRequest(me, target);
      setFeedback(`Friend request sent to ${target.username}.`);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not send friend request.');
    } finally {
      setBusyUid('');
    }
  };

  const handleAccept = async (req: FriendRequest) => {
    setBusyUid(req.fromUid);
    try {
      await acceptFriendRequest(req, me);
    } finally {
      setBusyUid('');
    }
  };

  const handleReject = async (reqId: string) => {
    await rejectFriendRequest(reqId);
  };

  const handleRemove = async (friendUid: string) => {
    setBusyUid(friendUid);
    try {
      await removeFriend(me.uid, friendUid);
    } finally {
      setBusyUid('');
    }
  };

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold font-display text-white">Friends &amp; Social</h1>
          <p className="text-sm text-slate-400">
            Your ID: <span className="font-mono-nums text-violet-300 font-semibold">{me.vikkuId}</span> · Share it so friends can add you.
          </p>
        </div>
      </div>

      {/* Search Bar */}
      <section className="p-5 rounded-2xl bg-[#131728] border border-white/10 space-y-4">
        <h2 className="text-base font-bold font-display text-white">Add Friends by Username or User ID</h2>
        <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Search username or VP-123456..."
              className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            {searching ? 'Searching...' : 'Search Players'}
          </button>
        </form>

        {feedback && <p className="text-xs text-violet-300">{feedback}</p>}

        {results.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
            {results.map((u) => {
              const isFriend = friendUidSet.has(u.uid);
              const isPending = outgoingUidSet.has(u.uid);
              return (
                <div
                  key={u.uid}
                  className="p-3.5 rounded-xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarSvg config={u.avatarConfig} size={44} />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-white truncate">{u.username}</div>
                      <div className="text-xs text-slate-400 font-mono-nums">
                        {u.vikkuId} · Lvl {u.level}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isFriend || isPending || busyUid === u.uid}
                    onClick={() => handleSendRequest(u)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-400 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    {isFriend ? 'Friends' : isPending ? 'Pending' : 'Add'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Incoming Friend Requests */}
      {incomingRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-bold font-display text-white">
            Incoming Requests ({incomingRequests.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {incomingRequests.map((req) => (
              <div
                key={req.id}
                className="p-4 rounded-2xl bg-[#131728] border border-violet-500/30 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{req.fromUsername}</div>
                  <div className="text-xs text-slate-400 font-mono-nums">{req.fromVikkuId}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={busyUid === req.fromUid}
                    onClick={() => handleAccept(req)}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Accept
                  </button>
                  <button
                    type="button"
                    onClick={() => handleReject(req.id)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 inline-flex items-center justify-center"
                    aria-label="Reject request"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Friends List */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold font-display text-white">
          Your Friends ({friendProfiles.length})
        </h2>

        {friendProfiles.length === 0 ? (
          <div className="p-8 rounded-2xl bg-[#131728] border border-white/10 text-center space-y-2">
            <p className="text-sm font-semibold text-white">No friends added yet</p>
            <p className="text-xs text-slate-400">
              Use the search bar above to find friends by username or VP-ID.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
            {friendProfiles.map((f) => {
              const live = presenceMap[f.uid];
              const isOnline = Boolean(live?.online || f.online);
              const playingRoom = live?.roomId || f.currentRoomId;
              const playingGame = live?.gameType || f.currentGame;
              const isBlocked = blockedUsers.includes(f.uid);

              return (
                <div
                  key={f.uid}
                  className="p-4 rounded-2xl bg-[#131728] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AvatarSvg config={f.avatarConfig} size={48} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{f.username}</span>
                        <span className="text-xs text-slate-500 font-mono-nums">{f.vikkuId}</span>
                      </div>
                      <div className="text-xs mt-0.5">
                        {playingRoom ? (
                          <span className="text-violet-300 inline-flex items-center gap-1">
                            <Gamepad2 className="w-3.5 h-3.5" />
                            Playing {playingGame || 'Party'} · Room {playingRoom}
                          </span>
                        ) : isOnline ? (
                          <span className="text-emerald-400 font-medium">Online</span>
                        ) : (
                          <span className="text-slate-400">{formatLastSeen(f.lastSeen, f.privacy)}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {playingRoom && (
                      <button
                        type="button"
                        onClick={() => onJoinFriendRoom(playingRoom)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
                      >
                        Join Game
                      </button>
                    )}
                    {activeRoomId && f.privacy?.allowInvites !== 'nobody' && (
                      <button
                        type="button"
                        onClick={() => onInviteToRoom(f.uid)}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Invite
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onMessageFriend(f.uid)}
                      aria-label={`Message ${f.username}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 inline-flex items-center justify-center"
                    >
                      <MessageSquare className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleBlock(f.uid)}
                      aria-label={isBlocked ? `Unblock ${f.username}` : `Block ${f.username}`}
                      className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300"
                    >
                      {isBlocked ? 'Unblock' : 'Block'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onReportUser(f.uid, f.username)}
                      aria-label={`Report ${f.username}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 inline-flex items-center justify-center"
                    >
                      <ShieldAlert className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={busyUid === f.uid}
                      onClick={() => handleRemove(f.uid)}
                      aria-label={`Remove ${f.username}`}
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 inline-flex items-center justify-center"
                    >
                      <UserMinus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
