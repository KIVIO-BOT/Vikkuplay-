export type GameType = 'spy' | 'draw' | 'quiz' | 'word' | 'mini';
export type MiniGameSubMode = 'reflex' | 'grid';
export type NavTab = 'home' | 'games' | 'friends' | 'messages' | 'profile';

export interface AvatarConfig {
  hairStyle: string;
  outfit: string;
  accessory: string;
  skinColor: string;
  hairColor: string;
  outfitColor: string;
  bgColor: string;
  frame: string;
}

export interface PrivacySettings {
  showLastSeen: 'everyone' | 'friends' | 'nobody';
  allowInvites: 'everyone' | 'friends' | 'nobody';
}

export interface UserProfile {
  uid: string;
  vikkuId: string;
  username: string;
  usernameLower: string;
  bio?: string;
  photoURL?: string;
  avatarConfig: AvatarConfig;
  level: number;
  xp: number;
  weeklyXp: number;
  coins: number;
  gamesPlayed: number;
  wins: number;
  streakDays: number;
  unlockedItems: string[];
  achievements: string[];
  privacy: PrivacySettings;
  online: boolean;
  lastSeen: unknown;
  currentRoomId?: string;
  currentGame?: string;
  isSuspended: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MissionProgress {
  progress: number;
  claimed: boolean;
  day: string;
}

export interface UserPrivateAccount {
  uid: string;
  email: string;
  blockedUsers: string[];
  mutedUsers: string[];
  lastDailyClaimDay: string;
  dailyMissions: Record<string, MissionProgress>;
  updatedAt: unknown;
}

export interface FriendRequest {
  id: string;
  fromUid: string;
  toUid: string;
  fromUsername: string;
  fromVikkuId: string;
  toUsername: string;
  status: 'pending' | 'accepted' | 'rejected';
  createdAt: unknown;
  updatedAt: unknown;
}

export interface FriendEdge {
  friendUid: string;
  username: string;
  vikkuId: string;
  addedAt: unknown;
}

export interface DirectMessage {
  id: string;
  senderUid: string;
  recipientUid: string;
  senderUsername: string;
  participants: string[];
  text: string;
  read: boolean;
  createdAt: unknown;
}

export interface NotificationItem {
  id: string;
  toUid: string;
  fromUid: string;
  fromUsername?: string;
  type: 'friend_request' | 'room_invite' | 'message' | 'game_result' | 'daily_reward';
  title: string;
  body: string;
  roomId?: string;
  read: boolean;
  createdAt: unknown;
}

export interface MatchParticipantResult {
  uid: string;
  username: string;
  score: number;
  rank: number;
  xpEarned: number;
  coinsEarned: number;
}

export interface MatchRecord {
  id: string;
  roomId: string;
  gameType: GameType;
  winnerUid: string;
  winnerUsername: string;
  participantUids: string[];
  results: MatchParticipantResult[];
  createdBy: string;
  playedAt: unknown;
}

export interface UserReport {
  id: string;
  reporterUid: string;
  targetUid: string;
  targetUsername?: string;
  reason: string;
  details?: string;
  roomId?: string;
  status: 'open' | 'reviewed' | 'resolved';
  createdAt: unknown;
}

// --- Real-Time Multiplayer Room & Game Types ---

export interface RoomPlayer {
  uid: string;
  vikkuId: string;
  username: string;
  avatarConfig: AvatarConfig;
  level: number;
  ready: boolean;
  isHost: boolean;
  connected: boolean;
  score: number;
  voiceJoined: boolean;
  micMuted: boolean;
  hostMuted: boolean;
}

export interface RoomChatMessage {
  id: string;
  uid: string;
  username: string;
  text: string;
  kind: 'chat' | 'system' | 'guess_correct' | 'clue';
  timestamp: number;
}

export interface DrawStroke {
  id: string;
  points: { x: number; y: number }[];
  color: string;
  size: number;
  tool: 'pen' | 'eraser';
}

export interface SpyGameState {
  phase: 'ROLE_REVEAL' | 'CLUE_ROUND' | 'VOTING' | 'ROUND_RESULT' | 'MATCH_OVER';
  round: number;
  maxRounds: number;
  timerEndAt: number;
  myRole?: 'civilian' | 'spy';
  myWord?: string;
  turnOrder: string[];
  activeTurnUid: string | null;
  clues: { uid: string; username: string; text: string; round: number }[];
  votes: Record<string, string>; // voterUid -> targetUid
  eliminatedUids: string[];
  lastEliminatedUid?: string | null;
  lastEliminatedRole?: 'civilian' | 'spy' | null;
  winnerSide?: 'civilians' | 'spy' | null;
  revealedWords?: { civilian: string; spy: string };
}

export interface DrawGameState {
  phase: 'WORD_CHOICE' | 'DRAWING' | 'ROUND_END' | 'MATCH_OVER';
  round: number;
  maxRounds: number;
  drawerUid: string;
  wordChoices?: string[];
  maskedWord: string;
  secretWord?: string;
  timerEndAt: number;
  strokes: DrawStroke[];
  guessedUids: string[];
}

export interface QuizGameState {
  phase: 'QUESTION' | 'REVEAL' | 'MATCH_OVER';
  questionIndex: number;
  totalQuestions: number;
  category: string;
  question: string;
  options: string[];
  timerEndAt: number;
  answeredUids: string[];
  correctIndex?: number;
  myAnswerIndex?: number;
  roundDeltas?: Record<string, number>;
}

export interface WordGameState {
  phase: 'ACTIVE' | 'ROUND_END' | 'MATCH_OVER';
  round: number;
  maxRounds: number;
  challengeType: 'scramble' | 'category';
  prompt: string;
  scrambledLetters: string[];
  hint: string;
  activeTurnUid: string | null;
  timerEndAt: number;
  solvedUids: string[];
  validWordsFound: { uid: string; username: string; word: string; points: number }[];
  revealedWord?: string;
}

export interface MiniGameState {
  subMode: MiniGameSubMode;
  phase: 'READY' | 'PLAYING' | 'ROUND_END' | 'MATCH_OVER';
  round: number;
  maxRounds: number;
  timerEndAt: number;
  // Reflex mode
  reflexWord?: string;
  reflexInkColor?: string;
  reflexTargetColor?: string;
  reflexOptions?: { label: string; color: string }[];
  reflexWinnerUid?: string | null;
  // Grid 4x4 mode
  gridBoard?: (string | null)[]; // 16 cells storing uid
  gridTurnUid?: string | null;
  gridWinningLine?: number[] | null;
}

export type ActiveGameState =
  | { type: 'spy'; data: SpyGameState }
  | { type: 'draw'; data: DrawGameState }
  | { type: 'quiz'; data: QuizGameState }
  | { type: 'word'; data: WordGameState }
  | { type: 'mini'; data: MiniGameState };

export interface RoomState {
  roomId: string;
  name: string;
  gameType: GameType;
  miniSubMode: MiniGameSubMode;
  isPrivate: boolean;
  maxPlayers: number;
  hostUid: string;
  status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'RESULTS';
  countdownEndAt?: number;
  voiceLocked: boolean;
  players: RoomPlayer[];
  chat: RoomChatMessage[];
  game: ActiveGameState | null;
  results?: MatchParticipantResult[];
  matchReceipt?: {
    matchId: string;
    roomId: string;
    gameType: GameType;
    winnerUid: string;
    results: MatchParticipantResult[];
    issuedAt: number;
    signature: string;
  };
}

export interface PublicRoomSummary {
  roomId: string;
  name: string;
  gameType: GameType;
  hostUsername: string;
  playerCount: number;
  maxPlayers: number;
  status: 'LOBBY' | 'COUNTDOWN' | 'PLAYING' | 'RESULTS';
}

export interface GameCatalogEntry {
  id: GameType;
  title: string;
  subtitle: string;
  playersLabel: string;
  durationLabel: string;
  accentColor: string;
  thumbnail: string;
  trending?: boolean;
  recommended?: boolean;
  instructions: string[];
}
