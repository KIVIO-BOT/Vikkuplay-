import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Send, Vote } from 'lucide-react';
import { RoomPlayer, SpyGameState } from '../../types/vikku';
import { AvatarSvg } from '../AvatarSvg';

interface SpyGameBoardProps {
  game: SpyGameState;
  players: RoomPlayer[];
  myUid: string;
  onSubmitClue: (clue: string) => void;
  onSubmitVote: (targetUid: string) => void;
}

export const SpyGameBoard: React.FC<SpyGameBoardProps> = ({
  game,
  players,
  myUid,
  onSubmitClue,
  onSubmitVote,
}) => {
  const [clueDraft, setClueDraft] = useState('');
  const [hideWord, setHideWord] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((game.timerEndAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [game.timerEndAt]);

  const isEliminated = game.eliminatedUids.includes(myUid);
  const isMyTurn = game.phase === 'CLUE_ROUND' && game.activeTurnUid === myUid && !isEliminated;
  const activePlayer = players.find((p) => p.uid === game.activeTurnUid);
  const myVote = game.votes[myUid];

  const handleClue = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clueDraft.trim() || !isMyTurn) return;
    onSubmitClue(clueDraft.trim());
    setClueDraft('');
  };

  return (
    <div className="space-y-5">
      {/* Top Status & Secret Word Card */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5 p-4 rounded-2xl bg-[#0B0D17] border border-violet-500/30 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-slate-400">Your Secret Word</p>
            <p className="text-xl font-extrabold font-display text-white mt-0.5">
              {hideWord ? '••••••' : game.myWord || 'Hidden'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setHideWord((v) => !v)}
            aria-label={hideWord ? 'Show secret word' : 'Hide secret word'}
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 inline-flex items-center justify-center"
          >
            {hideWord ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
          </button>
        </div>

        <div className="md:col-span-7 p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs text-slate-400">
              Round {game.round} of {game.maxRounds}
            </p>
            <p className="text-base font-bold text-white mt-0.5">
              {game.phase === 'ROLE_REVEAL' && 'Memorize your secret word!'}
              {game.phase === 'CLUE_ROUND' &&
                (isMyTurn ? 'Your turn to give a clue!' : `${activePlayer?.username || 'Player'} is writing a clue...`)}
              {game.phase === 'VOTING' && 'Discussion & Voting — Pick the Spy!'}
              {game.phase === 'ROUND_RESULT' && 'Round Tally Complete'}
              {game.phase === 'MATCH_OVER' &&
                (game.winnerSide === 'civilians' ? 'Civilians Caught the Spy!' : 'The Spy Survived & Won!')}
            </p>
          </div>
          <div className="px-3.5 py-2 rounded-xl bg-violet-600/20 border border-violet-500/40 font-mono-nums text-lg font-bold text-violet-200 shrink-0">
            {secondsLeft}s
          </div>
        </div>
      </div>

      {/* Clue Input for Active Turn */}
      {game.phase === 'CLUE_ROUND' && isMyTurn && (
        <form onSubmit={handleClue} className="p-4 rounded-2xl bg-violet-600/15 border border-violet-500/40 flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            maxLength={60}
            required
            value={clueDraft}
            onChange={(e) => setClueDraft(e.target.value)}
            placeholder="Describe your word in 1 short phrase (don't say the word!)"
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            className="min-h-[44px] px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
          >
            <Send className="w-4 h-4" />
            Submit Clue
          </button>
        </form>
      )}

      {/* Voting Panel */}
      {game.phase === 'VOTING' && (
        <div className="p-4 rounded-2xl bg-[#0B0D17] border border-pink-500/30 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              <Vote className="w-4 h-4 text-pink-400" />
              Vote to Eliminate Suspected Spy
            </h3>
            {isEliminated && <span className="text-xs text-slate-400">Eliminated players watch silently</span>}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {players
              .filter((p) => !game.eliminatedUids.includes(p.uid))
              .map((p) => {
                const picked = myVote === p.uid;
                const voteCount = Object.values(game.votes).filter((v) => v === p.uid).length;
                return (
                  <button
                    key={p.uid}
                    type="button"
                    disabled={isEliminated || p.uid === myUid}
                    onClick={() => onSubmitVote(p.uid)}
                    className={`min-h-[54px] p-3 rounded-xl border flex items-center justify-between gap-3 text-left transition-colors ${
                      picked
                        ? 'bg-pink-600/20 border-pink-500 text-white'
                        : 'bg-[#131728] hover:bg-[#1A1F36] border-white/10 text-slate-200 disabled:opacity-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <AvatarSvg config={p.avatarConfig} size={34} />
                      <span className="text-sm font-semibold truncate">{p.username}</span>
                    </div>
                    <span className="text-xs font-mono-nums text-pink-300 shrink-0">
                      {voteCount} votes
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Clues Timeline */}
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 space-y-3">
        <h3 className="text-sm font-bold text-white">Submitted Clues</h3>
        {game.clues.length === 0 ? (
          <p className="text-xs text-slate-500">No clues submitted yet.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {game.clues.map((c, idx) => (
              <div key={idx} className="p-3 rounded-xl bg-[#131728] border border-white/5 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-violet-300">{c.username}</span>
                <span className="text-sm text-white">&ldquo;{c.text}&rdquo;</span>
                <span className="text-[11px] text-slate-500 font-mono-nums">R{c.round}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
