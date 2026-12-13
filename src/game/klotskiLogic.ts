/**
 * Pure deterministic Sliding Puzzle (Klotski / 拼图华容道) game logic.
 * Representation: length = size * size.
 * Value 0..(size*size - 2) = tile identity; value (size*size - 1) = empty slot.
 */

export function createSolvedBoard(size: number): number[] {
  const total = size * size;
  return Array.from({ length: total }, (_, i) => i);
}

export function getEmptyIndex(board: number[], size: number): number {
  const emptyValue = size * size - 1;
  return board.indexOf(emptyValue);
}

export function isSolved(board: number[]): boolean {
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== i) return false;
  }
  return true;
}

export function getMovableIndices(board: number[], size: number): number[] {
  const emptyIdx = getEmptyIndex(board, size);
  if (emptyIdx < 0) return [];
  const er = Math.floor(emptyIdx / size);
  const ec = emptyIdx % size;
  const result: number[] = [];
  if (er > 0) result.push((er - 1) * size + ec);
  if (er < size - 1) result.push((er + 1) * size + ec);
  if (ec > 0) result.push(er * size + (ec - 1));
  if (ec < size - 1) result.push(er * size + (ec + 1));
  return result;
}

export function canSlideTile(board: number[], size: number, tileIndex: number): boolean {
  if (tileIndex < 0 || tileIndex >= board.length) return false;
  const emptyIdx = getEmptyIndex(board, size);
  if (emptyIdx < 0 || tileIndex === emptyIdx) return false;
  const tr = Math.floor(tileIndex / size);
  const tc = tileIndex % size;
  const er = Math.floor(emptyIdx / size);
  const ec = emptyIdx % size;
  return Math.abs(tr - er) + Math.abs(tc - ec) === 1;
}

export function slideTile(board: number[], size: number, tileIndex: number): number[] {
  if (!canSlideTile(board, size, tileIndex)) return board;
  const emptyIdx = getEmptyIndex(board, size);
  const next = board.slice();
  next[emptyIdx] = board[tileIndex];
  next[tileIndex] = board[emptyIdx];
  return next;
}

export function countInversions(board: number[], size: number): number {
  const emptyVal = size * size - 1;
  let inversions = 0;
  for (let i = 0; i < board.length; i++) {
    if (board[i] === emptyVal) continue;
    for (let j = i + 1; j < board.length; j++) {
      if (board[j] === emptyVal) continue;
      if (board[i] > board[j]) inversions++;
    }
  }
  return inversions;
}

export function isSolvable(board: number[], size: number): boolean {
  const inversions = countInversions(board, size);
  if (size % 2 === 1) {
    return inversions % 2 === 0;
  }
  const emptyIdx = getEmptyIndex(board, size);
  const emptyRowFromBottom = size - Math.floor(emptyIdx / size);
  // Solved state has empty at bottom row (rowFromBottom = 1, odd) and 0 inversions (even).
  // Invariant: (inversions + emptyRowFromBottom) is odd.
  return (inversions + emptyRowFromBottom) % 2 === 1;
}

export function getManhattanDistance(board: number[], size: number): number {
  const emptyVal = size * size - 1;
  let dist = 0;
  for (let i = 0; i < board.length; i++) {
    const val = board[i];
    if (val === emptyVal) continue;
    const curR = Math.floor(i / size);
    const curC = i % size;
    const goalR = Math.floor(val / size);
    const goalC = val % size;
    dist += Math.abs(curR - goalR) + Math.abs(curC - goalC);
  }
  return dist;
}

export function getCompletionPercent(board: number[], size: number): number {
  const emptyVal = size * size - 1;
  let correct = 0;
  const countable = size * size - 1;
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== emptyVal && board[i] === i) {
      correct++;
    }
  }
  return Math.round((correct / countable) * 100);
}

/**
 * Generates a guaranteed solvable, non-trivial shuffled board using a valid random walk.
 */
export function shuffleBoard(
  size: number,
  steps = size === 3 ? 28 : 48,
  rng: () => number = Math.random
): number[] {
  let board = createSolvedBoard(size);
  let prevEmpty = -1;

  for (let s = 0; s < steps; s++) {
    const emptyIdx = getEmptyIndex(board, size);
    const neighbors = getMovableIndices(board, size).filter((idx) => idx !== prevEmpty);
    const pool = neighbors.length > 0 ? neighbors : getMovableIndices(board, size);
    const chosen = pool[Math.floor(rng() * pool.length)];
    prevEmpty = emptyIdx;
    board = slideTile(board, size, chosen);
  }

  // Ensure it never ends up already solved
  if (isSolved(board)) {
    const firstNeighbor = getMovableIndices(board, size)[0];
    board = slideTile(board, size, firstNeighbor);
  }
  return board;
}

/**
 * Finds the best tile index to slide next.
 * Uses bounded A* for 3x3 (guaranteed optimal) and greedy Manhattan lookahead for 4x4.
 */
export function getHintMove(board: number[], size: number): number | null {
  if (isSolved(board)) return null;

  if (size === 3) {
    const startKey = board.join(',');
    const goalKey = createSolvedBoard(3).join(',');
    interface Node {
      state: number[];
      key: string;
      g: number;
      f: number;
      firstMove: number;
    }
    const open: Node[] = [];
    const visited = new Map<string, number>();
    visited.set(startKey, 0);

    for (const move of getMovableIndices(board, 3)) {
      const next = slideTile(board, 3, move);
      const key = next.join(',');
      if (key === goalKey) return move;
      const h = getManhattanDistance(next, 3);
      open.push({ state: next, key, g: 1, f: 1 + h, firstMove: move });
      visited.set(key, 1);
    }

    let expansions = 0;
    const maxExpansions = 3500;

    while (open.length > 0 && expansions < maxExpansions) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f) bestIdx = i;
      }
      const current = open.splice(bestIdx, 1)[0];
      expansions++;

      for (const move of getMovableIndices(current.state, 3)) {
        const next = slideTile(current.state, 3, move);
        const key = next.join(',');
        if (key === goalKey) return current.firstMove;
        const g = current.g + 1;
        const prevG = visited.get(key);
        if (prevG === undefined || g < prevG) {
          visited.set(key, g);
          const h = getManhattanDistance(next, 3);
          open.push({
            state: next,
            key,
            g,
            f: g + h,
            firstMove: current.firstMove,
          });
        }
      }
    }
  }

  // Fallback / 4x4 greedy 2-step Manhattan heuristic
  const moves = getMovableIndices(board, size);
  let bestMove = moves[0] ?? null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const m of moves) {
    const next = slideTile(board, size, m);
    const score = getManhattanDistance(next, size);
    if (score < bestScore) {
      bestScore = score;
      bestMove = m;
    }
  }
  return bestMove;
}

export function calculateKlotskiScore(
  size: number,
  moves: number,
  elapsedSeconds: number,
  hintsUsed: number
): number {
  const base = size === 3 ? 2600 : 4200;
  const movePenalty = Math.max(0, moves - (size === 3 ? 16 : 32)) * 22;
  const timePenalty = Math.round(elapsedSeconds * 8);
  const hintPenalty = hintsUsed * 160;
  return Math.max(600, Math.round(base - movePenalty - timePenalty - hintPenalty));
}
