import React, { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { QuizGameState } from '../../types/vikku';

interface QuizGameBoardProps {
  game: QuizGameState;
  myUid: string;
  onAnswer: (index: number) => void;
}

export const QuizGameBoard: React.FC<QuizGameBoardProps> = ({ game, myUid, onAnswer }) => {
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((game.timerEndAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 200);
    return () => window.clearInterval(id);
  }, [game.timerEndAt]);

  const hasAnswered = game.answeredUids.includes(myUid);
  const myDelta = game.roundDeltas?.[myUid] || 0;

  return (
    <div className="space-y-5">
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-4">
        <div>
          <p className="text-xs text-slate-400">
            {game.category} · Question {game.questionIndex + 1} of {game.totalQuestions}
          </p>
          <p className="text-xs text-blue-300 mt-0.5 font-mono-nums">
            {game.answeredUids.length} answered
          </p>
        </div>
        <div className="px-4 py-2 rounded-xl bg-blue-600/20 border border-blue-500/40 font-mono-nums text-lg font-bold text-blue-200">
          {secondsLeft}s
        </div>
      </div>

      <div className="p-6 sm:p-8 rounded-2xl bg-[#0B0D17] border border-white/10 space-y-6">
        <h3 className="text-xl sm:text-2xl font-bold font-display text-white leading-snug">
          {game.question}
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {game.options.map((opt, idx) => {
            const isMine = game.myAnswerIndex === idx;
            const isCorrect = game.phase === 'REVEAL' && game.correctIndex === idx;
            const isWrongMine = game.phase === 'REVEAL' && isMine && game.correctIndex !== idx;

            return (
              <button
                key={idx}
                type="button"
                disabled={hasAnswered || game.phase !== 'QUESTION'}
                onClick={() => onAnswer(idx)}
                className={`min-h-[56px] p-4 rounded-2xl border text-left font-semibold text-sm flex items-center justify-between gap-3 transition-all ${
                  isCorrect
                    ? 'bg-emerald-600/25 border-emerald-400 text-white'
                    : isWrongMine
                      ? 'bg-rose-600/25 border-rose-500 text-rose-200'
                      : isMine
                        ? 'bg-violet-600/25 border-violet-500 text-white'
                        : 'bg-[#131728] hover:bg-[#1A1F36] border-white/10 text-slate-100 disabled:opacity-70'
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="w-7 h-7 rounded-lg bg-white/10 font-mono-nums text-xs flex items-center justify-center shrink-0">
                    {String.fromCharCode(65 + idx)}
                  </span>
                  <span>{opt}</span>
                </span>
                {isCorrect && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                {isWrongMine && <X className="w-4 h-4 text-rose-400 shrink-0" />}
              </button>
            );
          })}
        </div>

        {game.phase === 'REVEAL' && (
          <div className="text-center text-sm font-semibold">
            {myDelta > 0 ? (
              <span className="text-emerald-400 font-mono-nums">Correct! +{myDelta} pts</span>
            ) : (
              <span className="text-slate-400">No points this round</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
