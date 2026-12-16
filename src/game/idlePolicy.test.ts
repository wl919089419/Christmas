import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GAMEOVER_IDLE_SCREENSAVER_MS,
  getIdleRemainingSec,
  getIdleTimeoutMs,
  LOBBY_IDLE_SCREENSAVER_MS,
  MODAL_IDLE_SCREENSAVER_MS,
} from './idlePolicy';

test('getIdleTimeoutMs returns appropriate timeout per kiosk screen state', () => {
  assert.equal(
    getIdleTimeoutMs({ phase: 'playing', showLeaderboard: false, isScreensaver: false }),
    null
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'title', showLeaderboard: false, isScreensaver: true }),
    null
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'gameover', showLeaderboard: false, isScreensaver: false }),
    GAMEOVER_IDLE_SCREENSAVER_MS
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'gameover', showLeaderboard: true, isScreensaver: false }),
    MODAL_IDLE_SCREENSAVER_MS
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'paused', showLeaderboard: false, isScreensaver: false }),
    MODAL_IDLE_SCREENSAVER_MS
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'title', showLeaderboard: true, isScreensaver: false }),
    MODAL_IDLE_SCREENSAVER_MS
  );
  assert.equal(
    getIdleTimeoutMs({ phase: 'title', showLeaderboard: false, isScreensaver: false }),
    LOBBY_IDLE_SCREENSAVER_MS
  );
});

test('getIdleTimeoutMs honors valid gameover override for deterministic testing', () => {
  assert.equal(
    getIdleTimeoutMs({
      phase: 'gameover',
      showLeaderboard: false,
      isScreensaver: false,
      gameoverTimeoutOverrideMs: 3000,
    }),
    3000
  );
  assert.equal(
    getIdleTimeoutMs({
      phase: 'gameover',
      showLeaderboard: false,
      isScreensaver: false,
      gameoverTimeoutOverrideMs: 200,
    }),
    GAMEOVER_IDLE_SCREENSAVER_MS
  );
});

test('getIdleRemainingSec counts down cleanly and clamps to zero', () => {
  assert.equal(getIdleRemainingSec(10_000, 10_000, 20_000), 20);
  assert.equal(getIdleRemainingSec(10_000, 10_001, 20_000), 20);
  assert.equal(getIdleRemainingSec(10_000, 15_500, 20_000), 15);
  assert.equal(getIdleRemainingSec(10_000, 29_900, 20_000), 1);
  assert.equal(getIdleRemainingSec(10_000, 30_000, 20_000), 0);
  assert.equal(getIdleRemainingSec(10_000, 50_000, 20_000), 0);
});
