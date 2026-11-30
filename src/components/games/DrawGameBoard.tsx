import React, { useEffect, useRef, useState } from 'react';
import { Eraser, Pen, RotateCcw, Send, Trash2 } from 'lucide-react';
import { DrawGameState, DrawStroke, RoomPlayer } from '../../types/vikku';

interface DrawGameBoardProps {
  game: DrawGameState;
  players: RoomPlayer[];
  myUid: string;
  onPickWord: (word: string) => void;
  onStroke: (stroke: DrawStroke) => void;
  onUndo: () => void;
  onClear: () => void;
  onGuess: (text: string) => void;
}

const PALETTE = [
  '#FFFFFF', '#0F172A', '#EF4444', '#F97316',
  '#F59E0B', '#10B981', '#06B6D4', '#3B82F6',
  '#8B5CF6', '#EC4899', '#A855F7', '#94A3B8',
];

export const DrawGameBoard: React.FC<DrawGameBoardProps> = ({
  game,
  players,
  myUid,
  onPickWord,
  onStroke,
  onUndo,
  onClear,
  onGuess,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const currentPointsRef = useRef<{ x: number; y: number }[]>([]);

  const [color, setColor] = useState('#FFFFFF');
  const [brushSize, setBrushSize] = useState(5);
  const [tool, setTool] = useState<'pen' | 'eraser'>('pen');
  const [guessText, setGuessText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(0);

  const isDrawer = game.drawerUid === myUid;
  const hasGuessed = game.guessedUids.includes(myUid);
  const drawer = players.find((p) => p.uid === game.drawerUid);

  useEffect(() => {
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((game.timerEndAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [game.timerEndAt]);

  // Render all synchronized strokes onto canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#0F1322';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const renderStroke = (s: { points: { x: number; y: number }[]; color: string; size: number; tool: 'pen' | 'eraser' }) => {
      if (s.points.length === 0) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = s.size;
      ctx.strokeStyle = s.tool === 'eraser' ? '#0F1322' : s.color;
      ctx.beginPath();
      const first = s.points[0];
      ctx.moveTo(first.x * canvas.width, first.y * canvas.height);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x * canvas.width, s.points[i].y * canvas.height);
      }
      if (s.points.length === 1) {
        ctx.lineTo(first.x * canvas.width + 0.1, first.y * canvas.height + 0.1);
      }
      ctx.stroke();
      ctx.restore();
    };

    game.strokes.forEach(renderStroke);
  }, [game.strokes]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawer || game.phase !== 'DRAWING') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = getNormPoint(e);
    currentPointsRef.current = [pt];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !isDrawer || game.phase !== 'DRAWING') return;
    const pt = getNormPoint(e);
    const pts = currentPointsRef.current;
    pts.push(pt);

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx && pts.length >= 2) {
      const prev = pts[pts.length - 2];
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.lineWidth = brushSize;
      ctx.strokeStyle = tool === 'eraser' ? '#0F1322' : color;
      ctx.beginPath();
      ctx.moveTo(prev.x * canvas.width, prev.y * canvas.height);
      ctx.lineTo(pt.x * canvas.width, pt.y * canvas.height);
      ctx.stroke();
      ctx.restore();
    }
  };

  const handlePointerUp = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    if (currentPointsRef.current.length > 0) {
      onStroke({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        points: currentPointsRef.current,
        color,
        size: brushSize,
        tool,
      });
    }
    currentPointsRef.current = [];
  };

  const handleGuessSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guessText.trim() || isDrawer || hasGuessed || game.phase !== 'DRAWING') return;
    onGuess(guessText.trim());
    setGuessText('');
  };

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="p-4 rounded-2xl bg-[#0B0D17] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-slate-400">
            Round {game.round} / {game.maxRounds} · Artist: {drawer?.username || 'Player'}
          </p>
          <p className="text-lg font-extrabold font-mono-nums tracking-widest text-white mt-0.5">
            {isDrawer && game.secretWord
              ? game.secretWord.toUpperCase()
              : game.phase === 'ROUND_END' && game.secretWord
                ? `WORD: ${game.secretWord.toUpperCase()}`
                : game.maskedWord || 'Choosing word...'}
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-violet-600/20 border border-violet-500/40 font-mono-nums text-lg font-bold text-violet-200">
          {secondsLeft}s
        </div>
      </div>

      {/* Word Choice Overlay for Drawer */}
      {game.phase === 'WORD_CHOICE' && (
        <div className="p-6 rounded-2xl bg-[#0B0D17] border border-violet-500/40 text-center space-y-4">
          {isDrawer && game.wordChoices ? (
            <>
              <h3 className="text-base font-bold text-white">Choose a word to draw</h3>
              <div className="flex flex-wrap justify-center gap-3">
                {game.wordChoices.map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => onPickWord(w)}
                    className="min-h-[46px] px-5 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold capitalize"
                  >
                    {w}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <p className="text-sm text-slate-300">{drawer?.username || 'Artist'} is selecting a word...</p>
          )}
        </div>
      )}

      {/* Synchronized Drawing Canvas */}
      <div className="relative rounded-2xl overflow-hidden border border-white/10 bg-[#0F1322]">
        <canvas
          ref={canvasRef}
          width={900}
          height={520}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className={`w-full aspect-[16/9] touch-none block ${isDrawer && game.phase === 'DRAWING' ? 'cursor-crosshair' : 'cursor-default'}`}
        />
      </div>

      {/* Drawing Tools (Drawer Only) or Guess Input (Guessers) */}
      {isDrawer && game.phase === 'DRAWING' ? (
        <div className="p-3.5 rounded-2xl bg-[#0B0D17] border border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setColor(c);
                  setTool('pen');
                }}
                className={`w-7 h-7 rounded-full border-2 ${
                  tool === 'pen' && color === c ? 'border-white scale-110' : 'border-white/20'
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[3, 6, 12, 20].map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => setBrushSize(sz)}
                className={`min-h-[36px] px-2.5 rounded-lg text-xs font-mono-nums font-semibold ${
                  brushSize === sz ? 'bg-violet-600 text-white' : 'bg-white/5 text-slate-300'
                }`}
              >
                {sz}px
              </button>
            ))}
            <button
              type="button"
              onClick={() => setTool('pen')}
              className={`min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center ${
                tool === 'pen' ? 'bg-violet-600 text-white' : 'bg-white/5 text-slate-300'
              }`}
              aria-label="Pen tool"
            >
              <Pen className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setTool('eraser')}
              className={`min-h-[36px] min-w-[36px] rounded-lg inline-flex items-center justify-center ${
                tool === 'eraser' ? 'bg-pink-600 text-white' : 'bg-white/5 text-slate-300'
              }`}
              aria-label="Eraser tool"
            >
              <Eraser className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onUndo}
              className="min-h-[36px] px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 text-xs inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Undo
            </button>
            <button
              type="button"
              onClick={onClear}
              className="min-h-[36px] px-2.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs inline-flex items-center gap-1"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleGuessSubmit} className="flex gap-2">
          <input
            type="text"
            disabled={isDrawer || hasGuessed || game.phase !== 'DRAWING'}
            value={guessText}
            onChange={(e) => setGuessText(e.target.value)}
            placeholder={
              hasGuessed
                ? 'You guessed the word! Watch others finish.'
                : isDrawer
                  ? 'You are drawing this round'
                  : 'Type your guess here...'
            }
            className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={isDrawer || hasGuessed || game.phase !== 'DRAWING' || !guessText.trim()}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5"
          >
            <Send className="w-4 h-4" />
            Guess
          </button>
        </form>
      )}
    </div>
  );
};
