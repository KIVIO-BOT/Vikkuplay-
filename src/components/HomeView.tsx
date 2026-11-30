import React from 'react';
import {
  Flame,
  Gift,
  Plus,
  Play,
  DoorOpen,
  Users,
  Trophy,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { GAMES_CATALOG, HERO_BANNER_IMAGE, computeLevelAndRemainder } from '../data/catalog';
import { GameType, MatchRecord, PublicRoomSummary, UserProfile } from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';

interface HomeViewProps {
  profile: UserProfile;
  friendProfiles: UserProfile[];
  presenceMap: Record<string, { online: boolean; roomId?: string; gameType?: string }>;
  publicRooms: PublicRoomSummary[];
  recentMatches: MatchRecord[];
  dailyClaimedToday: boolean;
  onQuickPlay: (gameType: GameType) => void;
  onOpenCreateRoom: (gameType?: GameType) => void;
  onOpenJoinRoom: () => void;
  onJoinPublicRoom: (roomId: string) => void;
  onOpenDailyRewards: () => void;
  onOpenLeaderboard: () => void;
  onGoToTab: (tab: 'games' | 'friends' | 'messages' | 'profile') => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  friendProfiles,
  presenceMap,
  publicRooms,
  recentMatches,
  dailyClaimedToday,
  onQuickPlay,
  onOpenCreateRoom,
  onOpenJoinRoom,
  onJoinPublicRoom,
  onOpenDailyRewards,
  onOpenLeaderboard,
  onGoToTab,
}) => {
  const levelInfo = computeLevelAndRemainder(profile.xp);
  const xpPercent = Math.min(100, Math.round((levelInfo.currentLevelXp / levelInfo.nextLevelXp) * 100));

  const onlineFriends = friendProfiles.filter((f) => presenceMap[f.uid]?.online || f.online);
  const recommendedGames = GAMES_CATALOG.filter((g) => g.recommended);
  const trendingGames = GAMES_CATALOG.filter((g) => g.trending);

  const recentGameIds = Array.from(new Set(recentMatches.map((m) => m.gameType))).slice(0, 3);
  const recentlyPlayedGames = recentGameIds
    .map((id) => GAMES_CATALOG.find((g) => g.id === id))
    .filter((g): g is NonNullable<typeof g> => Boolean(g));

  return (
    <div className="space-y-8 pb-8">
      {/* Hero Party Lounge Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-white/10 bg-[#131728]">
        <img
          src={HERO_BANNER_IMAGE}
          alt="VikkuPlay Party Lounge"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0D17]/95 via-[#0B0D17]/80 to-transparent" />

        <div className="relative z-10 p-6 sm:p-8 lg:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-4 max-w-xl">
            <div className="flex items-center gap-3">
              <AvatarSvg config={profile.avatarConfig} size={52} />
              <div>
                <p className="text-xs text-slate-300 font-medium">
                  Welcome back · <span className="font-mono-nums text-violet-300">{profile.vikkuId}</span>
                </p>
                <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-white">
                  {profile.username}
                </h1>
              </div>
            </div>

            {/* Level & XP Bar */}
            <div className="space-y-1.5 max-w-sm">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="font-semibold text-white">Level {levelInfo.level}</span>
                <span className="font-mono-nums">
                  {levelInfo.currentLevelXp} / {levelInfo.nextLevelXp} XP
                </span>
              </div>
              <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-violet-500 via-blue-500 to-pink-500 transition-all duration-300"
                  style={{ width: `${xpPercent}%` }}
                />
              </div>
            </div>

            {/* Primary Room & Quick Play Controls */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onQuickPlay('quiz')}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 text-white text-sm font-semibold inline-flex items-center gap-2 transition-transform active:scale-[0.98] whitespace-nowrap shrink-0"
              >
                <Play className="w-4 h-4 fill-current" />
                Quick Play
              </button>
              <button
                type="button"
                onClick={() => onOpenCreateRoom()}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                Create Room
              </button>
              <button
                type="button"
                onClick={onOpenJoinRoom}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0B0D17]/80 hover:bg-[#0B0D17] border border-white/10 text-slate-200 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
              >
                <DoorOpen className="w-4 h-4" />
                Join by ID
              </button>
            </div>
          </div>

          {/* Right Action Cards: Daily Reward + Weekly Leaderboard */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3 lg:w-72 shrink-0">
            <button
              type="button"
              onClick={onOpenDailyRewards}
              className="text-left p-4 rounded-2xl bg-[#131728]/90 hover:bg-[#1A1F36] border border-white/10 transition-colors flex items-center justify-between gap-3 min-h-[68px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-pink-500/15 text-pink-400 flex items-center justify-center shrink-0">
                  <Gift className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">Daily Rewards</div>
                  <div className="text-xs text-slate-400 truncate">
                    {dailyClaimedToday ? `Streak: ${profile.streakDays}d · Claimed` : 'Ready to claim today'}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={onOpenLeaderboard}
              className="text-left p-4 rounded-2xl bg-[#131728]/90 hover:bg-[#1A1F36] border border-white/10 transition-colors flex items-center justify-between gap-3 min-h-[68px]"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-400 flex items-center justify-center shrink-0">
                  <Trophy className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-white truncate">Rankings &amp; Stats</div>
                  <div className="text-xs text-slate-400 font-mono-nums truncate">
                    {profile.wins} wins · {profile.coins} coins
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Online Friends Strip */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-white">Online Friends</h2>
          <button
            type="button"
            onClick={() => onGoToTab('friends')}
            className="text-xs font-semibold text-violet-400 hover:text-violet-300 min-h-[36px] px-2"
          >
            Manage Friends ({friendProfiles.length})
          </button>
        </div>

        {onlineFriends.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#131728] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-violet-500/10 text-violet-400 flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-white">No friends online right now</p>
                <p className="text-xs text-slate-400">
                  Search players by username or ID ({profile.vikkuId}) to invite them to your room.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onGoToTab('friends')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              Find Friends
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 overflow-x-auto pb-2">
            {onlineFriends.map((f) => {
              const live = presenceMap[f.uid];
              const roomCode = live?.roomId || f.currentRoomId;
              return (
                <div
                  key={f.uid}
                  className="min-w-[200px] p-3.5 rounded-2xl bg-[#131728] border border-white/10 flex items-center gap-3 shrink-0"
                >
                  <AvatarSvg config={f.avatarConfig} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white truncate">{f.username}</div>
                    <div className="text-xs text-emerald-400 truncate">
                      {roomCode ? `In Room ${roomCode}` : 'Online'}
                    </div>
                  </div>
                  {roomCode && (
                    <button
                      type="button"
                      onClick={() => onJoinPublicRoom(roomCode)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0"
                    >
                      Join
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Recommended Games */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold font-display text-white">Recommended Party Games</h2>
          <button
            type="button"
            onClick={() => onGoToTab('games')}
            className="text-xs font-semibold text-violet-400 hover:text-violet-300 min-h-[36px] px-2"
          >
            View All 5 Games
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          {recommendedGames.map((game) => (
            <div
              key={game.id}
              className="group rounded-2xl bg-[#131728] border border-white/10 overflow-hidden flex flex-col hover:border-violet-500/40 transition-colors"
            >
              <div className="relative aspect-[4/3] overflow-hidden bg-[#0B0D17]">
                <img
                  src={game.thumbnail}
                  alt={game.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#131728] via-transparent to-transparent" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <h3 className="text-base font-bold font-display text-white">{game.title}</h3>
                  <p className="text-xs text-slate-400 line-clamp-2">{game.subtitle}</p>
                  <p className="text-xs text-slate-500 pt-1">
                    {game.playersLabel} · {game.durationLabel}
                  </p>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => onQuickPlay(game.id)}
                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Quick Play
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenCreateRoom(game.id)}
                    className="min-h-[42px] px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-semibold transition-colors whitespace-nowrap"
                  >
                    Host
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Popular Public Rooms & Trending Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold font-display text-white">Popular Live Rooms</h2>
            <button
              type="button"
              onClick={() => onOpenCreateRoom()}
              className="text-xs font-semibold text-blue-400 hover:text-blue-300 min-h-[36px] px-2"
            >
              + New Room
            </button>
          </div>

          {publicRooms.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#131728] border border-white/10 text-center space-y-3">
              <p className="text-sm font-semibold text-white">No public lobbies open right now</p>
              <p className="text-xs text-slate-400">
                Start a new party room and invite friends or wait for players to join.
              </p>
              <button
                type="button"
                onClick={() => onOpenCreateRoom()}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
              >
                Create Public Room
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {publicRooms.map((room) => {
                const gameMeta = GAMES_CATALOG.find((g) => g.id === room.gameType);
                return (
                  <div
                    key={room.roomId}
                    className="p-4 rounded-2xl bg-[#131728] border border-white/10 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      {gameMeta && (
                        <img
                          src={gameMeta.thumbnail}
                          alt={gameMeta.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 rounded-xl object-cover shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{room.name}</div>
                        <div className="text-xs text-slate-400 truncate">
                          {gameMeta?.title || room.gameType} · Host: {room.hostUsername} ·{' '}
                          <span className="font-mono-nums">{room.roomId}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-slate-300 font-mono-nums">
                        {room.playerCount}/{room.maxPlayers}
                      </span>
                      <button
                        type="button"
                        disabled={room.status === 'PLAYING' || room.playerCount >= room.maxPlayers}
                        onClick={() => onJoinPublicRoom(room.roomId)}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-500 text-white text-xs font-semibold transition-colors"
                      >
                        {room.status === 'PLAYING' ? 'In Game' : 'Join'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Trending & Recently Played */}
        <section className="lg:col-span-5 space-y-5">
          <div className="space-y-3">
            <h2 className="text-lg font-bold font-display text-white flex items-center gap-2">
              <Flame className="w-4 h-4 text-pink-400" />
              Trending Now
            </h2>
            <div className="space-y-2.5">
              {trendingGames.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => onQuickPlay(g.id)}
                  className="w-full p-3 rounded-2xl bg-[#131728] hover:bg-[#1A1F36] border border-white/10 flex items-center justify-between gap-3 text-left transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={g.thumbnail}
                      alt={g.title}
                      referrerPolicy="no-referrer"
                      className="w-14 h-11 rounded-xl object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{g.title}</div>
                      <div className="text-xs text-slate-400 truncate">{g.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-violet-400 shrink-0">Play</span>
                </button>
              ))}
            </div>
          </div>

          {recentlyPlayedGames.length > 0 && (
            <div className="space-y-3">
              <h2 className="text-base font-bold font-display text-white flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-400" />
                Recently Played
              </h2>
              <div className="grid grid-cols-1 gap-2">
                {recentlyPlayedGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onQuickPlay(g.id)}
                    className="p-3 rounded-xl bg-[#131728] hover:bg-[#1A1F36] border border-white/10 flex items-center justify-between text-left transition-colors"
                  >
                    <span className="text-sm font-medium text-slate-200">{g.title}</span>
                    <span className="text-xs text-blue-400 font-semibold">Play Again</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
