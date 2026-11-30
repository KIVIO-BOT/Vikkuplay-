import React, { useEffect, useState } from 'react';
import {
  Bell,
  Check,
  Coins,
  Gift,
  Smartphone,
  Trophy,
  X,
} from 'lucide-react';
import {
  DAILY_MISSIONS_DEF,
  DAILY_REWARDS_SCHEDULE,
  GAMES_CATALOG,
} from '../data/catalog';
import { fetchLeaderboard, submitUserReport } from '../services/firestoreService';
import {
  GameType,
  MiniGameSubMode,
  NotificationItem,
  UserPrivateAccount,
  UserProfile,
} from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';

// --- Create Room Modal ---
export const CreateRoomModal: React.FC<{
  initialGame?: GameType;
  onClose: () => void;
  onCreate: (opts: {
    name: string;
    gameType: GameType;
    miniSubMode: MiniGameSubMode;
    isPrivate: boolean;
    maxPlayers: number;
  }) => void;
}> = ({ initialGame = 'spy', onClose, onCreate }) => {
  const [name, setName] = useState('VikkuPlay Party Room');
  const [gameType, setGameType] = useState<GameType>(initialGame);
  const [miniSubMode, setMiniSubMode] = useState<MiniGameSubMode>('reflex');
  const [isPrivate, setIsPrivate] = useState(false);
  const [maxPlayers, setMaxPlayers] = useState(6);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-white">Create Multiplayer Room</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onCreate({ name, gameType, miniSubMode, isPrivate, maxPlayers });
          }}
          className="space-y-4"
        >
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">Room Name</label>
            <input
              type="text"
              required
              maxLength={36}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-300 block">Party Game</label>
            <select
              value={gameType}
              onChange={(e) => setGameType(e.target.value as GameType)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
            >
              {GAMES_CATALOG.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title} ({g.playersLabel})
                </option>
              ))}
            </select>
          </div>

          {gameType === 'mini' && (
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Mini Game Mode</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMiniSubMode('reflex')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                    miniSubMode === 'reflex'
                      ? 'bg-violet-600 border-violet-500 text-white'
                      : 'bg-[#0B0D17] border-white/10 text-slate-300'
                  }`}
                >
                  Color Reflex Rush
                </button>
                <button
                  type="button"
                  onClick={() => setMiniSubMode('grid')}
                  className={`min-h-[40px] rounded-xl text-xs font-semibold border ${
                    miniSubMode === 'grid'
                      ? 'bg-violet-600 border-violet-500 text-white'
                      : 'bg-[#0B0D17] border-white/10 text-slate-300'
                  }`}
                >
                  4x4 Tactical Grid
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Visibility</label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D17] rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setIsPrivate(false)}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                    !isPrivate ? 'bg-violet-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Public
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrivate(true)}
                  className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                    isPrivate ? 'bg-violet-600 text-white' : 'text-slate-400'
                  }`}
                >
                  Private
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Max Players</label>
              <select
                value={maxPlayers}
                onChange={(e) => setMaxPlayers(Number(e.target.value))}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white font-mono-nums"
              >
                {[2, 4, 6, 8, 10].map((n) => (
                  <option key={n} value={n}>
                    {n} Players
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 text-white text-sm font-semibold"
          >
            Create &amp; Enter Room
          </button>
        </form>
      </div>
    </div>
  );
};

// --- Join Room by ID Modal ---
export const JoinRoomModal: React.FC<{
  onClose: () => void;
  onJoin: (roomId: string) => void;
}> = ({ onClose, onJoin }) => {
  const [roomId, setRoomId] = useState('');
  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-white">Join Room by ID</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (roomId.trim()) onJoin(roomId.trim().toUpperCase());
          }}
          className="space-y-4"
        >
          <input
            type="text"
            required
            maxLength={12}
            value={roomId}
            onChange={(e) => setRoomId(e.target.value.toUpperCase())}
            placeholder="e.g. VK4829"
            className="w-full min-h-[46px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-center text-lg font-mono-nums tracking-widest text-white uppercase focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
          >
            Join Room
          </button>
        </form>
      </div>
    </div>
  );
};

// --- Notifications Modal ---
export const NotificationsModal: React.FC<{
  notifications: NotificationItem[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onJoinRoom: (roomId: string) => void;
}> = ({ notifications, onClose, onMarkRead, onMarkAllRead, onJoinRoom }) => (
  <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="w-full max-w-md bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-4 max-h-[82vh] flex flex-col">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-violet-400" />
          <h2 className="text-lg font-bold font-display text-white">Notifications</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onMarkAllRead}
            className="text-xs font-semibold text-violet-400 hover:text-violet-300 px-2 py-1"
          >
            Mark all read
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto space-y-2.5">
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-400 text-center py-8">You are all caught up.</p>
        ) : (
          notifications.map((n) => (
            <div
              key={n.id}
              onClick={() => !n.read && onMarkRead(n.id)}
              className={`p-3.5 rounded-xl border transition-colors ${
                n.read
                  ? 'bg-[#0B0D17]/60 border-white/5 opacity-75'
                  : 'bg-[#0B0D17] border-violet-500/35'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold text-white">{n.title}</div>
                  <p className="text-xs text-slate-300 mt-0.5">{n.body}</p>
                </div>
                {n.roomId && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onMarkRead(n.id);
                      onJoinRoom(n.roomId!);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0"
                  >
                    Join
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  </div>
);

// --- Daily Rewards & Missions Modal ---
export const DailyRewardsModal: React.FC<{
  profile: UserProfile;
  privateAccount: UserPrivateAccount | null;
  onClose: () => void;
  onClaimDaily: () => Promise<string | null>;
  onClaimMission: (missionId: string) => Promise<string | null>;
}> = ({ profile, privateAccount, onClose, onClaimDaily, onClaimMission }) => {
  const [statusMsg, setStatusMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const today = new Date().toISOString().slice(0, 10);
  const dailyClaimed = privateAccount?.lastDailyClaimDay === today;
  const activeDayIndex = profile.streakDays % 7;

  const handleDaily = async () => {
    setBusy(true);
    const err = await onClaimDaily();
    setStatusMsg(err || 'Daily login reward claimed and verified!');
    setBusy(false);
  };

  const handleMission = async (id: string) => {
    setBusy(true);
    const err = await onClaimMission(id);
    setStatusMsg(err || 'Mission reward verified and added!');
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-5 max-h-[86vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Gift className="w-5 h-5 text-pink-400" />
            <h2 className="text-lg font-bold font-display text-white">Daily Rewards &amp; Missions</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 7-Day Streak Grid */}
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
          {DAILY_REWARDS_SCHEDULE.map((r, idx) => {
            const isPast = idx < activeDayIndex;
            const isToday = idx === activeDayIndex;
            return (
              <div
                key={r.day}
                className={`p-2.5 rounded-xl border text-center space-y-1 ${
                  isToday && !dailyClaimed
                    ? 'bg-pink-500/15 border-pink-500/60'
                    : isPast || (isToday && dailyClaimed)
                      ? 'bg-emerald-500/10 border-emerald-500/30'
                      : 'bg-[#0B0D17] border-white/10'
                }`}
              >
                <div className="text-[11px] font-semibold text-slate-400">Day {r.day}</div>
                <div className="text-xs font-bold font-mono-nums text-amber-300">{r.coins}c</div>
                <div className="text-[11px] font-mono-nums text-violet-300">+{r.xp}xp</div>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          disabled={dailyClaimed || busy}
          onClick={handleDaily}
          className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 disabled:opacity-50 text-white text-sm font-semibold"
        >
          {dailyClaimed ? 'Today’s Login Reward Claimed' : 'Claim Daily Login Reward'}
        </button>

        {/* Daily Missions */}
        <div className="space-y-2.5 pt-2">
          <h3 className="text-sm font-bold text-white">Daily Missions</h3>
          {DAILY_MISSIONS_DEF.map((m) => {
            const state = privateAccount?.dailyMissions?.[m.id];
            const prog = state?.day === today ? state.progress : 0;
            const claimed = state?.day === today ? state.claimed : false;
            const ready = prog >= m.target && !claimed;

            return (
              <div
                key={m.id}
                className="p-3.5 rounded-xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-3"
              >
                <div>
                  <div className="text-sm font-semibold text-white">{m.title}</div>
                  <div className="text-xs text-slate-400 font-mono-nums">
                    Progress: {Math.min(prog, m.target)}/{m.target} · +{m.coins} Coins · +{m.xp} XP
                  </div>
                </div>
                {claimed ? (
                  <span className="text-xs font-semibold text-emerald-400 inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Claimed
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!ready || busy}
                    onClick={() => handleMission(m.id)}
                    className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-500 text-white text-xs font-semibold shrink-0"
                  >
                    Claim
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {statusMsg && <p className="text-xs text-violet-300 text-center">{statusMsg}</p>}
      </div>
    </div>
  );
};

// --- Leaderboard Modal ---
export const LeaderboardModal: React.FC<{
  myUid: string;
  onClose: () => void;
}> = ({ myUid, onClose }) => {
  const [mode, setMode] = useState<'weekly' | 'alltime'>('weekly');
  const [players, setPlayers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchLeaderboard(mode)
      .then(setPlayers)
      .finally(() => setLoading(false));
  }, [mode]);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-4 max-h-[84vh] flex flex-col">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-400" />
            <h2 className="text-lg font-bold font-display text-white">VikkuPlay Rankings</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 p-1 bg-[#0B0D17] rounded-xl border border-white/10">
          <button
            type="button"
            onClick={() => setMode('weekly')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold ${
              mode === 'weekly' ? 'bg-violet-600 text-white' : 'text-slate-400'
            }`}
          >
            Weekly Rankings
          </button>
          <button
            type="button"
            onClick={() => setMode('alltime')}
            className={`min-h-[38px] rounded-lg text-xs font-semibold ${
              mode === 'alltime' ? 'bg-violet-600 text-white' : 'text-slate-400'
            }`}
          >
            All-Time XP
          </button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2">
          {loading ? (
            <p className="text-sm text-slate-400 text-center py-8">Loading standings...</p>
          ) : (
            players.map((p, idx) => (
              <div
                key={p.uid}
                className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                  p.uid === myUid ? 'bg-violet-600/15 border-violet-500/40' : 'bg-[#0B0D17] border-white/5'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 text-center font-mono-nums text-sm font-bold text-slate-400">
                    #{idx + 1}
                  </span>
                  <AvatarSvg config={p.avatarConfig} size={36} />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{p.username}</div>
                    <div className="text-xs text-slate-400 font-mono-nums">
                      Lvl {p.level} · {p.wins} wins
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono-nums text-xs font-bold text-violet-300 shrink-0">
                  {mode === 'weekly' ? p.weeklyXp : p.xp} XP
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

// --- Report User Modal ---
export const ReportUserModal: React.FC<{
  reporterUid: string;
  target: { uid: string; username: string; roomId?: string };
  onClose: () => void;
}> = ({ reporterUid, target, onClose }) => {
  const [reason, setReason] = useState('Harassment or abusive language');
  const [details, setDetails] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitUserReport({
      reporterUid,
      targetUid: target.uid,
      targetUsername: target.username,
      reason,
      details,
      roomId: target.roomId,
    });
    setSubmitted(true);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-white">Report {target.username}</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitted ? (
          <div className="space-y-4">
            <p className="text-sm text-emerald-300">
              Your report has been logged for moderation review. You can also block this player from your Friends or Messages view.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[42px] rounded-xl bg-violet-600 text-white text-sm font-semibold"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Reason</label>
              <select
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
              >
                <option>Harassment or abusive language</option>
                <option>Cheating or game disruption</option>
                <option>Inappropriate drawing or chat</option>
                <option>Spam or impersonation</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-slate-300 block">Additional Details</label>
              <textarea
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what happened..."
                className="w-full p-3 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
            >
              Submit Report
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

// --- Android Capacitor Packaging Guide Modal ---
export const AndroidPackagingModal: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
    <div className="w-full max-w-lg bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-4 max-h-[85vh] overflow-y-auto">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Smartphone className="w-5 h-5 text-blue-400" />
          <h2 className="text-lg font-bold font-display text-white">Android App Packaging (Capacitor)</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">
        VikkuPlay is pre-configured with <code className="text-violet-300">capacitor.config.ts</code> and a PWA Web Manifest (<code className="text-violet-300">public/manifest.json</code>) so you can compile it directly into a signed Android APK or AAB for Google Play.
      </p>

      <div className="p-4 rounded-xl bg-[#0B0D17] border border-white/10 space-y-2 text-xs font-mono text-slate-200">
        <p className="text-slate-400"># 1. Install Capacitor Android tooling</p>
        <p>npm install @capacitor/core @capacitor/cli @capacitor/android</p>
        <p className="text-slate-400 pt-2"># 2. Build the production web bundle &amp; add Android</p>
        <p>npm run build &amp;&amp; npx cap add android</p>
        <p className="text-slate-400 pt-2"># 3. Sync assets &amp; open Android Studio</p>
        <p>npx cap sync android &amp;&amp; npx cap open android</p>
      </div>

      <div className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
        <p className="font-semibold text-white">Required Android Permissions (AndroidManifest.xml):</p>
        <p>• <code className="text-blue-300">android.permission.INTERNET</code> (WebSocket multiplayer &amp; Firebase)</p>
        <p>• <code className="text-blue-300">android.permission.RECORD_AUDIO</code> &amp; <code className="text-blue-300">MODIFY_AUDIO_SETTINGS</code> (WebRTC voice chat)</p>
      </div>

      <button
        type="button"
        onClick={onClose}
        className="w-full min-h-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
      >
        Close Guide
      </button>
    </div>
  </div>
);
