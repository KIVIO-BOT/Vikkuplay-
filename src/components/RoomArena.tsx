import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Headphones,
  HeadphoneOff,
  Lock,
  LogOut,
  Mic,
  MicOff,
  Play,
  RotateCcw,
  Send,
  ShieldAlert,
  Smile,
  Unlock,
  UserPlus,
  UserX,
  Volume2,
  X,
} from 'lucide-react';
import { GAMES_CATALOG, QUICK_EMOJIS } from '../data/catalog';
import { socketClient } from '../services/socketClient';
import { VoiceStatus } from '../services/webrtcVoice';
import { GameType, MiniGameSubMode, RoomState, UserProfile } from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';
import { DrawGameBoard } from './games/DrawGameBoard';
import { MiniGameBoard } from './games/MiniGameBoard';
import { QuizGameBoard } from './games/QuizGameBoard';
import { SpyGameBoard } from './games/SpyGameBoard';
import { WordGameBoard } from './games/WordGameBoard';

interface RoomArenaProps {
  room: RoomState;
  myUid: string;
  friends: UserProfile[];
  roomError: string;
  voiceStatus: VoiceStatus;
  voiceError: string;
  voiceJoined: boolean;
  micMuted: boolean;
  speakerMuted: boolean;
  speakingLevels: Record<string, number>;
  peerVolumes: Record<string, number>;
  onJoinVoice: () => void;
  onLeaveVoice: () => void;
  onToggleMic: () => void;
  onToggleSpeaker: () => void;
  onChangePeerVolume: (uid: string, vol: number) => void;
  onInviteFriend: (friendUid: string) => void;
  onReportPlayer: (uid: string, username: string) => void;
  onLeaveRoom: () => void;
}

export const RoomArena: React.FC<RoomArenaProps> = ({
  room,
  myUid,
  friends,
  roomError,
  voiceStatus,
  voiceError,
  voiceJoined,
  micMuted,
  speakerMuted,
  speakingLevels,
  peerVolumes,
  onJoinVoice,
  onLeaveVoice,
  onToggleMic,
  onToggleSpeaker,
  onChangePeerVolume,
  onInviteFriend,
  onReportPlayer,
  onLeaveRoom,
}) => {
  const [chatText, setChatText] = useState('');
  const [showEmoji, setShowEmoji] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [countdownNum, setCountdownNum] = useState(3);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const me = room.players.find((p) => p.uid === myUid);
  const isHost = room.hostUid === myUid;
  const gameMeta = GAMES_CATALOG.find((g) => g.id === room.gameType);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.chat.length]);

  useEffect(() => {
    if (room.status !== 'COUNTDOWN' || !room.countdownEndAt) return;
    const tick = () => {
      const sec = Math.max(1, Math.ceil((room.countdownEndAt! - Date.now()) / 1000));
      setCountdownNum(sec);
    };
    tick();
    const id = window.setInterval(tick, 150);
    return () => window.clearInterval(id);
  }, [room.status, room.countdownEndAt]);

  const handleCopyCode = () => {
    navigator.clipboard?.writeText(room.roomId).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    socketClient.send({ type: 'room:chat', text: chatText.trim() });
    setChatText('');
    setShowEmoji(false);
  };

  const allReady = room.players.every((p) => p.isHost || p.ready);

  return (
    <div className="space-y-5 pb-8">
      {/* Top Room Control Header */}
      <header className="p-4 sm:p-5 rounded-2xl bg-[#131728] border border-white/10 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-extrabold font-display text-white">{room.name}</h1>
            <button
              type="button"
              onClick={handleCopyCode}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#0B0D17] border border-white/10 text-xs font-mono-nums text-violet-300 inline-flex items-center gap-1.5 hover:border-violet-500/50"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {room.roomId}
            </button>
          </div>
          <p className="text-xs text-slate-400">
            {gameMeta?.title} · {room.isPrivate ? 'Private Room' : 'Public Room'} ·{' '}
            <span className="font-mono-nums">
              {room.players.length}/{room.maxPlayers} players
            </span>
          </p>
        </div>

        {/* Voice Chat & Room Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {!voiceJoined ? (
            <button
              type="button"
              disabled={room.voiceLocked && !isHost}
              onClick={onJoinVoice}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Mic className="w-4 h-4" />
              Join Voice
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onToggleMic}
                disabled={me?.hostMuted}
                className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap ${
                  micMuted || me?.hostMuted
                    ? 'bg-rose-600/20 border border-rose-500/40 text-rose-300'
                    : 'bg-emerald-600/20 border border-emerald-500/40 text-emerald-300'
                }`}
              >
                {micMuted || me?.hostMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                {me?.hostMuted ? 'Host Muted' : micMuted ? 'Mic Muted' : 'Mic Live'}
              </button>
              <button
                type="button"
                onClick={onToggleSpeaker}
                aria-label={speakerMuted ? 'Unmute speaker' : 'Mute speaker'}
                className={`min-h-[42px] min-w-[42px] rounded-xl inline-flex items-center justify-center border ${
                  speakerMuted
                    ? 'bg-rose-600/20 border-rose-500/40 text-rose-300'
                    : 'bg-[#0B0D17] border-white/10 text-slate-200'
                }`}
              >
                {speakerMuted ? <HeadphoneOff className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={onLeaveVoice}
                className="min-h-[42px] px-3 py-2 rounded-xl bg-[#0B0D17] border border-white/10 text-xs text-slate-300 hover:text-white whitespace-nowrap"
              >
                Leave Voice
              </button>
            </>
          )}

          {isHost && (
            <button
              type="button"
              onClick={() => socketClient.send({ type: 'room:settings', voiceLocked: !room.voiceLocked })}
              title={room.voiceLocked ? 'Unlock room voice' : 'Lock room voice'}
              className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0D17] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center"
            >
              {room.voiceLocked ? <Lock className="w-4 h-4 text-amber-400" /> : <Unlock className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowInviteModal(true)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <UserPlus className="w-4 h-4" />
            Invite
          </button>

          <button
            type="button"
            onClick={onLeaveRoom}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Leave
          </button>
        </div>
      </header>

      {/* Voice Telemetry / Errors */}
      {(voiceStatus !== 'disconnected' || voiceError || roomError) && (
        <div className="space-y-2">
          {voiceStatus !== 'disconnected' && (
            <div className="px-4 py-2 rounded-xl bg-[#131728] border border-white/10 text-xs text-slate-300 flex items-center justify-between">
              <span>
                WebRTC Voice Status:{' '}
                <strong className={voiceStatus === 'connected' ? 'text-emerald-400' : 'text-amber-300'}>
                  {voiceStatus.toUpperCase()}
                </strong>
              </span>
              <span className="text-slate-400">
                {room.players.filter((p) => p.voiceJoined).length} in voice
              </span>
            </div>
          )}
          {voiceError && (
            <div className="px-4 py-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {voiceError}
            </div>
          )}
          {roomError && (
            <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
              {roomError}
            </div>
          )}
        </div>
      )}

      {/* Main Arena Layout: Play Area + Players/Chat Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left/Center Play Area */}
        <div className="xl:col-span-8 space-y-5">
          {/* Countdown Banner */}
          {room.status === 'COUNTDOWN' && (
            <div className="p-12 rounded-2xl bg-[#131728] border border-violet-500/40 text-center space-y-3">
              <p className="text-sm text-slate-300">Starting {gameMeta?.title}...</p>
              <div className="text-6xl font-black font-display text-white font-mono-nums">
                {countdownNum}
              </div>
            </div>
          )}

          {/* LOBBY VIEW */}
          {room.status === 'LOBBY' && (
            <div className="p-6 rounded-2xl bg-[#131728] border border-white/10 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold font-display text-white">Game Lobby</h2>
                  <p className="text-xs text-slate-400">
                    {gameMeta?.subtitle} · {gameMeta?.playersLabel}
                  </p>
                </div>

                {isHost && (
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={room.gameType}
                      onChange={(e) =>
                        socketClient.send({ type: 'room:settings', gameType: e.target.value as GameType })
                      }
                      className="min-h-[40px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-xs font-semibold text-white"
                    >
                      {GAMES_CATALOG.map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.title}
                        </option>
                      ))}
                    </select>
                    {room.gameType === 'mini' && (
                      <select
                        value={room.miniSubMode}
                        onChange={(e) =>
                          socketClient.send({
                            type: 'room:settings',
                            miniSubMode: e.target.value as MiniGameSubMode,
                          })
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-[#0B0D17] border border-white/10 text-xs font-semibold text-white"
                      >
                        <option value="reflex">Color Reflex Rush</option>
                        <option value="grid">4x4 Tactical Grid</option>
                      </select>
                    )}
                  </div>
                )}
              </div>

              {/* Instructions Box */}
              {gameMeta && (
                <div className="p-4 rounded-xl bg-[#0B0D17] border border-white/5 space-y-2">
                  <p className="text-xs font-bold text-violet-300">How to Play</p>
                  <ul className="text-xs text-slate-300 space-y-1 list-disc pl-4">
                    {gameMeta.instructions.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Ready / Start Controls */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                {!isHost ? (
                  <button
                    type="button"
                    onClick={() => socketClient.send({ type: 'room:ready' })}
                    className={`min-h-[46px] px-6 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                      me?.ready
                        ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        : 'bg-violet-600 hover:bg-violet-500 text-white'
                    }`}
                  >
                    {me?.ready ? 'Ready! (Click to Unready)' : 'Mark Ready'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => socketClient.send({ type: 'room:start' })}
                    className="min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 hover:from-violet-500 hover:to-pink-500 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    Start Match {!allReady ? '(Waiting for Ready)' : ''}
                  </button>
                )}

                <span className="text-xs text-slate-400">
                  Share Room ID <strong className="font-mono-nums text-white">{room.roomId}</strong> so friends can join.
                </span>
              </div>
            </div>
          )}

          {/* ACTIVE GAME ENGINE */}
          {room.status === 'PLAYING' && room.game && (
            <div className="p-4 sm:p-5 rounded-2xl bg-[#131728] border border-white/10">
              {room.game.type === 'spy' && (
                <SpyGameBoard
                  game={room.game.data}
                  players={room.players}
                  myUid={myUid}
                  onSubmitClue={(clue) => socketClient.send({ type: 'spy:clue', clue })}
                  onSubmitVote={(targetUid) => socketClient.send({ type: 'spy:vote', targetUid })}
                />
              )}
              {room.game.type === 'draw' && (
                <DrawGameBoard
                  game={room.game.data}
                  players={room.players}
                  myUid={myUid}
                  onPickWord={(word) => socketClient.send({ type: 'draw:pick_word', word })}
                  onStroke={(stroke) => socketClient.send({ type: 'draw:stroke', stroke })}
                  onUndo={() => socketClient.send({ type: 'draw:undo' })}
                  onClear={() => socketClient.send({ type: 'draw:clear' })}
                  onGuess={(text) => socketClient.send({ type: 'room:chat', text })}
                />
              )}
              {room.game.type === 'quiz' && (
                <QuizGameBoard
                  game={room.game.data}
                  myUid={myUid}
                  onAnswer={(index) => socketClient.send({ type: 'quiz:answer', index })}
                />
              )}
              {room.game.type === 'word' && (
                <WordGameBoard
                  game={room.game.data}
                  myUid={myUid}
                  onSubmitWord={(word) => socketClient.send({ type: 'word:submit', word })}
                />
              )}
              {room.game.type === 'mini' && (
                <MiniGameBoard
                  game={room.game.data}
                  players={room.players}
                  myUid={myUid}
                  onReflexTap={(label) => socketClient.send({ type: 'mini:reflex_tap', label })}
                  onGridPlace={(cell) => socketClient.send({ type: 'mini:grid_place', cell })}
                />
              )}
            </div>
          )}

          {/* MATCH RESULTS PODIUM */}
          {room.status === 'RESULTS' && room.results && (
            <div className="p-6 rounded-2xl bg-[#131728] border border-violet-500/40 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-xl font-extrabold font-display text-white">Match Results</h2>
                  <p className="text-xs text-slate-400">
                    Server-verified scores, XP, and VikkuCoins awarded.
                  </p>
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() => socketClient.send({ type: 'room:rematch' })}
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-pink-600 text-white text-sm font-semibold inline-flex items-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" />
                    Rematch
                  </button>
                )}
              </div>

              {room.game?.type === 'spy' && room.game.data.revealedWords && (
                <div className="p-3.5 rounded-xl bg-[#0B0D17] border border-white/10 text-xs text-slate-300 flex flex-wrap gap-4">
                  <span>
                    Civilian Word: <strong className="text-white">{room.game.data.revealedWords.civilian}</strong>
                  </span>
                  <span>
                    Spy Word: <strong className="text-pink-400">{room.game.data.revealedWords.spy}</strong>
                  </span>
                </div>
              )}

              <div className="space-y-2.5">
                {room.results.map((r) => (
                  <div
                    key={r.uid}
                    className={`p-4 rounded-xl border flex items-center justify-between gap-4 ${
                      r.rank === 1
                        ? 'bg-amber-500/10 border-amber-500/40'
                        : 'bg-[#0B0D17] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="w-7 text-center font-mono-nums text-base font-extrabold text-amber-300">
                        #{r.rank}
                      </span>
                      <div>
                        <div className="text-sm font-bold text-white">{r.username}</div>
                        <div className="text-xs text-emerald-400 font-mono-nums">
                          +{r.xpEarned} XP · +{r.coinsEarned} Coins
                        </div>
                      </div>
                    </div>
                    <div className="text-base font-extrabold font-mono-nums text-white">{r.score} pts</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Player Seats & Individual Voice Volume Controls */}
          <section className="p-4 sm:p-5 rounded-2xl bg-[#131728] border border-white/10 space-y-3">
            <h3 className="text-sm font-bold text-white">Players in Room</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {room.players.map((p) => {
                const spkLevel = speakingLevels[p.uid] || 0;
                const vol = peerVolumes[p.uid] ?? 1;
                return (
                  <div
                    key={p.uid}
                    className="p-3 rounded-xl bg-[#0B0D17] border border-white/10 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-3 min-w-0">
                        <AvatarSvg
                          config={p.avatarConfig}
                          size={44}
                          speakingLevel={p.voiceJoined && !p.micMuted ? spkLevel : 0}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-bold text-white truncate">{p.username}</span>
                            {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          </div>
                          <div className="text-xs text-slate-400 font-mono-nums">
                            {p.score} pts ·{' '}
                            {!p.connected
                              ? 'Reconnecting...'
                              : room.status === 'LOBBY'
                                ? p.ready || p.isHost
                                  ? 'Ready'
                                  : 'Not Ready'
                                : p.voiceJoined
                                  ? p.micMuted
                                    ? 'Voice Muted'
                                    : 'In Voice'
                                  : 'Playing'}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {p.uid !== myUid && isHost && (
                          <>
                            <button
                              type="button"
                              onClick={() => socketClient.send({ type: 'room:mute_voice', targetUid: p.uid })}
                              title={p.hostMuted ? 'Unmute player mic' : 'Mute player mic'}
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 inline-flex items-center justify-center"
                            >
                              {p.hostMuted ? <MicOff className="w-3.5 h-3.5 text-rose-400" /> : <Mic className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => socketClient.send({ type: 'room:kick', targetUid: p.uid })}
                              title="Kick player"
                              className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 inline-flex items-center justify-center"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {p.uid !== myUid && (
                          <button
                            type="button"
                            onClick={() => onReportPlayer(p.uid, p.username)}
                            title="Report player"
                            className="min-h-[34px] min-w-[34px] rounded-lg bg-white/5 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 inline-flex items-center justify-center"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Per-player volume slider when both joined voice */}
                    {voiceJoined && p.voiceJoined && p.uid !== myUid && (
                      <div className="flex items-center gap-2 pt-1">
                        <Volume2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={vol}
                          onChange={(e) => onChangePeerVolume(p.uid, Number(e.target.value))}
                          className="w-full accent-violet-500 h-1.5"
                          aria-label={`Volume for ${p.username}`}
                        />
                        <span className="text-[11px] font-mono-nums text-slate-400 w-8 text-right">
                          {Math.round(vol * 100)}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* Right Column: Real-Time Room Text Chat */}
        <aside className="xl:col-span-4 rounded-2xl bg-[#131728] border border-white/10 flex flex-col h-[440px] xl:h-[640px] overflow-hidden">
          <div className="px-4 py-3.5 border-b border-white/10">
            <h3 className="text-sm font-bold text-white">Room Chat</h3>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
            {room.chat.map((m) => (
              <div key={m.id} className="text-xs leading-relaxed">
                {m.kind === 'system' ? (
                  <p className="text-slate-400 italic">{m.text}</p>
                ) : m.kind === 'guess_correct' ? (
                  <p className="text-emerald-400 font-semibold">
                    {m.username} {m.text}
                  </p>
                ) : (
                  <div>
                    <span className="font-bold text-violet-300">{m.username}: </span>
                    <span className="text-slate-200">{m.text}</span>
                  </div>
                )}
              </div>
            ))}
            <div ref={chatEndRef} />
          </div>

          <form onSubmit={handleSendChat} className="p-3 border-t border-white/10 space-y-2">
            {showEmoji && (
              <div className="flex flex-wrap gap-1 p-1.5 rounded-xl bg-[#0B0D17] border border-white/10">
                {QUICK_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => setChatText((t) => `${t}${em}`)}
                    className="w-8 h-8 rounded-lg hover:bg-white/10 text-base flex items-center justify-center"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowEmoji((s) => !s)}
                aria-label="Emoji picker"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-[#0B0D17] border border-white/10 text-slate-300 inline-flex items-center justify-center shrink-0"
              >
                <Smile className="w-4 h-4" />
              </button>
              <input
                type="text"
                maxLength={240}
                value={chatText}
                onChange={(e) => setChatText(e.target.value)}
                placeholder="Send room message..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#0B0D17] border border-white/10 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                className="min-h-[42px] min-w-[42px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white inline-flex items-center justify-center shrink-0"
                aria-label="Send message"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </aside>
      </div>

      {/* Invite Friends Modal */}
      {showInviteModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#131728] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold font-display text-white">Invite Friends to Room</h3>
              <button
                type="button"
                onClick={() => setShowInviteModal(false)}
                className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 inline-flex items-center justify-center text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {friends.length === 0 ? (
              <p className="text-sm text-slate-400">
                Add friends in the Friends tab, or share Room Code <strong className="font-mono-nums text-white">{room.roomId}</strong>.
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {friends.map((f) => (
                  <div
                    key={f.uid}
                    className="p-3 rounded-xl bg-[#0B0D17] border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarSvg config={f.avatarConfig} size={36} />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">{f.username}</div>
                        <div className="text-xs text-slate-400 font-mono-nums">{f.vikkuId}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onInviteFriend(f.uid);
                        setShowInviteModal(false);
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold shrink-0"
                    >
                      Send Invite
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
