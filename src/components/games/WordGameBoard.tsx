import React, { useEffect, useState } from 'react';
import { RotateCcw, Send } from 'lucide-react';
import { WordGameState } from '../../types/vikku';

interface WordGameBoardProps {
  game: WordGameState;
  myUid: string;
  onSubmitWord: (word: string) => void;
}

export const WordGameBoard: React.FC<WordGameBoardProps> = ({ game, myUid, onSubmitWord }) => {
  const [inputWord, setInputWord] = useState('');
  const [usedTileIndices, setUsedTileIndices] = useState<number[]>([]);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    setInputWord('');
    setUsedTileIndices([]);
  }, [game.round, game.phase]);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((game.timerEndAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [game.timerEndAt]);

  const solved = game.solvedUids.includes(myUid);

  const handleTileClick = (letter: string, idx: number) => {
    if (usedTileIndices.includes(idx) || game.phase !== 'ACTIVE' || solved) return;
    setUsedTileIndices((prev) => [...prev, idx]);
    setInputWord((w) => `${w}${letter}`);
  };

  const handleResetTiles = () => {
    setUsedTileIndices([]);
    setInputWord('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputWord.trim() || game.phase !== 'ACTIVE') return;
    onSubmitWord(inputWord.trim());
    setInputWord('');
    setUsedTileIndices([]);
  };

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">
            Round {game.round} / {game.maxRounds} · {game.challengeType === 'scramble' ? 'Word Scramble' : 'Category Blitz'}
          </p>
          <h3 className="text-lg font-bold font-display text-white mt-0.5">{game.prompt}</h3>
          <p className="text-xs text-violet-300 mt-0.5">{game.hint}</p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-violet-600/20 border border-violet-500/40 font-mono-nums text-lg font-bold text-violet-200 shrink-0">
          {secondsLeft}s
        </div>
      </div>

      {/* Interactive Letter Tiles for Scramble */}
      {game.challengeType === 'scramble' && game.scrambledLetters.length > 0 && (
        <div className="p-5 rounded-2xl bg-[#0B0D17] border border-white/10 flex flex-wrap justify-center gap-2.5">
          {game.scrambledLetters.map((letter, idx) => {
            const used = usedTileIndices.includes(idx);
            return (
              <button
                key={idx}
                type="button"
                disabled={used || solved || game.phase !== 'ACTIVE'}
                onClick={() => handleTileClick(letter, idx)}
                className={`min-w-[48px] min-h-[48px] rounded-xl font-display text-lg font-extrabold border transition-transform active:scale-95 ${
                  used
                    ? 'bg-white/5 border-white/5 text-slate-600'
                    : 'bg-[#131728] hover:bg-violet-600/30 border-violet-500/40 text-white'
                }`}
              >
                {letter}
              </button>
            );
          })}
        </div>
      )}

      {game.phase === 'ROUND_END' && game.revealedWord && (
        <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-center text-sm font-semibold text-emerald-300">
          {game.challengeType === 'scramble'
            ? `Answer: ${game.revealedWord}`
            : 'Round complete! Preparing next challenge...'}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex gap-2">
        {game.challengeType === 'scramble' && (
          <button
            type="button"
            onClick={handleResetTiles}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B0D17] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center shrink-0"
            aria-label="Clear selected tiles"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}
        <input
          type="text"
          disabled={solved || game.phase !== 'ACTIVE'}
          value={inputWord}
          onChange={(e) => setInputWord(e.target.value.toUpperCase())}
          placeholder={solved ? 'Solved! Waiting for next round...' : 'Type or tap letters...'}
          className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm font-mono-nums tracking-wider text-white uppercase focus:outline-none focus:border-violet-500"
        />
        <button
          type="submit"
          disabled={solved || game.phase !== 'ACTIVE' || !inputWord.trim()}
          className="min-h-[44px] px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
        >
          <Send className="w-4 h-4" />
          Submit
        </button>
      </form>

      {/* Valid Words Feed */}
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 space-y-2">
        <p className="text-xs font-semibold text-slate-400">Words Scored This Round</p>
        {game.validWordsFound.length === 0 ? (
          <p className="text-xs text-slate-500">Be the first to submit a valid word.</p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {game.validWordsFound.map((entry, idx) => (
              <div key={idx} className="px-3 py-1.5 rounded-xl bg-[#131728] border border-white/10 text-xs">
                <span className="font-bold text-white">{entry.word}</span>{' '}
                <span className="text-slate-400">· {entry.username}</span>{' '}
                <span className="text-emerald-400 font-mono-nums">+{entry.points}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
