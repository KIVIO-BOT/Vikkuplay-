import React, { useEffect, useState } from 'react';
import { Zap } from 'lucide-react';
import { MiniGameState, RoomPlayer } from '../../types/vikku';

interface MiniGameBoardProps {
  game: MiniGameState;
  players: RoomPlayer[];
  myUid: string;
  onReflexTap: (label: string) => void;
  onGridPlace: (cell: number) => void;
}

const PLAYER_MARKS = ['X', 'O', '▲', '◆', '★', '■'];
const PLAYER_COLORS = ['#8B5CF6', '#EC4899', '#3B82F6', '#10B981', '#F59E0B', '#06B6D4'];

export const MiniGameBoard: React.FC<MiniGameBoardProps> = ({
  game,
  players,
  myUid,
  onReflexTap,
  onGridPlace,
}) => {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((game.timerEndAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [game.timerEndAt]);

  if (game.subMode === 'reflex') {
    const winner = players.find((p) => p.uid === game.reflexWinnerUid);
    return (
      <div className="space-y-5">
        <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex items-center justify-between">
          <div>
            <p className="text-xs text-slate-400">Color Reflex Rush · Round {game.round} / {game.maxRounds}</p>
            <p className="text-sm font-bold text-white flex items-center gap-1.5 mt-0.5">
              <Zap className="w-4 h-4 text-amber-400" />
              Tap the button matching the INK COLOR (ignore what the word spells!)
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-cyan-600/20 border border-cyan-500/40 font-mono-nums text-lg font-bold text-cyan-200">
            {secondsLeft}s
          </div>
        </div>

        <div className="p-10 rounded-2xl bg-[#0B0D17] border border-white/10 text-center space-y-3">
          <div
            className="text-4xl sm:text-5xl font-black font-display tracking-wider"
            style={{ color: game.reflexInkColor || '#FFFFFF' }}
          >
            {game.reflexWord || 'READY'}
          </div>
          {winner && (
            <p className="text-sm font-semibold text-emerald-400">
              {winner.username} snapped it first! (+150 pts)
            </p>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {(game.reflexOptions || []).map((opt) => (
            <button
              key={opt.label}
              type="button"
              disabled={game.phase !== 'PLAYING' || Boolean(game.reflexWinnerUid)}
              onClick={() => onReflexTap(opt.label)}
              className="min-h-[60px] rounded-2xl border border-white/15 font-display text-base font-extrabold text-white transition-transform active:scale-95 disabled:opacity-50"
              style={{ backgroundColor: `${opt.color}28`, borderColor: opt.color }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // 4x4 Tactical Grid Duel
  const isMyTurn = game.gridTurnUid === myUid && game.phase === 'PLAYING';
  const activePlayer = players.find((p) => p.uid === game.gridTurnUid);

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">4x4 Tactical Grid Duel · Connect 3 in a row to win</p>
          <p className="text-base font-bold text-white mt-0.5">
            {game.phase === 'PLAYING'
              ? isMyTurn
                ? 'Your turn! Claim an empty tile.'
                : `Waiting for ${activePlayer?.username || 'opponent'}...`
              : 'Match complete!'}
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-violet-600/20 border border-violet-500/40 font-mono-nums text-lg font-bold text-violet-200">
          {secondsLeft}s
        </div>
      </div>

      <div className="max-w-sm mx-auto grid grid-cols-4 gap-2.5 p-4 rounded-2xl bg-[#0B0D17] border border-white/10">
        {(game.gridBoard || Array(16).fill(null)).map((ownerUid, idx) => {
          const pIdx = ownerUid ? players.findIndex((p) => p.uid === ownerUid) : -1;
          const mark = pIdx >= 0 ? PLAYER_MARKS[pIdx % PLAYER_MARKS.length] : '';
          const markColor = pIdx >= 0 ? PLAYER_COLORS[pIdx % PLAYER_COLORS.length] : '#FFFFFF';
          const isWinCell = game.gridWinningLine?.includes(idx);

          return (
            <button
              key={idx}
              type="button"
              disabled={!isMyTurn || ownerUid !== null}
              onClick={() => onGridPlace(idx)}
              className={`aspect-square min-h-[60px] rounded-xl border text-2xl font-black font-display flex items-center justify-center transition-transform active:scale-95 ${
                isWinCell
                  ? 'bg-emerald-500/25 border-emerald-400'
                  : ownerUid
                    ? 'bg-[#131728] border-white/15'
                    : isMyTurn
                      ? 'bg-[#131728] hover:bg-violet-600/20 border-white/10 hover:border-violet-500/50'
                      : 'bg-[#131728] border-white/5 opacity-75'
              }`}
              style={{ color: markColor }}
            >
              {mark}
            </button>
          );
        })}
      </div>
    </div>
  );
};
