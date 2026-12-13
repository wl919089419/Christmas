import type { GameId, LeaderboardEntry } from '../game/types';
import { mergeAndSortLeaderboard } from '../game/scoring';

const LEGACY_STORAGE_KEY = 'makcoo_10th_xmas_leaderboard_v1';
const STORAGE_KEY = 'makcoo_10th_xmas_leaderboard_v2';

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    // Wipe legacy v1 demo-seeded leaderboard automatically so users start with a clean board
    if (window.localStorage.getItem(LEGACY_STORAGE_KEY) !== null) {
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    }

    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [];
    }
    return parsed.sort((a, b) => b.score - a.score);
  } catch {
    return [];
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

export function clearLeaderboard(): LeaderboardEntry[] {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return [];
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
