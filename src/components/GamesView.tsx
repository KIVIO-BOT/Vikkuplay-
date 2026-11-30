import React, { useState } from 'react';
import { BookOpen, DoorOpen, Play, Plus, X } from 'lucide-react';
import { GAMES_CATALOG } from '../data/catalog';
import { GameCatalogEntry, GameType, PublicRoomSummary } from '../types/vikku';

interface GamesViewProps {
  publicRooms: PublicRoomSummary[];
  onQuickPlay: (gameType: GameType) => void;
  onOpenCreateRoom: (gameType?: GameType) => void;
  onOpenJoinRoom: () => void;
  onJoinPublicRoom: (roomId: string) => void;
}

export const GamesView: React.FC<GamesViewProps> = ({
  publicRooms,
  onQuickPlay,
  onOpenCreateRoom,
  onOpenJoinRoom,
  onJoinPublicRoom,
}) => {
  const [selectedGuide, setSelectedGuide] = useState<GameCatalogEntry | null>(null);
  const [filterGame, setFilterGame] = useState<'all' | GameType>('all');

  const filteredRooms =
    filterGame === 'all' ? publicRooms : publicRooms.filter((r) => r.gameType === filterGame);

  return (
    <div className="space-y-8 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold font-display text-white">Party Games Arcade</h1>
          <p className="text-sm text-slate-400">
            Jump into a public match or create a private room with voice chat for friends.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenCreateRoom()}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Create Room
          </button>
          <button
            type="button"
            onClick={onOpenJoinRoom}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#131728] hover:bg-[#1A1F36] border border-white/10 text-slate-200 text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap"
          >
            <DoorOpen className="w-4 h-4" />
            Join Room ID
          </button>
        </div>
      </div>

      {/* 5 Party Games Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {GAMES_CATALOG.map((game) => (
          <div
            key={game.id}
            className="rounded-2xl bg-[#131728] border border-white/10 overflow-hidden flex flex-col"
          >
            <div className="relative aspect-[4/3] bg-[#0B0D17] overflow-hidden">
              <img
                src={game.thumbnail}
                alt={game.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#131728] via-transparent to-transparent" />
            </div>

            <div className="p-5 flex-1 flex flex-col justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold font-display text-white">{game.title}</h2>
                  <span className="text-xs text-slate-400 shrink-0">{game.playersLabel}</span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{game.subtitle}</p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onQuickPlay(game.id)}
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 hover:from-violet-500 hover:to-blue-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Quick Play
                </button>
                <button
                  type="button"
                  onClick={() => onOpenCreateRoom(game.id)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-xs font-semibold whitespace-nowrap"
                >
                  Host
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGuide(game)}
                  aria-label={`Instructions for ${game.title}`}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 inline-flex items-center justify-center"
                >
                  <BookOpen className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Live Public Rooms Directory */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-bold font-display text-white">Live Public Rooms</h2>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(['all', 'spy', 'draw', 'quiz', 'word', 'mini'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterGame(tab)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  filterGame === tab
                    ? 'bg-violet-600 text-white'
                    : 'bg-[#131728] text-slate-400 hover:text-white border border-white/10'
                }`}
              >
                {tab === 'all' ? 'All Games' : GAMES_CATALOG.find((g) => g.id === tab)?.title}
              </button>
            ))}
          </div>
        </div>

        {filteredRooms.length === 0 ? (
          <div className="p-6 rounded-2xl bg-[#131728] border border-white/10 text-center text-sm text-slate-400">
            No public lobbies active for this filter. Click &ldquo;Host&rdquo; on any game above to start one.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredRooms.map((room) => {
              const g = GAMES_CATALOG.find((x) => x.id === room.gameType);
              return (
                <div
                  key={room.roomId}
                  className="p-4 rounded-2xl bg-[#131728] border border-white/10 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{room.name}</div>
                    <div className="text-xs text-slate-400 truncate">
                      {g?.title} · Host: {room.hostUsername} ·{' '}
                      <span className="font-mono-nums">{room.roomId}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-xs font-mono-nums text-slate-300">
                      {room.playerCount}/{room.maxPlayers}
                    </span>
                    <button
                      type="button"
                      disabled={room.status === 'PLAYING' || room.playerCount >= room.maxPlayers}
                      onClick={() => onJoinPublicRoom(room.roomId)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:bg-white/10 disabled:text-slate-500 text-white text-xs font-semibold"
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

      {/* Instructions Modal */}
      {selectedGuide && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display text-white">
                How to Play: {selectedGuide.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelectedGuide(null)}
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-3 text-sm text-slate-300 list-decimal pl-5">
              {selectedGuide.instructions.map((step, i) => (
                <li key={i} className="leading-relaxed">
                  {step}
                </li>
              ))}
            </ol>
            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const id = selectedGuide.id;
                  setSelectedGuide(null);
                  onQuickPlay(id);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
              >
                Quick Play Now
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
