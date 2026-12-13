import type { GameId, LeaderboardEntry } from './types';

export type WhackTargetType = 'santaBot' | 'goldGift' | 'snowBot' | 'glitchBomb';
export type SlashOrbType = 'codeChip' | 'xmasStar' | 'giftDrone' | 'virusBomb';

export function calculateWhackPoints(targetType: WhackTargetType, combo: number): number {
  if (targetType === 'glitchBomb') {
    return -150;
  }
  const baseMap: Record<Exclude<WhackTargetType, 'glitchBomb'>, number> = {
    santaBot: 100,
    snowBot: 180,
    goldGift: 260,
  };
  const multiplier = Math.min(3, 1 + Math.floor(Math.max(0, combo) / 4) * 0.5);
  return Math.round(baseMap[targetType] * multiplier);
}

export function calculateSlashPoints(
  orbType: SlashOrbType,
  combo: number,
  overdriveActive: boolean
): number {
  if (orbType === 'virusBomb') {
    return -200;
  }
  const baseMap: Record<Exclude<SlashOrbType, 'virusBomb'>, number> = {
    codeChip: 120,
    giftDrone: 200,
    xmasStar: 280,
  };
  const comboMult = Math.min(4, 1 + Math.floor(Math.max(0, combo) / 3) * 0.5);
  const overdriveMult = overdriveActive ? 2 : 1;
  return Math.round(baseMap[orbType] * comboMult * overdriveMult);
}

export function computeStarRating(gameId: GameId, score: number): 1 | 2 | 3 {
  const thresholds: Record<GameId, [number, number]> = {
    whack: [1400, 2600],
    klotski: [1500, 2200],
    slash: [1800, 3400],
  };
  const [twoStar, threeStar] = thresholds[gameId];
  if (score >= threeStar) return 3;
  if (score >= twoStar) return 2;
  return 1;
}

export interface WhackDifficultyParams {
  spawnIntervalSec: number;
  maxActive: number;
  stayDurationSec: number;
  bombChance: number;
}

/**
 * Multi-knob progressive difficulty ramp for Whack-a-Bot (gentle opening 12s for toddlers).
 */
export function getWhackDifficultyParams(
  elapsedSec: number,
  totalDurationSec = 45
): WhackDifficultyParams {
  const progress = Math.max(0, Math.min(1, elapsedSec / Math.max(1, totalDurationSec)));
  const spawnIntervalSec = 1.25 - progress * 0.58; // 1.25s -> 0.67s
  const maxActive = progress < 0.25 ? 2 : progress < 0.65 ? 3 : 4;
  const stayDurationSec = 2.4 - progress * 0.9; // 2.4s -> 1.5s
  const bombChance = progress < 0.2 ? 0.08 : 0.14 + progress * 0.12;
  return {
    spawnIntervalSec: Number(spawnIntervalSec.toFixed(2)),
    maxActive,
    stayDurationSec: Number(stayDurationSec.toFixed(2)),
    bombChance: Number(bombChance.toFixed(2)),
  };
}

export interface SlashDifficultyParams {
  spawnIntervalSec: number;
  waveCount: number;
  speedMultiplier: number;
  bombChance: number;
}

/**
 * Multi-knob progressive difficulty ramp for Neon Code Slash (approachable opening 12s).
 */
export function getSlashDifficultyParams(elapsedSec: number): SlashDifficultyParams {
  const progress = Math.max(0, Math.min(1, elapsedSec / 50));
  const spawnIntervalSec = 1.35 - progress * 0.55; // 1.35s -> 0.80s
  const waveCount = progress < 0.25 ? 2 : progress < 0.65 ? 3 : 4;
  const speedMultiplier = 0.92 + progress * 0.35;
  const bombChance = progress < 0.2 ? 0.1 : 0.16 + progress * 0.14;
  return {
    spawnIntervalSec: Number(spawnIntervalSec.toFixed(2)),
    waveCount,
    speedMultiplier: Number(speedMultiplier.toFixed(2)),
    bombChance: Number(bombChance.toFixed(2)),
  };
}

export function mergeAndSortLeaderboard(
  existing: LeaderboardEntry[],
  incoming: LeaderboardEntry,
  maxTotal = 60
): LeaderboardEntry[] {
  const combined = [...existing.filter((e) => e.id !== incoming.id), incoming];
  combined.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.timestamp - a.timestamp;
  });
  return combined.slice(0, maxTotal);
}

const CALLSIGN_PREFIXES = [
  '酷创驯鹿',
  '极客雪人',
  '量子麦酷',
  '星际机甲',
  '光速企鹅',
  '代码圣诞星',
  '赛博麋鹿',
  '超频小极客',
  '未来创客',
  '晶核小酷宝',
];

const AVATAR_COLORS = ['#00A8E8', '#EF3E4A', '#FBBF24', '#10B981', '#38BDF8', '#F97316'];

export function generateRobotCallsigns(count = 3, seed = Date.now()): Array<{
  name: string;
  color: string;
}> {
  const picks: Array<{ name: string; color: string }> = [];
  const baseIdx = Math.abs(Math.floor(seed)) % CALLSIGN_PREFIXES.length;
  for (let i = 0; i < count; i++) {
    const prefix = CALLSIGN_PREFIXES[(baseIdx + i * 3) % CALLSIGN_PREFIXES.length];
    const num = String(((baseIdx * 7 + i * 13 + 10) % 89) + 10);
    picks.push({
      name: `${prefix}#${num}`,
      color: AVATAR_COLORS[(baseIdx + i) % AVATAR_COLORS.length],
    });
  }
  return picks;
}
