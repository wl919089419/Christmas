import type { GamePhase } from './types';

export const LOBBY_IDLE_SCREENSAVER_MS = 45_000;
export const GAMEOVER_IDLE_SCREENSAVER_MS = 20_000;
export const MODAL_IDLE_SCREENSAVER_MS = 30_000;

export interface IdlePolicyContext {
  phase: GamePhase;
  showLeaderboard: boolean;
  isScreensaver: boolean;
  gameoverTimeoutOverrideMs?: number | null;
}

/**
 * Resolves how long the kiosk may remain idle before automatically returning
 * to the 3D Particle Christmas Tree & 10th Anniversary Cake screensaver.
 * Returns null when idle auto-return is disabled (e.g. during active gameplay or already on screensaver).
 */
export function getIdleTimeoutMs(ctx: IdlePolicyContext): number | null {
  if (ctx.isScreensaver) return null;
  if (ctx.phase === 'playing') return null;

  if (ctx.phase === 'gameover' && !ctx.showLeaderboard) {
    if (
      typeof ctx.gameoverTimeoutOverrideMs === 'number' &&
      Number.isFinite(ctx.gameoverTimeoutOverrideMs) &&
      ctx.gameoverTimeoutOverrideMs >= 1000
    ) {
      return ctx.gameoverTimeoutOverrideMs;
    }
    return GAMEOVER_IDLE_SCREENSAVER_MS;
  }

  if (ctx.showLeaderboard || ctx.phase === 'paused') {
    return MODAL_IDLE_SCREENSAVER_MS;
  }

  return LOBBY_IDLE_SCREENSAVER_MS;
}

/**
 * Computes whole remaining seconds (rounded up, clamped to [0, maxSec]) before idle timeout triggers.
 */
export function getIdleRemainingSec(
  lastInteractionMs: number,
  nowMs: number,
  timeoutMs: number
): number {
  if (timeoutMs <= 0) return 0;
  const elapsed = Math.max(0, nowMs - lastInteractionMs);
  const remainingMs = Math.max(0, timeoutMs - elapsed);
  return Math.ceil(remainingMs / 1000);
}
