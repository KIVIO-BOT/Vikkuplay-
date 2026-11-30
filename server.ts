import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

if (!getApps().length) {
  initializeApp({ projectId: firebaseConfig.projectId });
}
const adminAuth = getAuth();

const SIGNING_SECRET = process.env.REWARD_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');

function signPayload(data: unknown): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(JSON.stringify(data))
    .digest('hex');
}

function verifySignature(data: unknown, sig: string): boolean {
  const expected = signPayload(data);
  if (expected.length !== sig.length) return false;
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig));
}

// --- Server-Side Reward & Catalog Authoritative Definitions ---
const DAILY_REWARDS = [
  { day: 1, coins: 50, xp: 40 },
  { day: 2, coins: 75, xp: 60 },
  { day: 3, coins: 100, xp: 80 },
  { day: 4, coins: 130, xp: 100 },
  { day: 5, coins: 175, xp: 130 },
  { day: 6, coins: 220, xp: 160 },
  { day: 7, coins: 350, xp: 250 },
];

const MISSION_REWARDS: Record<string, { target: number; coins: number; xp: number }> = {
  play_match: { target: 1, coins: 60, xp: 50 },
  win_match: { target: 1, coins: 100, xp: 90 },
  social_chat: { target: 1, coins: 40, xp: 35 },
};

const AVATAR_ITEM_COSTS: Record<string, { cost: number; minLevel: number }> = {
  hair_sleek: { cost: 0, minLevel: 1 },
  hair_spiky: { cost: 0, minLevel: 1 },
  hair_bob: { cost: 0, minLevel: 1 },
  hair_wave: { cost: 80, minLevel: 1 },
  hair_ponytail: { cost: 120, minLevel: 2 },
  hair_mohawk: { cost: 180, minLevel: 3 },
  hair_curls: { cost: 150, minLevel: 2 },
  outfit_hoodie: { cost: 0, minLevel: 1 },
  outfit_jacket: { cost: 0, minLevel: 1 },
  outfit_jersey: { cost: 100, minLevel: 1 },
  outfit_blazer: { cost: 200, minLevel: 3 },
  outfit_mech: { cost: 350, minLevel: 5 },
  acc_none: { cost: 0, minLevel: 1 },
  acc_headphones: { cost: 0, minLevel: 1 },
  acc_shades: { cost: 90, minLevel: 1 },
  acc_visor: { cost: 160, minLevel: 2 },
  acc_cat_ears: { cost: 220, minLevel: 3 },
  acc_crown: { cost: 500, minLevel: 5 },
  frame_slate: { cost: 0, minLevel: 1 },
  frame_violet: { cost: 0, minLevel: 1 },
  frame_cyber: { cost: 120, minLevel: 2 },
  frame_rose: { cost: 180, minLevel: 3 },
  frame_gold: { cost: 400, minLevel: 5 },
};

// Track server-side claims & match receipts to prevent replay/tampering
const dailyClaimTracker = new Map<string, string>(); // uid -> YYYY-MM-DD
const missionClaimTracker = new Map<string, Set<string>>(); // `${uid}:${day}` -> Set<missionId>
const serverActivityTracker = new Map<string, { day: string; played: number; won: number; chatted: number }>();
const claimedMatchReceipts = new Map<string, Set<string>>(); // matchId -> Set<uid>
const validIssuedMatches = new Map<string, { payload: unknown; signature: string }>();

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function recordUserActivity(uid: string, kind: 'played' | 'won' | 'chatted') {
  const day = todayUtc();
  const cur = serverActivityTracker.get(uid);
  const entry = cur && cur.day === day ? cur : { day, played: 0, won: 0, chatted: 0 };
  entry[kind] += 1;
  serverActivityTracker.set(uid, entry);
}

// --- Game Word Banks & Trivia ---
const SPY_WORD_PAIRS: [string, string][] = [
  ['Coffee', 'Espresso'],
  ['Guitar', 'Violin'],
  ['Pizza', 'Flatbread'],
  ['Submarine', 'Whale'],
  ['Laptop', 'Tablet'],
  ['Soccer', 'Rugby'],
  ['Astronaut', 'Pilot'],
  ['Volcano', 'Geyser'],
  ['Pancake', 'Waffle'],
  ['Sunglasses', 'Goggles'],
  ['Library', 'Bookstore'],
  ['Dolphin', 'Shark'],
  ['Snowboard', 'Surfboard'],
  ['Diamond', 'Crystal'],
  ['Castle', 'Palace'],
  ['Butterfly', 'Dragonfly'],
];

const DRAW_WORDS: string[] = [
  'telescope', 'pineapple', 'skateboard', 'lighthouse', 'umbrella', 'astronaut',
  'compass', 'volcano', 'headphones', 'bicycle', 'microphone', 'penguin',
  'backpack', 'flamingo', 'hourglass', 'tornado', 'submarine', 'campfire',
  'cactus', 'boomerang', 'crown', 'trophy', 'rocket', 'keyboard'
];

const QUIZ_BANK = [
  { category: 'Science', question: 'Which planet in our solar system has the most confirmed moons?', options: ['Jupiter', 'Saturn', 'Uranus', 'Neptune'], correct: 1 },
  { category: 'Gaming', question: 'Which iconic puzzle game was originally designed by Alexey Pajitnov in 1985?', options: ['Pac-Man', 'Tetris', 'Minesweeper', 'Sokoban'], correct: 1 },
  { category: 'Geography', question: 'What is the capital city of Canada?', options: ['Toronto', 'Vancouver', 'Ottawa', 'Montreal'], correct: 2 },
  { category: 'Music', question: 'How many keys are on a standard full-size piano?', options: ['76', '84', '88', '92'], correct: 2 },
  { category: 'Technology', question: 'What does HTTP stand for on the web?', options: ['HyperText Transfer Protocol', 'High Transmission Text Path', 'Hyperlink Transport Terminal', 'Host Transfer Type Protocol'], correct: 0 },
  { category: 'Nature', question: 'Which mammal is capable of true sustained flight?', options: ['Flying Squirrel', 'Bat', 'Sugar Glider', 'Colugo'], correct: 1 },
  { category: 'Space', question: 'Approximately how long does light take to travel from the Sun to Earth?', options: ['8 seconds', '8 minutes', '8 hours', '8 days'], correct: 1 },
  { category: 'Food', question: 'Which spice is harvested from the Crocus sativus flower?', options: ['Cardamom', 'Turmeric', 'Saffron', 'Paprika'], correct: 2 },
  { category: 'Movies', question: 'Which studio released the animated feature Spirited Away?', options: ['Pixar', 'Studio Ghibli', 'DreamWorks', 'Kyoto Animation'], correct: 1 },
  { category: 'History', question: 'In which city was the ancient Rosetta Stone discovered in 1799?', options: ['Alexandria', 'Rashid (Rosetta)', 'Luxor', 'Memphis'], correct: 1 },
  { category: 'Sports', question: 'How many players are on the court for one basketball team during regular play?', options: ['4', '5', '6', '7'], correct: 1 },
  { category: 'Science', question: 'What is the chemical symbol for Gold on the periodic table?', options: ['Gd', 'Ag', 'Au', 'Go'], correct: 2 },
  { category: 'Gaming', question: 'In chess, which piece can only move diagonally?', options: ['Rook', 'Knight', 'Bishop', 'Queen'], correct: 2 },
  { category: 'Geography', question: 'Which ocean is the deepest on Earth?', options: ['Atlantic Ocean', 'Indian Ocean', 'Pacific Ocean', 'Southern Ocean'], correct: 2 },
];

const SCRAMBLE_WORDS: { word: string; hint: string }[] = [
  { word: 'GALAXY', hint: 'A massive system of stars and planets' },
  { word: 'PUZZLE', hint: 'A brain-teasing game or riddle' },
  { word: 'TROPHY', hint: 'Award given to a tournament champion' },
  { word: 'ORCHESTRA', hint: 'Large ensemble of classical musicians' },
  { word: 'COMPASS', hint: 'Navigation tool that points north' },
  { word: 'VOLCANO', hint: 'Mountain that erupts with lava' },
  { word: 'LANTERN', hint: 'Portable lamp with a protective case' },
  { word: 'SPECTRUM', hint: 'Band of colors produced by light' },
  { word: 'HORIZON', hint: 'Line where earth meets the sky' },
  { word: 'PYRAMID', hint: 'Monumental triangle-sided stone structure' },
];

const CATEGORY_CHALLENGES: { prompt: string; validWords: string[] }[] = [
  { prompt: 'Name a Fruit', validWords: ['apple', 'banana', 'mango', 'orange', 'grape', 'pear', 'peach', 'plum', 'kiwi', 'melon', 'watermelon', 'strawberry', 'blueberry', 'cherry', 'pineapple', 'papaya', 'lemon', 'lime', 'coconut', 'fig', 'apricot'] },
  { prompt: 'Name a Country', validWords: ['india', 'japan', 'canada', 'brazil', 'france', 'germany', 'italy', 'spain', 'mexico', 'australia', 'egypt', 'korea', 'norway', 'sweden', 'kenya', 'argentina', 'chile', 'peru', 'thailand', 'vietnam', 'england', 'uk', 'usa'] },
  { prompt: 'Name an Animal', validWords: ['tiger', 'lion', 'elephant', 'giraffe', 'zebra', 'dolphin', 'whale', 'eagle', 'falcon', 'panda', 'koala', 'wolf', 'fox', 'bear', 'rabbit', 'turtle', 'otter', 'penguin', 'cheetah', 'monkey', 'horse', 'dog', 'cat'] },
  { prompt: 'Name a Musical Instrument', validWords: ['piano', 'guitar', 'violin', 'drums', 'flute', 'trumpet', 'saxophone', 'cello', 'harp', 'clarinet', 'ukulele', 'banjo', 'accordion', 'trombone', 'bass', 'keyboard', 'oboe', 'xylophone'] },
];

const REFLEX_COLORS = [
  { label: 'VIOLET', color: '#8B5CF6' },
  { label: 'BLUE', color: '#3B82F6' },
  { label: 'PINK', color: '#EC4899' },
  { label: 'EMERALD', color: '#10B981' },
];

// --- Multiplayer Room & Game Engine Types ---
type GameType = 'spy' | 'draw' | 'quiz' | 'word' | 'mini';
type MiniSubMode = 'reflex' | 'grid';

interface ServerPlayer {
  uid: string;
  vikkuId: string;
  username: string;
  avatarConfig: Record<string, string>;
  level: number;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  score: number;
  voiceJoined: boolean;
  micMuted: boolean;
  hostMuted: boolean;
  disconnectTimer?: NodeJS.Timeout;
}

interface ServerRoom {
  roomId: string;
  name: string;
  gameType: GameType;
  miniSubMode: MiniSubMode;
  isPrivate: boolean;
  maxPlayers: number;
  hostUid: string;
  status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'RESULTS';
  countdownEndAt?: number;
  voiceLocked: boolean;
  players: Map<string, ServerPlayer>;
  chat: { id: string; uid: string; username: string; text: string; kind: string; timestamp: number }[];
  timers: NodeJS.Timeout[];
  // Game internals
  spy?: {
    phase: 'ROLE_REVEAL' | 'CLUE_ROUND' | 'VOTING' | 'ROUND_RESULT' | 'MATCH_OVER';
    round: number;
    maxRounds: number;
    timerEndAt: number;
    civWord: string;
    spyWord: string;
    spyUid: string;
    turnOrder: string[];
    activeTurnIndex: number;
    clues: { uid: string; username: string; text: string; round: number }[];
    votes: Record<string, string>;
    eliminatedUids: string[];
    lastEliminatedUid?: string | null;
    lastEliminatedRole?: 'civilian' | 'spy' | null;
    winnerSide?: 'civilians' | 'spy' | null;
  };
  draw?: {
    phase: 'WORD_CHOICE' | 'DRAWING' | 'ROUND_END' | 'MATCH_OVER';
    round: number;
    maxRounds: number;
    drawerOrder: string[];
    drawerUid: string;
    wordChoices: string[];
    secretWord: string;
    maskedWord: string;
    timerEndAt: number;
    strokes: { id: string; points: { x: number; y: number }[]; color: string; size: number; tool: 'pen' | 'eraser' }[];
    guessedUids: string[];
  };
  quiz?: {
    phase: 'QUESTION' | 'REVEAL' | 'MATCH_OVER';
    questionIndex: number;
    questions: typeof QUIZ_BANK;
    timerEndAt: number;
    answers: Record<string, { index: number; at: number }>;
    roundDeltas: Record<string, number>;
  };
  word?: {
    phase: 'ACTIVE' | 'ROUND_END' | 'MATCH_OVER';
    round: number;
    maxRounds: number;
    challengeType: 'scramble' | 'category';
    prompt: string;
    targetWord: string;
    scrambledLetters: string[];
    validWords: string[];
    hint: string;
    timerEndAt: number;
    solvedUids: string[];
    validWordsFound: { uid: string; username: string; word: string; points: number }[];
  };
  mini?: {
    subMode: MiniSubMode;
    phase: 'READY' | 'PLAYING' | 'ROUND_END' | 'MATCH_OVER';
    round: number;
    maxRounds: number;
    timerEndAt: number;
    reflexWord: string;
    reflexInkColor: string;
    reflexTargetColor: string;
    reflexOptions: { label: string; color: string }[];
    reflexWinnerUid: string | null;
    gridBoard: (string | null)[];
    gridOrder: string[];
    gridTurnIndex: number;
    gridWinningLine: number[] | null;
  };
  matchReceipt?: {
    matchId: string;
    roomId: string;
    gameType: GameType;
    winnerUid: string;
    results: { uid: string; username: string; score: number; rank: number; xpEarned: number; coinsEarned: number }[];
    issuedAt: number;
    signature: string;
  };
}

interface OnlineSession {
  ws: WebSocket;
  uid: string;
  email: string;
  username: string;
  vikkuId: string;
  roomId: string | null;
}

const rooms = new Map<string, ServerRoom>();
const onlineSessions = new Map<string, OnlineSession>(); // uid -> latest session
const wsToUid = new Map<WebSocket, string>();

function generateRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let id = 'VK';
  for (let i = 0; i < 4; i++) id += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(id) ? generateRoomId() : id;
}

function clearRoomTimers(room: ServerRoom) {
  room.timers.forEach((t) => clearTimeout(t));
  room.timers = [];
}

function addRoomChat(room: ServerRoom, uid: string, username: string, text: string, kind = 'chat') {
  room.chat.push({
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    uid,
    username,
    text: text.slice(0, 300),
    kind,
    timestamp: Date.now(),
  });
  if (room.chat.length > 80) room.chat.shift();
}

function sendWs(ws: WebSocket | undefined, payload: unknown) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastPresence(uid: string) {
  const sess = onlineSessions.get(uid);
  const room = sess?.roomId ? rooms.get(sess.roomId) : undefined;
  const payload = {
    type: 'presence:update',
    uid,
    online: Boolean(sess),
    roomId: sess?.roomId || '',
    gameType: room?.gameType || '',
  };
  onlineSessions.forEach((s) => sendWs(s.ws, payload));
}

function getPublicRoomsList() {
  const list: {
    roomId: string;
    name: string;
    gameType: GameType;
    hostUsername: string;
    playerCount: number;
    maxPlayers: number;
    status: string;
  }[] = [];
  rooms.forEach((r) => {
    if (!r.isPrivate) {
      const host = r.players.get(r.hostUid);
      list.push({
        roomId: r.roomId,
        name: r.name,
        gameType: r.gameType,
        hostUsername: host?.username || 'Host',
        playerCount: r.players.size,
        maxPlayers: r.maxPlayers,
        status: r.status,
      });
    }
  });
  return list;
}

function broadcastRoomsList() {
  const payload = { type: 'rooms:list', rooms: getPublicRoomsList() };
  onlineSessions.forEach((s) => sendWs(s.ws, payload));
}

function serializeRoomForPlayer(room: ServerRoom, viewerUid: string) {
  let gamePayload: unknown = null;
  if (room.gameType === 'spy' && room.spy) {
    const s = room.spy;
    const isSpy = viewerUid === s.spyUid;
    const activeTurnUid = s.turnOrder[s.activeTurnIndex] || null;
    gamePayload = {
      type: 'spy',
      data: {
        phase: s.phase,
        round: s.round,
        maxRounds: s.maxRounds,
        timerEndAt: s.timerEndAt,
        myRole: s.eliminatedUids.includes(viewerUid) || s.phase !== 'MATCH_OVER' ? (isSpy ? 'spy' : 'civilian') : (isSpy ? 'spy' : 'civilian'),
        myWord: isSpy ? s.spyWord : s.civWord,
        turnOrder: s.turnOrder,
        activeTurnUid,
        clues: s.clues,
        votes: s.votes,
        eliminatedUids: s.eliminatedUids,
        lastEliminatedUid: s.lastEliminatedUid ?? null,
        lastEliminatedRole: s.lastEliminatedRole ?? null,
        winnerSide: s.winnerSide ?? null,
        revealedWords: s.phase === 'MATCH_OVER' ? { civilian: s.civWord, spy: s.spyWord } : undefined,
      },
    };
  } else if (room.gameType === 'draw' && room.draw) {
    const d = room.draw;
    const isDrawer = viewerUid === d.drawerUid;
    const hasGuessed = d.guessedUids.includes(viewerUid);
    gamePayload = {
      type: 'draw',
      data: {
        phase: d.phase,
        round: d.round,
        maxRounds: d.maxRounds,
        drawerUid: d.drawerUid,
        wordChoices: isDrawer && d.phase === 'WORD_CHOICE' ? d.wordChoices : undefined,
        maskedWord: d.maskedWord,
        secretWord: isDrawer || hasGuessed || d.phase === 'ROUND_END' || d.phase === 'MATCH_OVER' ? d.secretWord : undefined,
        timerEndAt: d.timerEndAt,
        strokes: d.strokes,
        guessedUids: d.guessedUids,
      },
    };
  } else if (room.gameType === 'quiz' && room.quiz) {
    const qz = room.quiz;
    const curQ = qz.questions[qz.questionIndex];
    const myAns = qz.answers[viewerUid];
    gamePayload = {
      type: 'quiz',
      data: {
        phase: qz.phase,
        questionIndex: qz.questionIndex,
        totalQuestions: qz.questions.length,
        category: curQ?.category || 'General',
        question: curQ?.question || '',
        options: curQ?.options || [],
        timerEndAt: qz.timerEndAt,
        answeredUids: Object.keys(qz.answers),
        correctIndex: qz.phase !== 'QUESTION' ? curQ?.correct : undefined,
        myAnswerIndex: myAns?.index,
        roundDeltas: qz.phase !== 'QUESTION' ? qz.roundDeltas : undefined,
      },
    };
  } else if (room.gameType === 'word' && room.word) {
    const w = room.word;
    gamePayload = {
      type: 'word',
      data: {
        phase: w.phase,
        round: w.round,
        maxRounds: w.maxRounds,
        challengeType: w.challengeType,
        prompt: w.prompt,
        scrambledLetters: w.scrambledLetters,
        hint: w.hint,
        activeTurnUid: null,
        timerEndAt: w.timerEndAt,
        solvedUids: w.solvedUids,
        validWordsFound: w.validWordsFound,
        revealedWord: w.phase !== 'ACTIVE' ? w.targetWord : undefined,
      },
    };
  } else if (room.gameType === 'mini' && room.mini) {
    const m = room.mini;
    gamePayload = {
      type: 'mini',
      data: {
        subMode: m.subMode,
        phase: m.phase,
        round: m.round,
        maxRounds: m.maxRounds,
        timerEndAt: m.timerEndAt,
        reflexWord: m.reflexWord,
        reflexInkColor: m.reflexInkColor,
        reflexTargetColor: m.reflexTargetColor,
        reflexOptions: m.reflexOptions,
        reflexWinnerUid: m.reflexWinnerUid,
        gridBoard: m.gridBoard,
        gridTurnUid: m.gridOrder[m.gridTurnIndex] || null,
        gridWinningLine: m.gridWinningLine,
      },
    };
  }

  return {
    roomId: room.roomId,
    name: room.name,
    gameType: room.gameType,
    miniSubMode: room.miniSubMode,
    isPrivate: room.isPrivate,
    maxPlayers: room.maxPlayers,
    hostUid: room.hostUid,
    status: room.status,
    countdownEndAt: room.countdownEndAt,
    voiceLocked: room.voiceLocked,
    players: Array.from(room.players.values()).map((p) => ({
      uid: p.uid,
      vikkuId: p.vikkuId,
      username: p.username,
      avatarConfig: p.avatarConfig,
      level: p.level,
      ready: p.ready,
      isHost: p.isHost,
      connected: p.connected,
      score: p.score,
      voiceJoined: p.voiceJoined,
      micMuted: p.micMuted,
      hostMuted: p.hostMuted,
    })),
    chat: room.chat,
    game: gamePayload,
    results: room.matchReceipt?.results,
    matchReceipt: room.matchReceipt,
  };
}

function broadcastRoomState(room: ServerRoom) {
  room.players.forEach((p) => {
    const sess = onlineSessions.get(p.uid);
    if (sess) {
      sendWs(sess.ws, {
        type: 'room:state',
        room: serializeRoomForPlayer(room, p.uid),
      });
    }
  });
}

function finishMatch(room: ServerRoom, winnerUidOverride?: string) {
  clearRoomTimers(room);
  room.status = 'RESULTS';

  const sorted = Array.from(room.players.values()).sort((a, b) => b.score - a.score);
  const winnerUid = winnerUidOverride || sorted[0]?.uid || '';
  const results = sorted.map((p, idx) => {
    const rank = idx + 1;
    const isWin = p.uid === winnerUid && p.score > 0 ? true : rank === 1 && sorted.length === 1 ? true : p.uid === winnerUid;
    const xpEarned = Math.min(400, 40 + (isWin ? 70 : 20) + Math.floor(p.score / 10));
    const coinsEarned = Math.min(300, 20 + (isWin ? 55 : 10) + Math.floor(p.score / 15));
    recordUserActivity(p.uid, 'played');
    if (isWin) recordUserActivity(p.uid, 'won');
    return {
      uid: p.uid,
      username: p.username,
      score: p.score,
      rank,
      xpEarned,
      coinsEarned,
    };
  });

  const payload = {
    matchId: `M-${room.roomId}-${Date.now()}`,
    roomId: room.roomId,
    gameType: room.gameType,
    winnerUid,
    results,
    issuedAt: Date.now(),
  };
  const signature = signPayload(payload);
  room.matchReceipt = { ...payload, signature };
  validIssuedMatches.set(payload.matchId, { payload, signature });

  addRoomChat(room, 'system', 'VikkuPlay', `Match finished! Winner: ${sorted[0]?.username || 'Champion'}`, 'system');
  broadcastRoomState(room);
  broadcastRoomsList();
}

// --- Game Launchers & Tickers ---

function startMatchEngine(room: ServerRoom) {
  clearRoomTimers(room);
  room.matchReceipt = undefined;
  room.players.forEach((p) => {
    p.score = 0;
  });
  room.status = 'PLAYING';

  const uids = Array.from(room.players.keys());
  if (room.gameType === 'spy') {
    const pair = SPY_WORD_PAIRS[Math.floor(Math.random() * SPY_WORD_PAIRS.length)];
    const flip = Math.random() > 0.5;
    const civWord = flip ? pair[0] : pair[1];
    const spyWord = flip ? pair[1] : pair[0];
    const spyUid = uids[Math.floor(Math.random() * uids.length)];
    room.spy = {
      phase: 'ROLE_REVEAL',
      round: 1,
      maxRounds: 3,
      timerEndAt: Date.now() + 5000,
      civWord,
      spyWord,
      spyUid,
      turnOrder: [...uids],
      activeTurnIndex: 0,
      clues: [],
      votes: {},
      eliminatedUids: [],
    };
    addRoomChat(room, 'system', 'VikkuPlay', "Who's the Spy started! Check your secret word.", 'system');
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => beginSpyClueRound(room), 5000));
  } else if (room.gameType === 'draw') {
    room.draw = {
      phase: 'WORD_CHOICE',
      round: 1,
      maxRounds: Math.max(2, uids.length),
      drawerOrder: [...uids],
      drawerUid: uids[0],
      wordChoices: pickRandomItems(DRAW_WORDS, 3),
      secretWord: '',
      maskedWord: '',
      timerEndAt: Date.now() + 12000,
      strokes: [],
      guessedUids: [],
    };
    addRoomChat(room, 'system', 'VikkuPlay', `${room.players.get(uids[0])?.username} is choosing a word to draw.`, 'system');
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => autoPickDrawWord(room), 12000));
  } else if (room.gameType === 'quiz') {
    const qs = pickRandomItems(QUIZ_BANK, 6);
    room.quiz = {
      phase: 'QUESTION',
      questionIndex: 0,
      questions: qs,
      timerEndAt: Date.now() + 15000,
      answers: {},
      roundDeltas: {},
    };
    addRoomChat(room, 'system', 'VikkuPlay', 'Quick Quiz started! Answer fast for bonus points.', 'system');
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => revealQuizQuestion(room), 15000));
  } else if (room.gameType === 'word') {
    startWordRound(room, 1);
  } else if (room.gameType === 'mini') {
    startMiniGame(room);
  }
  broadcastRoomsList();
}

function pickRandomItems<T>(arr: T[], count: number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, Math.min(count, copy.length));
}

// --- SPY GAME FLOW ---
function beginSpyClueRound(room: ServerRoom) {
  if (!room.spy) return;
  clearRoomTimers(room);
  const alive = Array.from(room.players.keys()).filter((id) => !room.spy!.eliminatedUids.includes(id));
  room.spy.turnOrder = alive;
  room.spy.activeTurnIndex = 0;
  room.spy.phase = 'CLUE_ROUND';
  room.spy.timerEndAt = Date.now() + 20000;
  broadcastRoomState(room);
  room.timers.push(setTimeout(() => advanceSpyTurn(room), 20000));
}

function advanceSpyTurn(room: ServerRoom) {
  if (!room.spy || room.spy.phase !== 'CLUE_ROUND') return;
  clearRoomTimers(room);
  room.spy.activeTurnIndex += 1;
  if (room.spy.activeTurnIndex >= room.spy.turnOrder.length) {
    room.spy.phase = 'VOTING';
    room.spy.votes = {};
    room.spy.timerEndAt = Date.now() + 25000;
    addRoomChat(room, 'system', 'VikkuPlay', 'Clue round complete! Vote for who you think is the Spy.', 'system');
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => tallySpyVotes(room), 25000));
  } else {
    room.spy.timerEndAt = Date.now() + 20000;
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => advanceSpyTurn(room), 20000));
  }
}

function tallySpyVotes(room: ServerRoom) {
  if (!room.spy || room.spy.phase !== 'VOTING') return;
  clearRoomTimers(room);
  const s = room.spy;
  const counts: Record<string, number> = {};
  Object.values(s.votes).forEach((target) => {
    counts[target] = (counts[target] || 0) + 1;
  });
  let topUid: string | null = null;
  let topCount = 0;
  let tie = false;
  Object.entries(counts).forEach(([uid, c]) => {
    if (c > topCount) {
      topUid = uid;
      topCount = c;
      tie = false;
    } else if (c === topCount) {
      tie = true;
    }
  });

  if (tie || !topUid) {
    s.lastEliminatedUid = null;
    s.lastEliminatedRole = null;
    addRoomChat(room, 'system', 'VikkuPlay', 'Vote ended in a tie! No one was eliminated.', 'system');
  } else {
    s.eliminatedUids.push(topUid);
    s.lastEliminatedUid = topUid;
    s.lastEliminatedRole = topUid === s.spyUid ? 'spy' : 'civilian';
    const elimPlayer = room.players.get(topUid);
    addRoomChat(
      room,
      'system',
      'VikkuPlay',
      `${elimPlayer?.username || 'Player'} was eliminated (${s.lastEliminatedRole === 'spy' ? 'THE SPY!' : 'Civilian'}).`,
      'system'
    );
  }

  const alive = Array.from(room.players.keys()).filter((id) => !s.eliminatedUids.includes(id));
  const spyCaught = s.eliminatedUids.includes(s.spyUid);
  const spySurvivedEnd = !spyCaught && (alive.length <= 2 || s.round >= s.maxRounds);

  if (spyCaught) {
    s.winnerSide = 'civilians';
    s.phase = 'MATCH_OVER';
    room.players.forEach((p) => {
      if (p.uid !== s.spyUid) p.score += 200;
    });
    const topCivilian = Array.from(room.players.values()).find((p) => p.uid !== s.spyUid);
    finishMatch(room, topCivilian?.uid);
    return;
  }

  if (spySurvivedEnd) {
    s.winnerSide = 'spy';
    s.phase = 'MATCH_OVER';
    const spyPlayer = room.players.get(s.spyUid);
    if (spyPlayer) spyPlayer.score += 300;
    finishMatch(room, s.spyUid);
    return;
  }

  s.phase = 'ROUND_RESULT';
  s.timerEndAt = Date.now() + 5000;
  broadcastRoomState(room);
  room.timers.push(
    setTimeout(() => {
      if (!room.spy) return;
      room.spy.round += 1;
      beginSpyClueRound(room);
    }, 5000)
  );
}

// --- DRAW & GUESS FLOW ---
function autoPickDrawWord(room: ServerRoom) {
  if (!room.draw || room.draw.phase !== 'WORD_CHOICE') return;
  selectDrawWord(room, room.draw.wordChoices[0] || 'rocket');
}

function selectDrawWord(room: ServerRoom, word: string) {
  if (!room.draw) return;
  clearRoomTimers(room);
  const d = room.draw;
  d.secretWord = word.toLowerCase();
  d.maskedWord = d.secretWord.replace(/[a-z]/g, '_ ').trim();
  d.phase = 'DRAWING';
  d.strokes = [];
  d.guessedUids = [];
  d.timerEndAt = Date.now() + 65000;
  broadcastRoomState(room);

  // Progressive hint at 30s and 50s
  room.timers.push(setTimeout(() => revealDrawHint(room, 1), 30000));
  room.timers.push(setTimeout(() => revealDrawHint(room, 2), 48000));
  room.timers.push(setTimeout(() => endDrawRound(room), 65000));
}

function revealDrawHint(room: ServerRoom, count: number) {
  if (!room.draw || room.draw.phase !== 'DRAWING') return;
  const word = room.draw.secretWord;
  const chars = word.split('');
  const masked = chars.map((ch, idx) => (idx === 0 || (count > 1 && idx === Math.floor(chars.length / 2)) ? ch : '_')).join(' ');
  room.draw.maskedWord = masked;
  broadcastRoomState(room);
}

function endDrawRound(room: ServerRoom) {
  if (!room.draw || room.draw.phase !== 'DRAWING') return;
  clearRoomTimers(room);
  const d = room.draw;
  d.phase = 'ROUND_END';
  d.timerEndAt = Date.now() + 5000;
  addRoomChat(room, 'system', 'VikkuPlay', `Round ended! The word was "${d.secretWord.toUpperCase()}".`, 'system');
  broadcastRoomState(room);

  room.timers.push(
    setTimeout(() => {
      if (!room.draw) return;
      if (d.round >= d.maxRounds) {
        d.phase = 'MATCH_OVER';
        finishMatch(room);
        return;
      }
      d.round += 1;
      const uids = Array.from(room.players.keys());
      d.drawerUid = uids[(d.round - 1) % uids.length];
      d.phase = 'WORD_CHOICE';
      d.wordChoices = pickRandomItems(DRAW_WORDS, 3);
      d.secretWord = '';
      d.maskedWord = '';
      d.strokes = [];
      d.guessedUids = [];
      d.timerEndAt = Date.now() + 12000;
      addRoomChat(room, 'system', 'VikkuPlay', `${room.players.get(d.drawerUid)?.username} is picking the next word!`, 'system');
      broadcastRoomState(room);
      room.timers.push(setTimeout(() => autoPickDrawWord(room), 12000));
    }, 5000)
  );
}

// --- QUICK QUIZ FLOW ---
function revealQuizQuestion(room: ServerRoom) {
  if (!room.quiz || room.quiz.phase !== 'QUESTION') return;
  clearRoomTimers(room);
  const qz = room.quiz;
  const curQ = qz.questions[qz.questionIndex];
  const deltas: Record<string, number> = {};

  room.players.forEach((p) => {
    const ans = qz.answers[p.uid];
    if (ans && ans.index === curQ.correct) {
      const remainingSec = Math.max(0, (qz.timerEndAt - ans.at) / 1000);
      const pts = 100 + Math.round(remainingSec * 8);
      p.score += pts;
      deltas[p.uid] = pts;
    } else {
      deltas[p.uid] = 0;
    }
  });

  qz.roundDeltas = deltas;
  qz.phase = 'REVEAL';
  qz.timerEndAt = Date.now() + 4000;
  broadcastRoomState(room);

  room.timers.push(
    setTimeout(() => {
      if (!room.quiz) return;
      if (qz.questionIndex + 1 >= qz.questions.length) {
        qz.phase = 'MATCH_OVER';
        finishMatch(room);
      } else {
        qz.questionIndex += 1;
        qz.phase = 'QUESTION';
        qz.answers = {};
        qz.roundDeltas = {};
        qz.timerEndAt = Date.now() + 15000;
        broadcastRoomState(room);
        room.timers.push(setTimeout(() => revealQuizQuestion(room), 15000));
      }
    }, 4000)
  );
}

// --- WORD CHALLENGE FLOW ---
function startWordRound(room: ServerRoom, roundNum: number) {
  clearRoomTimers(room);
  const maxRounds = 5;
  const isScramble = roundNum % 2 === 1;
  if (isScramble) {
    const item = SCRAMBLE_WORDS[(roundNum + Math.floor(Math.random() * SCRAMBLE_WORDS.length)) % SCRAMBLE_WORDS.length];
    const letters = item.word.split('');
    for (let i = letters.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [letters[i], letters[j]] = [letters[j], letters[i]];
    }
    room.word = {
      phase: 'ACTIVE',
      round: roundNum,
      maxRounds,
      challengeType: 'scramble',
      prompt: 'Unscramble the secret word',
      targetWord: item.word,
      scrambledLetters: letters,
      validWords: [item.word.toLowerCase()],
      hint: item.hint,
      timerEndAt: Date.now() + 22000,
      solvedUids: [],
      validWordsFound: [],
    };
  } else {
    const cat = CATEGORY_CHALLENGES[Math.floor(Math.random() * CATEGORY_CHALLENGES.length)];
    room.word = {
      phase: 'ACTIVE',
      round: roundNum,
      maxRounds,
      challengeType: 'category',
      prompt: cat.prompt,
      targetWord: cat.validWords[0].toUpperCase(),
      scrambledLetters: [],
      validWords: cat.validWords,
      hint: 'Submit as many valid words in this category as you can!',
      timerEndAt: Date.now() + 22000,
      solvedUids: [],
      validWordsFound: [],
    };
  }
  broadcastRoomState(room);
  room.timers.push(setTimeout(() => endWordRound(room), 22000));
}

function endWordRound(room: ServerRoom) {
  if (!room.word || room.word.phase !== 'ACTIVE') return;
  clearRoomTimers(room);
  const w = room.word;
  w.phase = 'ROUND_END';
  w.timerEndAt = Date.now() + 4000;
  broadcastRoomState(room);

  room.timers.push(
    setTimeout(() => {
      if (!room.word) return;
      if (w.round >= w.maxRounds) {
        w.phase = 'MATCH_OVER';
        finishMatch(room);
      } else {
        startWordRound(room, w.round + 1);
      }
    }, 4000)
  );
}

// --- MINI GAMES FLOW ---
function startMiniGame(room: ServerRoom) {
  clearRoomTimers(room);
  const uids = Array.from(room.players.keys());
  if (room.miniSubMode === 'grid') {
    room.mini = {
      subMode: 'grid',
      phase: 'PLAYING',
      round: 1,
      maxRounds: 1,
      timerEndAt: Date.now() + 25000,
      reflexWord: '',
      reflexInkColor: '',
      reflexTargetColor: '',
      reflexOptions: [],
      reflexWinnerUid: null,
      gridBoard: Array(16).fill(null),
      gridOrder: uids,
      gridTurnIndex: 0,
      gridWinningLine: null,
    };
    addRoomChat(room, 'system', 'VikkuPlay', '4x4 Tactical Grid Duel started! Connect 3 in a row to win.', 'system');
    broadcastRoomState(room);
    room.timers.push(setTimeout(() => advanceGridTurnOnTimeout(room), 25000));
  } else {
    startReflexRound(room, 1);
  }
}

function startReflexRound(room: ServerRoom, roundNum: number) {
  clearRoomTimers(room);
  const wordObj = REFLEX_COLORS[Math.floor(Math.random() * REFLEX_COLORS.length)];
  const inkObj = REFLEX_COLORS[Math.floor(Math.random() * REFLEX_COLORS.length)];
  room.mini = {
    subMode: 'reflex',
    phase: 'PLAYING',
    round: roundNum,
    maxRounds: 5,
    timerEndAt: Date.now() + 8000,
    reflexWord: wordObj.label,
    reflexInkColor: inkObj.color,
    reflexTargetColor: inkObj.label,
    reflexOptions: REFLEX_COLORS,
    reflexWinnerUid: null,
    gridBoard: [],
    gridOrder: [],
    gridTurnIndex: 0,
    gridWinningLine: null,
  };
  broadcastRoomState(room);
  room.timers.push(setTimeout(() => endReflexRound(room), 8000));
}

function endReflexRound(room: ServerRoom) {
  if (!room.mini || room.mini.phase !== 'PLAYING') return;
  clearRoomTimers(room);
  const m = room.mini;
  m.phase = 'ROUND_END';
  m.timerEndAt = Date.now() + 3000;
  broadcastRoomState(room);
  room.timers.push(
    setTimeout(() => {
      if (!room.mini) return;
      if (m.round >= m.maxRounds) {
        m.phase = 'MATCH_OVER';
        finishMatch(room);
      } else {
        startReflexRound(room, m.round + 1);
      }
    }, 3000)
  );
}

function advanceGridTurnOnTimeout(room: ServerRoom) {
  if (!room.mini || room.mini.subMode !== 'grid' || room.mini.phase !== 'PLAYING') return;
  clearRoomTimers(room);
  const m = room.mini;
  m.gridTurnIndex = (m.gridTurnIndex + 1) % Math.max(1, m.gridOrder.length);
  m.timerEndAt = Date.now() + 20000;
  broadcastRoomState(room);
  room.timers.push(setTimeout(() => advanceGridTurnOnTimeout(room), 20000));
}

const GRID_WIN_LINES: number[][] = [
  // Rows (3-in-a-row on 4x4)
  [0, 1, 2], [1, 2, 3], [4, 5, 6], [5, 6, 7], [8, 9, 10], [9, 10, 11], [12, 13, 14], [13, 14, 15],
  // Cols
  [0, 4, 8], [4, 8, 12], [1, 5, 9], [5, 9, 13], [2, 6, 10], [6, 10, 14], [3, 7, 11], [7, 11, 15],
  // Diagonals
  [0, 5, 10], [5, 10, 15], [1, 6, 11], [4, 9, 14],
  [2, 5, 8], [3, 6, 9], [6, 9, 12], [7, 10, 13],
];

function checkGridWinner(board: (string | null)[]): { winner: string; line: number[] } | null {
  for (const line of GRID_WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a]!, line };
    }
  }
  return null;
}

// --- Express + HTTP + WebSocket Server Bootstrap ---
async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Auth Middleware for REST API
  async function requireAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) {
      res.status(401).json({ error: 'Authentication token required.' });
      return;
    }
    try {
      const decoded = await adminAuth.verifyIdToken(token);
      (req as express.Request & { user?: { uid: string; email?: string } }).user = {
        uid: decoded.uid,
        email: decoded.email,
      };
      next();
    } catch {
      res.status(401).json({ error: 'Invalid or expired authentication token.' });
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size, onlineUsers: onlineSessions.size });
  });

  app.get('/api/webrtc-config', (_req, res) => {
    const iceServers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    if (process.env.ICE_TURN_URL && process.env.ICE_TURN_USERNAME && process.env.ICE_TURN_CREDENTIAL) {
      iceServers.push({
        urls: process.env.ICE_TURN_URL,
        username: process.env.ICE_TURN_USERNAME,
        credential: process.env.ICE_TURN_CREDENTIAL,
      });
    }
    res.json({ iceServers });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getPublicRoomsList() });
  });

  // Server-Validated Daily Login Reward
  app.post('/api/rewards/claim-daily', requireAuth, (req, res) => {
    const user = (req as express.Request & { user: { uid: string } }).user;
    const { currentStreakDays = 0, clientLastClaimDay = '' } = req.body as {
      currentStreakDays?: number;
      clientLastClaimDay?: string;
    };
    const day = todayUtc();
    if (dailyClaimTracker.get(user.uid) === day || clientLastClaimDay === day) {
      res.status(409).json({ error: 'Daily reward has already been claimed today.' });
      return;
    }
    dailyClaimTracker.set(user.uid, day);
    const nextStreak = Math.max(1, Math.min(365, (Number(currentStreakDays) || 0) + 1));
    const rewardEntry = DAILY_REWARDS[(nextStreak - 1) % DAILY_REWARDS.length];
    const receipt = {
      uid: user.uid,
      day,
      streakDays: nextStreak,
      coins: rewardEntry.coins,
      xp: rewardEntry.xp,
      issuedAt: Date.now(),
    };
    res.json({
      ...receipt,
      signature: signPayload(receipt),
    });
  });

  // Server-Validated Daily Mission Claim
  app.post('/api/rewards/claim-mission', requireAuth, (req, res) => {
    const user = (req as express.Request & { user: { uid: string } }).user;
    const { missionId, clientProgress = 0 } = req.body as { missionId?: string; clientProgress?: number };
    if (!missionId || !MISSION_REWARDS[missionId]) {
      res.status(400).json({ error: 'Unknown mission ID.' });
      return;
    }
    const day = todayUtc();
    const key = `${user.uid}:${day}`;
    const claimedSet = missionClaimTracker.get(key) || new Set<string>();
    if (claimedSet.has(missionId)) {
      res.status(409).json({ error: 'Mission reward already claimed today.' });
      return;
    }

    const def = MISSION_REWARDS[missionId];
    const act = serverActivityTracker.get(user.uid);
    let serverCount = 0;
    if (act && act.day === day) {
      if (missionId === 'play_match') serverCount = act.played;
      if (missionId === 'win_match') serverCount = act.won;
      if (missionId === 'social_chat') serverCount = act.chatted;
    }

    const effectiveProgress = Math.max(serverCount, Number(clientProgress) || 0);
    if (effectiveProgress < def.target) {
      res.status(400).json({ error: 'Mission requirements have not been met yet.' });
      return;
    }

    claimedSet.add(missionId);
    missionClaimTracker.set(key, claimedSet);

    const receipt = {
      uid: user.uid,
      day,
      missionId,
      coins: def.coins,
      xp: def.xp,
      issuedAt: Date.now(),
    };
    res.json({
      ...receipt,
      signature: signPayload(receipt),
    });
  });

  // Server-Validated Avatar Unlock
  app.post('/api/avatar/unlock', requireAuth, (req, res) => {
    const user = (req as express.Request & { user: { uid: string } }).user;
    const { itemId, currentCoins = 0, currentLevel = 1 } = req.body as {
      itemId?: string;
      currentCoins?: number;
      currentLevel?: number;
    };
    if (!itemId || !AVATAR_ITEM_COSTS[itemId]) {
      res.status(400).json({ error: 'Invalid avatar item.' });
      return;
    }
    const item = AVATAR_ITEM_COSTS[itemId];
    if (Number(currentLevel) < item.minLevel) {
      res.status(403).json({ error: `Requires Level ${item.minLevel} to unlock.` });
      return;
    }
    if (Number(currentCoins) < item.cost) {
      res.status(400).json({ error: 'Not enough VikkuCoins.' });
      return;
    }
    const receipt = {
      uid: user.uid,
      itemId,
      cost: item.cost,
      issuedAt: Date.now(),
    };
    res.json({ ...receipt, signature: signPayload(receipt) });
  });

  // Server-Validated Match Reward Verification
  app.post('/api/rewards/claim-match', requireAuth, (req, res) => {
    const user = (req as express.Request & { user: { uid: string } }).user;
    const { matchReceipt } = req.body as {
      matchReceipt?: ServerRoom['matchReceipt'];
    };
    if (!matchReceipt || !matchReceipt.matchId || !matchReceipt.signature) {
      res.status(400).json({ error: 'Missing match receipt.' });
      return;
    }

    const { signature, ...unsignedPayload } = matchReceipt;
    if (!verifySignature(unsignedPayload, signature) || !validIssuedMatches.has(matchReceipt.matchId)) {
      res.status(403).json({ error: 'Invalid or tampered match receipt.' });
      return;
    }

    const claimedUsers = claimedMatchReceipts.get(matchReceipt.matchId) || new Set<string>();
    if (claimedUsers.has(user.uid)) {
      res.status(409).json({ error: 'Match rewards already claimed.' });
      return;
    }

    const myResult = matchReceipt.results.find((r) => r.uid === user.uid);
    if (!myResult) {
      res.status(403).json({ error: 'User did not participate in this match.' });
      return;
    }

    claimedUsers.add(user.uid);
    claimedMatchReceipts.set(matchReceipt.matchId, claimedUsers);

    res.json({
      verified: true,
      xpEarned: myResult.xpEarned,
      coinsEarned: myResult.coinsEarned,
      isWinner: matchReceipt.winnerUid === user.uid,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    ws.on('message', async (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendWs(ws, { type: 'pong' });
        return;
      }

      if (msg.type === 'auth') {
        const token = String(msg.token || '');
        try {
          const decoded = await adminAuth.verifyIdToken(token);
          const uid = decoded.uid;
          wsToUid.set(ws, uid);

          const prev = onlineSessions.get(uid);
          const existingRoomId = prev?.roomId || null;
          onlineSessions.set(uid, {
            ws,
            uid,
            email: decoded.email || '',
            username: prev?.username || decoded.name || 'Player',
            vikkuId: prev?.vikkuId || '',
            roomId: existingRoomId,
          });

          sendWs(ws, { type: 'auth:ok', uid });
          sendWs(ws, { type: 'rooms:list', rooms: getPublicRoomsList() });

          // Presence snapshot
          const snap: Record<string, { online: boolean; roomId?: string; gameType?: string }> = {};
          onlineSessions.forEach((s, k) => {
            const r = s.roomId ? rooms.get(s.roomId) : undefined;
            snap[k] = { online: true, roomId: s.roomId || '', gameType: r?.gameType || '' };
          });
          sendWs(ws, { type: 'presence:snapshot', users: snap });
          broadcastPresence(uid);

          // Auto-rejoin room after temporary disconnect
          if (existingRoomId && rooms.has(existingRoomId)) {
            const room = rooms.get(existingRoomId)!;
            const p = room.players.get(uid);
            if (p) {
              if (p.disconnectTimer) clearTimeout(p.disconnectTimer);
              p.connected = true;
              sendWs(ws, { type: 'room:state', room: serializeRoomForPlayer(room, uid) });
              broadcastRoomState(room);
            }
          }
        } catch {
          sendWs(ws, { type: 'auth:error', message: 'Authentication failed.' });
        }
        return;
      }

      const uid = wsToUid.get(ws);
      if (!uid) return;
      const sess = onlineSessions.get(uid);
      if (!sess) return;

      // Update profile snapshot if supplied
      const playerInfo = msg.player as
        | { username?: string; vikkuId?: string; avatarConfig?: Record<string, string>; level?: number }
        | undefined;
      if (playerInfo?.username) sess.username = playerInfo.username;
      if (playerInfo?.vikkuId) sess.vikkuId = playerInfo.vikkuId;

      const handleJoinRoom = (room: ServerRoom, pInfo: NonNullable<typeof playerInfo>) => {
        // Leave old room if in another
        if (sess.roomId && sess.roomId !== room.roomId) {
          removePlayerFromRoom(sess.roomId, uid, true);
        }
        if (room.players.size >= room.maxPlayers && !room.players.has(uid)) {
          sendWs(ws, { type: 'room:error', message: 'Room is full.' });
          return;
        }
        const existingP = room.players.get(uid);
        if (existingP) {
          if (existingP.disconnectTimer) clearTimeout(existingP.disconnectTimer);
          existingP.connected = true;
          existingP.username = pInfo.username || existingP.username;
          existingP.avatarConfig = pInfo.avatarConfig || existingP.avatarConfig;
          existingP.level = pInfo.level || existingP.level;
        } else {
          if (room.status === 'PLAYING') {
            sendWs(ws, { type: 'room:error', message: 'Match already in progress.' });
            return;
          }
          room.players.set(uid, {
            uid,
            vikkuId: pInfo.vikkuId || sess.vikkuId || 'VP-000000',
            username: pInfo.username || sess.username,
            avatarConfig: pInfo.avatarConfig || {},
            level: pInfo.level || 1,
            ready: room.hostUid === uid,
            isHost: room.hostUid === uid,
            connected: true,
            score: 0,
            voiceJoined: false,
            micMuted: false,
            hostMuted: false,
          });
          addRoomChat(room, 'system', 'VikkuPlay', `${pInfo.username || sess.username} joined the room.`, 'system');
        }
        sess.roomId = room.roomId;
        broadcastRoomState(room);
        broadcastRoomsList();
        broadcastPresence(uid);
      };

      if (msg.type === 'room:create' && playerInfo) {
        const gameType = (['spy', 'draw', 'quiz', 'word', 'mini'].includes(String(msg.gameType))
          ? String(msg.gameType)
          : 'quiz') as GameType;
        const miniSubMode = (msg.miniSubMode === 'grid' ? 'grid' : 'reflex') as MiniSubMode;
        const roomId = generateRoomId();
        const maxPlayers = Math.max(2, Math.min(10, Number(msg.maxPlayers) || 8));
        const name = String(msg.name || `${playerInfo.username || 'Party'}'s Room`).slice(0, 36);
        const room: ServerRoom = {
          roomId,
          name,
          gameType,
          miniSubMode,
          isPrivate: Boolean(msg.isPrivate),
          maxPlayers,
          hostUid: uid,
          status: 'LOBBY',
          voiceLocked: false,
          players: new Map(),
          chat: [],
          timers: [],
        };
        rooms.set(roomId, room);
        handleJoinRoom(room, playerInfo);
        return;
      }

      if (msg.type === 'room:join' && playerInfo) {
        const roomId = String(msg.roomId || '').trim().toUpperCase();
        const room = rooms.get(roomId);
        if (!room) {
          sendWs(ws, { type: 'room:error', message: `Room "${roomId}" not found.` });
          return;
        }
        handleJoinRoom(room, playerInfo);
        return;
      }

      if (msg.type === 'room:quick_play' && playerInfo) {
        const gameType = (['spy', 'draw', 'quiz', 'word', 'mini'].includes(String(msg.gameType))
          ? String(msg.gameType)
          : 'quiz') as GameType;
        let found: ServerRoom | undefined;
        rooms.forEach((r) => {
          if (!found && !r.isPrivate && r.gameType === gameType && r.status === 'LOBBY' && r.players.size < r.maxPlayers) {
            found = r;
          }
        });
        if (!found) {
          const roomId = generateRoomId();
          found = {
            roomId,
            name: `${gameType.toUpperCase()} Party Lounge`,
            gameType,
            miniSubMode: 'reflex',
            isPrivate: false,
            maxPlayers: 8,
            hostUid: uid,
            status: 'LOBBY',
            voiceLocked: false,
            players: new Map(),
            chat: [],
            timers: [],
          };
          rooms.set(roomId, found);
        }
        handleJoinRoom(found, playerInfo);
        return;
      }

      if (msg.type === 'room:invite_friend') {
        const toUid = String(msg.toUid || '');
        const room = sess.roomId ? rooms.get(sess.roomId) : undefined;
        if (!room || !toUid) return;
        const targetSess = onlineSessions.get(toUid);
        if (targetSess) {
          sendWs(targetSess.ws, {
            type: 'room:invite',
            fromUid: uid,
            fromUsername: sess.username,
            roomId: room.roomId,
            gameType: room.gameType,
            roomName: room.name,
          });
        }
        return;
      }

      // All remaining actions require being inside a room
      const room = sess.roomId ? rooms.get(sess.roomId) : undefined;
      if (!room) return;
      const me = room.players.get(uid);
      if (!me) return;

      if (msg.type === 'room:leave') {
        removePlayerFromRoom(room.roomId, uid, true);
        return;
      }

      if (msg.type === 'room:ready') {
        if (room.status !== 'LOBBY') return;
        me.ready = !me.ready;
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'room:settings' && me.isHost && room.status === 'LOBBY') {
        if (['spy', 'draw', 'quiz', 'word', 'mini'].includes(String(msg.gameType))) {
          room.gameType = String(msg.gameType) as GameType;
        }
        if (msg.miniSubMode === 'reflex' || msg.miniSubMode === 'grid') {
          room.miniSubMode = msg.miniSubMode;
        }
        if (typeof msg.isPrivate === 'boolean') room.isPrivate = msg.isPrivate;
        if (typeof msg.voiceLocked === 'boolean') room.voiceLocked = msg.voiceLocked;
        broadcastRoomState(room);
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'room:kick' && me.isHost) {
        const targetUid = String(msg.targetUid || '');
        if (targetUid && targetUid !== uid && room.players.has(targetUid)) {
          const targetSess = onlineSessions.get(targetUid);
          removePlayerFromRoom(room.roomId, targetUid, true);
          if (targetSess) {
            sendWs(targetSess.ws, { type: 'room:closed', reason: 'Removed from room by host.' });
          }
        }
        return;
      }

      if (msg.type === 'room:mute_voice' && me.isHost) {
        const targetUid = String(msg.targetUid || '');
        const target = room.players.get(targetUid);
        if (target && targetUid !== uid) {
          target.hostMuted = !target.hostMuted;
          if (target.hostMuted) target.micMuted = true;
          broadcastRoomState(room);
        }
        return;
      }

      if (msg.type === 'room:start' && me.isHost && room.status === 'LOBBY') {
        if ((room.gameType === 'spy' || room.gameType === 'draw') && room.players.size < 2) {
          sendWs(ws, {
            type: 'room:error',
            message: `${room.gameType === 'spy' ? "Who's the Spy" : 'Draw & Guess'} requires at least 2 players in the room. Invite a friend or open another browser tab!`,
          });
          return;
        }
        const unready = Array.from(room.players.values()).filter((p) => !p.isHost && !p.ready);
        if (unready.length > 0) {
          sendWs(ws, { type: 'room:error', message: 'Waiting for all players to mark Ready.' });
          return;
        }
        room.status = 'COUNTDOWN';
        room.countdownEndAt = Date.now() + 3000;
        broadcastRoomState(room);
        broadcastRoomsList();
        room.timers.push(setTimeout(() => startMatchEngine(room), 3000));
        return;
      }

      if (msg.type === 'room:rematch' && me.isHost && room.status === 'RESULTS') {
        clearRoomTimers(room);
        room.status = 'LOBBY';
        room.spy = undefined;
        room.draw = undefined;
        room.quiz = undefined;
        room.word = undefined;
        room.mini = undefined;
        room.matchReceipt = undefined;
        room.players.forEach((p) => {
          p.score = 0;
          p.ready = p.isHost;
        });
        addRoomChat(room, 'system', 'VikkuPlay', 'Room reset for a rematch!', 'system');
        broadcastRoomState(room);
        broadcastRoomsList();
        return;
      }

      if (msg.type === 'room:chat') {
        const text = String(msg.text || '').trim().slice(0, 240);
        if (!text) return;
        recordUserActivity(uid, 'chatted');

        // Draw & Guess interception!
        if (room.status === 'PLAYING' && room.gameType === 'draw' && room.draw?.phase === 'DRAWING') {
          const d = room.draw;
          if (uid === d.drawerUid) {
            sendWs(ws, { type: 'room:error', message: 'The drawer cannot type guesses!' });
            return;
          }
          if (d.guessedUids.includes(uid)) {
            addRoomChat(room, uid, me.username, text, 'chat');
            broadcastRoomState(room);
            return;
          }
          if (text.toLowerCase() === d.secretWord.toLowerCase()) {
            d.guessedUids.push(uid);
            const remainingSec = Math.max(0, Math.floor((d.timerEndAt - Date.now()) / 1000));
            const guesserPts = 110 + remainingSec * 2;
            me.score += guesserPts;
            const drawer = room.players.get(d.drawerUid);
            if (drawer) drawer.score += 55;
            addRoomChat(room, uid, me.username, `guessed the word! (+${guesserPts} pts)`, 'guess_correct');

            const nonDrawers = Array.from(room.players.keys()).filter((id) => id !== d.drawerUid);
            if (nonDrawers.every((id) => d.guessedUids.includes(id))) {
              endDrawRound(room);
            } else {
              broadcastRoomState(room);
            }
            return;
          }
        }

        addRoomChat(room, uid, me.username, text, 'chat');
        broadcastRoomState(room);
        return;
      }

      // --- Voice Chat Signaling ---
      if (msg.type === 'voice:join') {
        if (room.voiceLocked && !me.isHost) {
          sendWs(ws, { type: 'room:error', message: 'Host has locked voice chat.' });
          return;
        }
        me.voiceJoined = true;
        me.micMuted = me.hostMuted;
        room.players.forEach((p) => {
          if (p.uid !== uid) {
            const pSess = onlineSessions.get(p.uid);
            sendWs(pSess?.ws, { type: 'voice:peer_joined', uid });
          }
        });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'voice:leave') {
        me.voiceJoined = false;
        room.players.forEach((p) => {
          if (p.uid !== uid) {
            const pSess = onlineSessions.get(p.uid);
            sendWs(pSess?.ws, { type: 'voice:peer_left', uid });
          }
        });
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'voice:mic_mute') {
        me.micMuted = me.hostMuted ? true : Boolean(msg.muted);
        broadcastRoomState(room);
        return;
      }

      if (msg.type === 'webrtc:signal') {
        const toUid = String(msg.toUid || '');
        if (!toUid || !room.players.has(toUid)) return;
        const targetSess = onlineSessions.get(toUid);
        sendWs(targetSess?.ws, {
          type: 'webrtc:signal',
          fromUid: uid,
          kind: msg.kind,
          payload: msg.payload,
        });
        return;
      }

      // --- Game Action Handlers ---
      if (room.status !== 'PLAYING') return;

      // 1. SPY ACTIONS
      if (room.gameType === 'spy' && room.spy) {
        const s = room.spy;
        if (msg.type === 'spy:clue' && s.phase === 'CLUE_ROUND') {
          const activeUid = s.turnOrder[s.activeTurnIndex];
          if (activeUid !== uid) return;
          const clue = String(msg.clue || '').trim().slice(0, 60);
          if (!clue) return;
          s.clues.push({ uid, username: me.username, text: clue, round: s.round });
          addRoomChat(room, uid, me.username, `Clue: "${clue}"`, 'clue');
          advanceSpyTurn(room);
        } else if (msg.type === 'spy:vote' && s.phase === 'VOTING') {
          const targetUid = String(msg.targetUid || '');
          if (s.eliminatedUids.includes(uid) || s.eliminatedUids.includes(targetUid)) return;
          if (!room.players.has(targetUid)) return;
          s.votes[uid] = targetUid;
          const alive = Array.from(room.players.keys()).filter((id) => !s.eliminatedUids.includes(id));
          if (alive.every((id) => Boolean(s.votes[id]))) {
            tallySpyVotes(room);
          } else {
            broadcastRoomState(room);
          }
        }
        return;
      }

      // 2. DRAW ACTIONS
      if (room.gameType === 'draw' && room.draw) {
        const d = room.draw;
        if (msg.type === 'draw:pick_word' && d.phase === 'WORD_CHOICE' && uid === d.drawerUid) {
          const word = String(msg.word || '');
          if (d.wordChoices.includes(word)) {
            selectDrawWord(room, word);
          }
        } else if (msg.type === 'draw:stroke' && d.phase === 'DRAWING' && uid === d.drawerUid) {
          const stroke = msg.stroke as ServerRoom['draw'] extends infer D
            ? D extends { strokes: (infer S)[] }
              ? S
              : never
            : never;
          if (stroke && Array.isArray(stroke.points) && stroke.points.length > 0) {
            d.strokes.push({
              id: String(stroke.id || Date.now()),
              points: stroke.points.slice(0, 400),
              color: String(stroke.color || '#FFFFFF').slice(0, 16),
              size: Math.max(2, Math.min(32, Number(stroke.size) || 4)),
              tool: stroke.tool === 'eraser' ? 'eraser' : 'pen',
            });
            if (d.strokes.length > 500) d.strokes.shift();
            broadcastRoomState(room);
          }
        } else if (msg.type === 'draw:undo' && d.phase === 'DRAWING' && uid === d.drawerUid) {
          d.strokes.pop();
          broadcastRoomState(room);
        } else if (msg.type === 'draw:clear' && d.phase === 'DRAWING' && uid === d.drawerUid) {
          d.strokes = [];
          broadcastRoomState(room);
        }
        return;
      }

      // 3. QUIZ ACTIONS
      if (room.gameType === 'quiz' && room.quiz) {
        const qz = room.quiz;
        if (msg.type === 'quiz:answer' && qz.phase === 'QUESTION') {
          if (qz.answers[uid]) return;
          const idx = Number(msg.index);
          if (!Number.isInteger(idx) || idx < 0 || idx > 3) return;
          qz.answers[uid] = { index: idx, at: Date.now() };
          if (Array.from(room.players.keys()).every((id) => Boolean(qz.answers[id]))) {
            revealQuizQuestion(room);
          } else {
            broadcastRoomState(room);
          }
        }
        return;
      }

      // 4. WORD CHALLENGE ACTIONS
      if (room.gameType === 'word' && room.word) {
        const w = room.word;
        if (msg.type === 'word:submit' && w.phase === 'ACTIVE') {
          const rawWord = String(msg.word || '').trim().toLowerCase();
          if (!rawWord) return;
          if (w.challengeType === 'scramble') {
            if (w.solvedUids.includes(uid)) return;
            if (rawWord === w.targetWord.toLowerCase()) {
              w.solvedUids.push(uid);
              const bonus = Math.max(0, Math.floor((w.timerEndAt - Date.now()) / 1000)) * 5;
              const pts = 120 + bonus;
              me.score += pts;
              w.validWordsFound.push({ uid, username: me.username, word: rawWord.toUpperCase(), points: pts });
              if (Array.from(room.players.keys()).every((id) => w.solvedUids.includes(id))) {
                endWordRound(room);
              } else {
                broadcastRoomState(room);
              }
            } else {
              sendWs(ws, { type: 'room:error', message: `"${rawWord.toUpperCase()}" is not the scrambled word.` });
            }
          } else {
            // Category blitz
            const alreadyUsed = w.validWordsFound.some((x) => x.word.toLowerCase() === rawWord);
            if (alreadyUsed) {
              sendWs(ws, { type: 'room:error', message: `"${rawWord.toUpperCase()}" was already claimed!` });
              return;
            }
            if (w.validWords.includes(rawWord)) {
              const pts = 70 + rawWord.length * 8;
              me.score += pts;
              w.validWordsFound.push({ uid, username: me.username, word: rawWord.toUpperCase(), points: pts });
              broadcastRoomState(room);
            } else {
              sendWs(ws, { type: 'room:error', message: `"${rawWord.toUpperCase()}" wasn't recognized for ${w.prompt}.` });
            }
          }
        }
        return;
      }

      // 5. MINI GAMES ACTIONS
      if (room.gameType === 'mini' && room.mini) {
        const m = room.mini;
        if (m.subMode === 'reflex' && msg.type === 'mini:reflex_tap' && m.phase === 'PLAYING') {
          if (m.reflexWinnerUid) return;
          const choice = String(msg.label || '').toUpperCase();
          if (choice === m.reflexTargetColor) {
            m.reflexWinnerUid = uid;
            me.score += 150;
            addRoomChat(room, uid, me.username, `snapped ${choice} fastest! (+150 pts)`, 'guess_correct');
            endReflexRound(room);
          } else {
            me.score = Math.max(0, me.score - 25);
            sendWs(ws, { type: 'room:error', message: `Wrong color! Match the INK COLOR (${m.reflexTargetColor}). -25 pts` });
            broadcastRoomState(room);
          }
        } else if (m.subMode === 'grid' && msg.type === 'mini:grid_place' && m.phase === 'PLAYING') {
          const activeUid = m.gridOrder[m.gridTurnIndex];
          if (activeUid !== uid) return;
          const cell = Number(msg.cell);
          if (!Number.isInteger(cell) || cell < 0 || cell >= 16 || m.gridBoard[cell] !== null) return;
          m.gridBoard[cell] = uid;
          me.score += 30;
          const win = checkGridWinner(m.gridBoard);
          if (win) {
            clearRoomTimers(room);
            m.gridWinningLine = win.line;
            me.score += 200;
            m.phase = 'MATCH_OVER';
            finishMatch(room, uid);
            return;
          }
          if (m.gridBoard.every((c) => c !== null)) {
            clearRoomTimers(room);
            m.phase = 'MATCH_OVER';
            finishMatch(room);
            return;
          }
          clearRoomTimers(room);
          m.gridTurnIndex = (m.gridTurnIndex + 1) % Math.max(1, m.gridOrder.length);
          m.timerEndAt = Date.now() + 20000;
          broadcastRoomState(room);
          room.timers.push(setTimeout(() => advanceGridTurnOnTimeout(room), 20000));
        }
      }
    });

    ws.on('close', () => {
      const uid = wsToUid.get(ws);
      wsToUid.delete(ws);
      if (!uid) return;
      const currentSess = onlineSessions.get(uid);
      if (currentSess && currentSess.ws === ws) {
        const roomId = currentSess.roomId;
        onlineSessions.delete(uid);
        broadcastPresence(uid);
        if (roomId) {
          removePlayerFromRoom(roomId, uid, false);
        }
      }
    });
  });

  function removePlayerFromRoom(roomId: string, uid: string, immediate: boolean) {
    const room = rooms.get(roomId);
    if (!room) return;
    const player = room.players.get(uid);
    if (!player) return;

    const sess = onlineSessions.get(uid);
    if (sess && sess.roomId === roomId) {
      sess.roomId = null;
      broadcastPresence(uid);
    }

    const finalizeRemoval = () => {
      if (!rooms.has(roomId)) return;
      room.players.delete(uid);
      if (player.voiceJoined) {
        room.players.forEach((p) => {
          const pSess = onlineSessions.get(p.uid);
          sendWs(pSess?.ws, { type: 'voice:peer_left', uid });
        });
      }
      if (room.players.size === 0) {
        clearRoomTimers(room);
        rooms.delete(roomId);
        broadcastRoomsList();
        return;
      }
      if (room.hostUid === uid) {
        const nextHost = Array.from(room.players.values()).find((p) => p.connected) || Array.from(room.players.values())[0];
        if (nextHost) {
          room.hostUid = nextHost.uid;
          nextHost.isHost = true;
          nextHost.ready = true;
          addRoomChat(room, 'system', 'VikkuPlay', `${nextHost.username} is now the room host.`, 'system');
        }
      }
      addRoomChat(room, 'system', 'VikkuPlay', `${player.username} left the room.`, 'system');
      broadcastRoomState(room);
      broadcastRoomsList();
    };

    if (immediate) {
      if (player.disconnectTimer) clearTimeout(player.disconnectTimer);
      finalizeRemoval();
    } else {
      player.connected = false;
      broadcastRoomState(room);
      player.disconnectTimer = setTimeout(() => {
        if (!player.connected) finalizeRemoval();
      }, 25000);
    }
  }

  // Vite dev middleware or static production serving
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VikkuPlay server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VikkuPlay server:', err);
  process.exit(1);
});
