import type { GameId, LeaderboardEntry } from '../game/types';
import { mergeAndSortLeaderboard } from '../game/scoring';

const STORAGE_KEY = 'makcoo_10th_xmas_leaderboard_v1';

const SEED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed-slash-1',
    playerName: '极客雪人#10',
    gameId: 'slash',
    ageTier: '小学高龄 · 9-12岁',
    score: 4280,
    stars: 3,
    detailText: '19连切 · 2次超频',
    timestamp: Date.now() - 1000 * 60 * 140,
    avatarColor: '#EF3E4A',
  },
  {
    id: 'seed-whack-1',
    playerName: '酷创驯鹿#08',
    gameId: 'whack',
    ageTier: '幼儿启蒙 · 3-6岁',
    score: 3150,
    stars: 3,
    detailText: '14连击 · 命中94%',
    timestamp: Date.now() - 1000 * 60 * 115,
    avatarColor: '#00A8E8',
  },
  {
    id: 'seed-klotski-1',
    playerName: '量子麦酷#16',
    gameId: 'klotski',
    ageTier: '小学低龄 · 6-9岁',
    score: 2490,
    stars: 3,
    detailText: '3×3 · 18步 · 26秒',
    timestamp: Date.now() - 1000 * 60 * 90,
    avatarColor: '#FBBF24',
  },
  {
    id: 'seed-slash-2',
    playerName: '代码圣诞星#25',
    gameId: 'slash',
    ageTier: '小学高龄 · 9-12岁',
    score: 3420,
    stars: 3,
    detailText: '14连切 · 1次超频',
    timestamp: Date.now() - 1000 * 60 * 70,
    avatarColor: '#38BDF8',
  },
  {
    id: 'seed-whack-2',
    playerName: '晶核小酷宝#03',
    gameId: 'whack',
    ageTier: '幼儿启蒙 · 3-6岁',
    score: 2680,
    stars: 3,
    detailText: '11连击 · 命中89%',
    timestamp: Date.now() - 1000 * 60 * 48,
    avatarColor: '#10B981',
  },
  {
    id: 'seed-klotski-2',
    playerName: '未来创客#12',
    gameId: 'klotski',
    ageTier: '小学低龄 · 6-9岁',
    score: 2180,
    stars: 2,
    detailText: '3×3 · 24步 · 41秒',
    timestamp: Date.now() - 1000 * 60 * 32,
    avatarColor: '#F97316',
  },
  {
    id: 'seed-whack-3',
    playerName: '光速企鹅#19',
    gameId: 'whack',
    ageTier: '幼儿启蒙 · 3-6岁',
    score: 2140,
    stars: 2,
    detailText: '8连击 · 命中85%',
    timestamp: Date.now() - 1000 * 60 * 21,
    avatarColor: '#00A8E8',
  },
  {
    id: 'seed-slash-3',
    playerName: '星际机甲#31',
    gameId: 'slash',
    ageTier: '小学高龄 · 9-12岁',
    score: 2790,
    stars: 2,
    detailText: '10连切 · 1次超频',
    timestamp: Date.now() - 1000 * 60 * 12,
    avatarColor: '#EF3E4A',
  },
];

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_ENTRIES));
      return SEED_ENTRIES.slice().sort((a, b) => b.score - a.score);
    }
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return SEED_ENTRIES.slice().sort((a, b) => b.score - a.score);
    }
    return parsed.sort((a, b) => b.score - a.score);
  } catch {
    return SEED_ENTRIES.slice().sort((a, b) => b.score - a.score);
  }
}

export function addLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const current = loadLeaderboard();
  const updated = mergeAndSortLeaderboard(current, entry, 60);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
  } catch {
    // Strip selfies if localStorage quota is tight
    const compact = updated.map((item, idx) =>
      idx > 10 ? { ...item, avatarDataUrl: null } : item
    );
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // Ignore storage quota failure gracefully
    }
  }
  return updated;
}

export function resetLeaderboardToDemo(): LeaderboardEntry[] {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(SEED_ENTRIES));
  } catch {
    // ignore
  }
  return SEED_ENTRIES.slice().sort((a, b) => b.score - a.score);
}

export function getBestScoreForGame(entries: LeaderboardEntry[], gameId: GameId): number {
  let best = 0;
  for (const e of entries) {
    if (e.gameId === gameId && e.score > best) {
      best = e.score;
    }
  }
  return best;
}
