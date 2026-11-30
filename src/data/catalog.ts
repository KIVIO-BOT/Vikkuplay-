import { AvatarConfig, GameCatalogEntry } from '../types/vikku';

export const GAMES_CATALOG: GameCatalogEntry[] = [
  {
    id: 'spy',
    title: "Who's the Spy",
    subtitle: 'Social deduction · Secret words & voting',
    playersLabel: '2–8 players',
    durationLabel: '5–8 min',
    accentColor: '#EC4899',
    thumbnail: '/src/assets/images/game_whos_the_spy_1796051489523.jpg',
    trending: true,
    recommended: true,
    instructions: [
      'Each player receives a secret word. Most players are Civilians with the same word; one player is the Spy with a closely related decoy word.',
      'During Clue Rounds, take turns giving a brief clue about your word without revealing it directly.',
      'Discuss over voice or text chat, then vote to eliminate who you suspect is the Spy.',
      'Civilians win if the Spy is voted out; the Spy wins if they survive to the end!'
    ]
  },
  {
    id: 'draw',
    title: 'Draw & Guess',
    subtitle: 'Real-time canvas sketching & fast guesses',
    playersLabel: '2–8 players',
    durationLabel: '4–6 min',
    accentColor: '#7C3AED',
    thumbnail: '/src/assets/images/game_draw_and_guess_1796051490079.jpg',
    trending: true,
    recommended: true,
    instructions: [
      'Players take turns as the Artist, choosing 1 of 3 secret words to illustrate.',
      'Draw on the synchronized canvas using colors, brush sizes, and eraser tools.',
      'Everyone else races to type the correct word in the guess chat before the timer hits zero.',
      'Faster correct guesses earn bonus points for both the guesser and the Artist!'
    ]
  },
  {
    id: 'quiz',
    title: 'Quick Quiz',
    subtitle: 'Live trivia showdown · Speed bonus scoring',
    playersLabel: '1–10 players',
    durationLabel: '3–5 min',
    accentColor: '#3B82F6',
    thumbnail: '/src/assets/images/game_quick_quiz_1796051489763.jpg',
    recommended: true,
    instructions: [
      'All players in the room answer the same multiple-choice trivia question simultaneously.',
      'You have 15 seconds per question—faster correct answers earn higher speed bonuses.',
      'After each question, the server reveals the answer and updates the live standings.',
      'Top scorer after 6 questions claims the trophy and bonus VikkuCoins!'
    ]
  },
  {
    id: 'word',
    title: 'Word Challenge',
    subtitle: 'Scramble blitz & category word duels',
    playersLabel: '1–8 players',
    durationLabel: '4–6 min',
    accentColor: '#8B5CF6',
    thumbnail: '/src/assets/images/game_word_challenge_1796051491161.jpg',
    trending: true,
    instructions: [
      'Alternate between Word Scramble rounds and Category Blitz rounds.',
      'Tap the interactive letter tiles or type directly to assemble valid words before time expires.',
      'Solved words award base points plus a speed multiplier.',
      'Consistency across all 5 rounds determines the Wordsmith champion.'
    ]
  },
  {
    id: 'mini',
    title: 'Mini Games',
    subtitle: 'Color Reflex Rush & 4x4 Tactical Grid Duel',
    playersLabel: '1–8 players',
    durationLabel: '2–4 min',
    accentColor: '#06B6D4',
    thumbnail: '/src/assets/images/game_mini_arcade_1796051491218.jpg',
    recommended: true,
    instructions: [
      'Choose between two fast-paced party mini-games in the room lobby.',
      'Color Reflex Rush: Read the instruction carefully (match ink color vs word!) and tap fastest to win the round.',
      '4x4 Grid Duel: Take turns placing your team emblem on a 4x4 tactical board to connect 3 in a row.'
    ]
  }
];

export const HERO_BANNER_IMAGE = '/src/assets/images/vikkuplay_hero_party_1796051488876.jpg';

export interface AvatarCatalogItem {
  id: string;
  category: 'hairStyle' | 'outfit' | 'accessory' | 'frame';
  name: string;
  cost: number;
  minLevel: number;
}

export const AVATAR_CATALOG: AvatarCatalogItem[] = [
  // Hairstyles
  { id: 'hair_sleek', category: 'hairStyle', name: 'Sleek Crop', cost: 0, minLevel: 1 },
  { id: 'hair_spiky', category: 'hairStyle', name: 'Arcade Spikes', cost: 0, minLevel: 1 },
  { id: 'hair_bob', category: 'hairStyle', name: 'Studio Bob', cost: 0, minLevel: 1 },
  { id: 'hair_wave', category: 'hairStyle', name: 'Swept Wave', cost: 80, minLevel: 1 },
  { id: 'hair_ponytail', category: 'hairStyle', name: 'High Ponytail', cost: 120, minLevel: 2 },
  { id: 'hair_mohawk', category: 'hairStyle', name: 'Cyber Crest', cost: 180, minLevel: 3 },
  { id: 'hair_curls', category: 'hairStyle', name: 'Cloud Curls', cost: 150, minLevel: 2 },

  // Outfits
  { id: 'outfit_hoodie', category: 'outfit', name: 'Arena Hoodie', cost: 0, minLevel: 1 },
  { id: 'outfit_jacket', category: 'outfit', name: 'Bomber Jacket', cost: 0, minLevel: 1 },
  { id: 'outfit_jersey', category: 'outfit', name: 'Esports Jersey', cost: 100, minLevel: 1 },
  { id: 'outfit_blazer', category: 'outfit', name: 'Host Blazer', cost: 200, minLevel: 3 },
  { id: 'outfit_mech', category: 'outfit', name: 'Vanguard Armor', cost: 350, minLevel: 5 },

  // Accessories
  { id: 'acc_none', category: 'accessory', name: 'None', cost: 0, minLevel: 1 },
  { id: 'acc_headphones', category: 'accessory', name: 'Pro Headset', cost: 0, minLevel: 1 },
  { id: 'acc_shades', category: 'accessory', name: 'Prism Shades', cost: 90, minLevel: 1 },
  { id: 'acc_visor', category: 'accessory', name: 'Holo Visor', cost: 160, minLevel: 2 },
  { id: 'acc_cat_ears', category: 'accessory', name: 'Neon Ears', cost: 220, minLevel: 3 },
  { id: 'acc_crown', category: 'accessory', name: 'Champion Crown', cost: 500, minLevel: 5 },

  // Frames
  { id: 'frame_slate', category: 'frame', name: 'Obsidian Ring', cost: 0, minLevel: 1 },
  { id: 'frame_violet', category: 'frame', name: 'Violet Pulse', cost: 0, minLevel: 1 },
  { id: 'frame_cyber', category: 'frame', name: 'Cyber Blue', cost: 120, minLevel: 2 },
  { id: 'frame_rose', category: 'frame', name: 'Rose Flare', cost: 180, minLevel: 3 },
  { id: 'frame_gold', category: 'frame', name: 'Royal Gold', cost: 400, minLevel: 5 }
];

export const DEFAULT_AVATAR_CONFIG: AvatarConfig = {
  hairStyle: 'hair_sleek',
  outfit: 'outfit_hoodie',
  accessory: 'acc_headphones',
  skinColor: '#F3C6A5',
  hairColor: '#1E1B4B',
  outfitColor: '#7C3AED',
  bgColor: '#1E293B',
  frame: 'frame_violet'
};

export const AVATAR_SWATCHES = {
  skin: ['#FDE2CE', '#F3C6A5', '#D99B72', '#B5734A', '#7A4928', '#4E2E1A'],
  hair: ['#1E1B4B', '#0F172A', '#7C3AED', '#EC4899', '#3B82F6', '#F59E0B', '#E2E8F0', '#991B1B'],
  outfit: ['#7C3AED', '#3B82F6', '#EC4899', '#10B981', '#F59E0B', '#334155', '#E11D48'],
  bg: ['#1E293B', '#1E1B4B', '#311042', '#0F2942', '#1B2E28', '#2D1A2B']
};

export const DAILY_REWARDS_SCHEDULE = [
  { day: 1, coins: 50, xp: 40 },
  { day: 2, coins: 75, xp: 60 },
  { day: 3, coins: 100, xp: 80 },
  { day: 4, coins: 130, xp: 100 },
  { day: 5, coins: 175, xp: 130 },
  { day: 6, coins: 220, xp: 160 },
  { day: 7, coins: 350, xp: 250 }
];

export interface MissionDef {
  id: string;
  title: string;
  target: number;
  coins: number;
  xp: number;
}

export const DAILY_MISSIONS_DEF: MissionDef[] = [
  { id: 'play_match', title: 'Play 1 multiplayer match', target: 1, coins: 60, xp: 50 },
  { id: 'win_match', title: 'Win 1 party game', target: 1, coins: 100, xp: 90 },
  { id: 'social_chat', title: 'Send a message in room or friend chat', target: 1, coins: 40, xp: 35 }
];

export const ACHIEVEMENTS_DEF: Record<string, { title: string; description: string }> = {
  first_steps: { title: 'Party Starter', description: 'Join VikkuPlay and create your profile' },
  first_win: { title: 'First Trophy', description: 'Win your first multiplayer match' },
  five_wins: { title: 'Party Legend', description: 'Reach 5 total multiplayer victories' },
  collector: { title: 'Style Icon', description: 'Unlock an item in the Avatar Studio' },
  streak_3: { title: 'Dedicated Player', description: 'Reach a 3-day login streak' }
};

export function xpNeededForLevel(level: number): number {
  return Math.max(100, level * 150);
}

export function computeLevelAndRemainder(totalXp: number): { level: number; currentLevelXp: number; nextLevelXp: number } {
  let level = 1;
  let remaining = Math.max(0, totalXp);
  while (remaining >= xpNeededForLevel(level) && level < 500) {
    remaining -= xpNeededForLevel(level);
    level++;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: xpNeededForLevel(level)
  };
}

export const QUICK_EMOJIS = ['🎉', '😂', '🔥', '👏', '😮', '🤔', '💜', '🏆', '🎨', '🕵️'];
