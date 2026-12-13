import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createSolvedBoard,
  isSolvable,
  shuffleBoard,
  canSlideTile,
  slideTile,
  isSolved,
  getHintMove,
  getCompletionPercent,
  calculateKlotskiScore,
} from './klotskiLogic';
import {
  calculateWhackPoints,
  calculateSlashPoints,
  computeStarRating,
  getWhackDifficultyParams,
  getSlashDifficultyParams,
  mergeAndSortLeaderboard,
  generateRobotCallsigns,
} from './scoring';

test('Klotski 3x3 and 4x4 shuffled boards are always solvable and not trivially solved', () => {
  for (const size of [3, 4]) {
    let seed = 42;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };
    for (let trial = 0; trial < 10; trial++) {
      const board = shuffleBoard(size, size === 3 ? 24 : 40, rng);
      assert.equal(board.length, size * size);
      assert.equal(isSolvable(board, size), true);
      assert.equal(isSolved(board), false);
    }
  }
});

test('Klotski sliding adjacent tile works and non-adjacent tile is ignored', () => {
  const solved = createSolvedBoard(3); // empty at index 8
  assert.equal(canSlideTile(solved, 3, 7), true);
  assert.equal(canSlideTile(solved, 3, 5), true);
  assert.equal(canSlideTile(solved, 3, 0), false);

  const moved = slideTile(solved, 3, 7);
  assert.deepEqual(moved, [0, 1, 2, 3, 4, 5, 6, 8, 7]);
  assert.equal(isSolved(moved), false);

  const back = slideTile(moved, 3, 8);
  assert.equal(isSolved(back), true);
  assert.equal(getCompletionPercent(back, 3), 100);
});

test('Klotski A* hint solver solves a scrambled 3x3 puzzle to completion', () => {
  let board = createSolvedBoard(3);
  board = slideTile(board, 3, 7);
  board = slideTile(board, 3, 4);
  board = slideTile(board, 3, 3);
  board = slideTile(board, 3, 0);

  let steps = 0;
  while (!isSolved(board) && steps < 10) {
    const hint = getHintMove(board, 3);
    assert.notEqual(hint, null);
    board = slideTile(board, 3, hint!);
    steps++;
  }
  assert.equal(isSolved(board), true);
  assert.equal(steps, 4);
});

test('Klotski score penalizes excess moves and hints while keeping a fair minimum', () => {
  const fastScore = calculateKlotskiScore(3, 14, 20, 0);
  const slowScore = calculateKlotskiScore(3, 45, 95, 2);
  assert.ok(fastScore > slowScore);
  assert.ok(calculateKlotskiScore(3, 500, 500, 10) >= 600);
});

test('Whack and Slash scoring scale with combos and overdrive, bombs deduct points', () => {
  assert.equal(calculateWhackPoints('santaBot', 0), 100);
  assert.equal(calculateWhackPoints('santaBot', 8), 200);
  assert.equal(calculateWhackPoints('glitchBomb', 10), -150);

  assert.equal(calculateSlashPoints('codeChip', 0, false), 120);
  assert.equal(calculateSlashPoints('codeChip', 0, true), 240);
  assert.equal(calculateSlashPoints('xmasStar', 6, true), 1120);
  assert.equal(calculateSlashPoints('virusBomb', 5, true), -200);
});

test('Difficulty ramps smoothly from approachable opening to intense finale', () => {
  const wStart = getWhackDifficultyParams(0, 45);
  const wEnd = getWhackDifficultyParams(45, 45);
  assert.ok(wStart.spawnIntervalSec > wEnd.spawnIntervalSec);
  assert.ok(wStart.maxActive < wEnd.maxActive);
  assert.ok(wStart.bombChance < wEnd.bombChance);

  const sStart = getSlashDifficultyParams(0);
  const sEnd = getSlashDifficultyParams(50);
  assert.ok(sStart.spawnIntervalSec > sEnd.spawnIntervalSec);
  assert.ok(sStart.waveCount < sEnd.waveCount);
  assert.ok(sStart.speedMultiplier < sEnd.speedMultiplier);
});

test('Star ratings, callsign generation, and leaderboard sorting behave deterministically', () => {
  assert.equal(computeStarRating('whack', 900), 1);
  assert.equal(computeStarRating('whack', 1800), 2);
  assert.equal(computeStarRating('whack', 3100), 3);

  const signs = generateRobotCallsigns(3, 123);
  assert.equal(signs.length, 3);
  assert.notEqual(signs[0].name, signs[1].name);

  const sorted = mergeAndSortLeaderboard(
    [
      {
        id: '1',
        playerName: 'A',
        gameId: 'whack',
        ageTier: '幼儿启蒙 · 3-6岁',
        score: 1500,
        stars: 2,
        detailText: '15连击',
        timestamp: 100,
        avatarColor: '#00A8E8',
      },
    ],
    {
      id: '2',
      playerName: 'B',
      gameId: 'whack',
      ageTier: '幼儿启蒙 · 3-6岁',
      score: 2900,
      stars: 3,
      detailText: '22连击',
      timestamp: 200,
      avatarColor: '#EF3E4A',
    }
  );
  assert.equal(sorted[0].id, '2');
  assert.equal(sorted[1].id, '1');
});
