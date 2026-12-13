import { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, Grid3X3, Image as ImageIcon, Shuffle } from 'lucide-react';
import {
  KLOTSKI_SQUARE_ART,
  MASCOT_AVATAR_ART,
  type GamePhase,
  type LeaderboardEntry,
  type RunResult,
} from '../game/types';
import {
  calculateKlotskiScore,
  canSlideTile,
  getCompletionPercent,
  getEmptyIndex,
  getHintMove,
  isSolved,
  shuffleBoard,
  slideTile,
} from '../game/klotskiLogic';
import { computeStarRating } from '../game/scoring';
import { visionTracker } from '../vision/cameraTracker';
import {
  findMagneticTarget,
  stepDwellLock,
  type DwellLockState,
  type RectBox,
} from '../vision/handFilter';
import { soundEngine } from '../utils/sound';
import { GameHud } from './GameHud';
import { CameraVideoBackdrop } from './CameraVideoBackdrop';
import { InGameLeaderboard } from './InGameLeaderboard';

interface KlotskiPuzzleGameProps {
  phase: GamePhase;
  runKey: number;
  leaderboard: LeaderboardEntry[];
  cameraReady: boolean;
  pointerDwellSim: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onHome: () => void;
  onComplete: (result: RunResult) => void;
}

type ArtPreset = 'scene' | 'portrait';

interface SlideAnim {
  tileVal: number;
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  startTs: number;
  durationMs: number;
}

/**
 * Makcoo 10th Anniversary Sliding Klotski Puzzle (玛酷拼图华容道)
 * Uses bespoke 1:1 proportioned COOL mascot artwork (zero awkward cropping!),
 * silky ease-out tile sliding transitions, optimal A* hints, and full camera hand-dwell control.
 */
export function KlotskiPuzzleGame({
  phase,
  runKey,
  leaderboard,
  cameraReady,
  pointerDwellSim,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onHome,
  onComplete,
}: KlotskiPuzzleGameProps) {
  const [gridSize, setGridSize] = useState<3 | 4>(3);
  const [artPreset, setArtPreset] = useState<ArtPreset>('scene');
  const [board, setBoard] = useState<number[]>(() => shuffleBoard(3, 22));
  const [moves, setMoves] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [hintTileIdx, setHintTileIdx] = useState<number | null>(null);
  const [artReady, setArtReady] = useState(0);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const tileCacheRef = useRef<HTMLCanvasElement | null>(null);
  const boardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const boardRef = useRef(board);
  boardRef.current = board;
  const gridSizeRef = useRef(gridSize);
  gridSizeRef.current = gridSize;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const movesRef = useRef(moves);
  movesRef.current = moves;
  const elapsedRef = useRef(elapsed);
  elapsedRef.current = elapsed;
  const hintsUsedRef = useRef(hintsUsed);
  hintsUsedRef.current = hintsUsed;
  const hintIdxRef = useRef(hintTileIdx);
  hintIdxRef.current = hintTileIdx;
  const pointerDwellRef = useRef(pointerDwellSim);
  pointerDwellRef.current = pointerDwellSim;
  const completedRef = useRef(false);

  const slideAnimRef = useRef<SlideAnim | null>(null);
  const hoverStateRef = useRef<{ tileIdx: number | null; progress: number }>({
    tileIdx: null,
    progress: 0,
  });
  const lockStateRef = useRef<DwellLockState>({ targetId: null, progress: 0 });
  const cooldownRef = useRef(0);
  const handleSlideRef = useRef<(tileIdx: number) => void>(() => {});
  const redrawRef = useRef<() => void>(() => {});

  const activeArtSrc = artPreset === 'scene' ? KLOTSKI_SQUARE_ART : MASCOT_AVATAR_ART;

  // Load bespoke 1:1 artwork and pre-blit into a 600x600 offscreen cache canvas
  useEffect(() => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      const cache = document.createElement('canvas');
      cache.width = 600;
      cache.height = 600;
      const cctx = cache.getContext('2d');
      if (cctx) {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        cctx.drawImage(img, sx, sy, side, side, 0, 0, 600, 600);
      }
      tileCacheRef.current = cache;
      setArtReady((v) => v + 1);
    };
    img.src = activeArtSrc;
  }, [activeArtSrc]);

  const resetPuzzle = useCallback((size: 3 | 4) => {
    completedRef.current = false;
    slideAnimRef.current = null;
    setBoard(shuffleBoard(size, size === 3 ? 22 : 42));
    setMoves(0);
    setElapsed(0);
    setHintsUsed(0);
    setHintTileIdx(null);
    hoverStateRef.current = { tileIdx: null, progress: 0 };
    lockStateRef.current = { targetId: null, progress: 0 };
    cooldownRef.current = 0.25;
  }, []);

  useEffect(() => {
    resetPuzzle(gridSize);
  }, [runKey, gridSize, resetPuzzle]);

  useEffect(() => {
    if (phase !== 'playing') return;
    const id = window.setInterval(() => {
      if (!completedRef.current) {
        setElapsed((prev) => prev + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  const handleSlide = useCallback(
    (tileIdx: number) => {
      if (phaseRef.current !== 'playing' || completedRef.current) return;
      const curBoard = boardRef.current;
      const sz = gridSizeRef.current;
      if (!canSlideTile(curBoard, sz, tileIdx)) return;

      const emptyIdx = getEmptyIndex(curBoard, sz);
      const tileVal = curBoard[tileIdx];

      // Trigger silky 150ms cubic-out slide transition
      slideAnimRef.current = {
        tileVal,
        fromR: Math.floor(tileIdx / sz),
        fromC: tileIdx % sz,
        toR: Math.floor(emptyIdx / sz),
        toC: emptyIdx % sz,
        startTs: performance.now(),
        durationMs: 150,
      };

      const nextBoard = slideTile(curBoard, sz, tileIdx);
      const nextMoves = movesRef.current + 1;
      soundEngine.playSlide();
      setBoard(nextBoard);
      setMoves(nextMoves);
      setHintTileIdx(null);

      if (isSolved(nextBoard)) {
        completedRef.current = true;
        soundEngine.playVictoryFanfare();
        const finalScore = calculateKlotskiScore(
          sz,
          nextMoves,
          elapsedRef.current,
          hintsUsedRef.current
        );
        const selfie = visionTracker.captureVictorySelfie();
        window.setTimeout(() => {
          onComplete({
            gameId: 'klotski',
            score: finalScore,
            victory: true,
            stars: computeStarRating('klotski', finalScore),
            primaryMetricLabel: '完成步数',
            primaryMetricValue: `${nextMoves} 步`,
            secondaryMetricLabel: '通关用时',
            secondaryMetricValue: `${elapsedRef.current} 秒`,
            elapsedSeconds: elapsedRef.current,
            selfieDataUrl: selfie,
          });
        }, 420);
      }
    },
    [onComplete]
  );
  handleSlideRef.current = handleSlide;

  // Keyboard arrow / WASD sliding support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing' || completedRef.current) return;
      const sz = gridSizeRef.current;
      const emptyIdx = getEmptyIndex(boardRef.current, sz);
      const er = Math.floor(emptyIdx / sz);
      const ec = emptyIdx % sz;
      let targetIdx = -1;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        if (er < sz - 1) targetIdx = (er + 1) * sz + ec;
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        if (er > 0) targetIdx = (er - 1) * sz + ec;
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        if (ec < sz - 1) targetIdx = er * sz + (ec + 1);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        if (ec > 0) targetIdx = er * sz + (ec - 1);
      }
      if (targetIdx >= 0) {
        e.preventDefault();
        handleSlide(targetIdx);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSlide]);

  // On-demand smooth board renderer (runs rAF ONLY during active slide animations or camera dwell!)
  useEffect(() => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let cooldown = 0;
    let lastTs = performance.now();

    const drawFrame = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const cssSize = canvas.clientWidth || 500;
      const targetPx = Math.floor(cssSize * dpr);
      if (canvas.width !== targetPx || canvas.height !== targetPx) {
        canvas.width = targetPx;
        canvas.height = targetPx;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const sz = gridSizeRef.current;
      const curBoard = boardRef.current;
      const emptyVal = sz * sz - 1;
      const emptyIdx = curBoard.indexOf(emptyVal);
      const er = Math.floor(emptyIdx / sz);
      const ec = emptyIdx % sz;

      const pad = 10;
      const gap = 8;
      const tileSize = (cssSize - pad * 2 - gap * (sz - 1)) / sz;

      // Board chassis
      ctx.fillStyle = '#081327';
      ctx.beginPath();
      ctx.roundRect(0, 0, cssSize, cssSize, 20);
      ctx.fill();

      // Draw empty slot outline first so sliding tile glides cleanly over it
      const emptyX = pad + ec * (tileSize + gap);
      const emptyY = pad + er * (tileSize + gap);
      ctx.fillStyle = 'rgba(0, 168, 232, 0.08)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.roundRect(emptyX, emptyY, tileSize, tileSize, 12);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);

      const anim = slideAnimRef.current;
      let animStillRunning = false;
      const cache = tileCacheRef.current;

      for (let idx = 0; idx < curBoard.length; idx++) {
        const val = curBoard[idx];
        if (val === emptyVal) continue;

        let r = Math.floor(idx / sz);
        let c = idx % sz;

        if (anim && anim.tileVal === val) {
          const t = Math.min(1, (now - anim.startTs) / anim.durationMs);
          if (t < 1) {
            // Smooth ease-out cubic interpolation
            const ease = 1 - Math.pow(1 - t, 3);
            r = anim.fromR + (anim.toR - anim.fromR) * ease;
            c = anim.fromC + (anim.toC - anim.fromC) * ease;
            animStillRunning = true;
          } else {
            slideAnimRef.current = null;
          }
        }

        const x = pad + c * (tileSize + gap);
        const y = pad + r * (tileSize + gap);
        const movable = canSlideTile(curBoard, sz, idx);
        const isHint = hintIdxRef.current === idx;
        const isCorrect = val === idx;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(x, y, tileSize, tileSize, 12);
        ctx.clip();

        if (cache) {
          const srcTile = 600 / sz;
          const origR = Math.floor(val / sz);
          const origC = val % sz;
          ctx.drawImage(
            cache,
            origC * srcTile,
            origR * srcTile,
            srcTile,
            srcTile,
            x,
            y,
            tileSize,
            tileSize
          );
        } else {
          ctx.fillStyle = val % 2 === 0 ? '#0369A1' : '#BE123C';
          ctx.fillRect(x, y, tileSize, tileSize);
        }

        // Crisp numeric order indicator for young learners
        ctx.fillStyle = isCorrect ? 'rgba(16, 185, 129, 0.92)' : 'rgba(6, 14, 30, 0.8)';
        ctx.beginPath();
        ctx.roundRect(x + 8, y + 8, 28, 24, 7);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '800 13px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(val + 1), x + 22, y + 20);

        // Directional slide arrow on movable tiles
        if (movable) {
          const arrow =
            Math.floor(idx / sz) < er
              ? '↓'
              : Math.floor(idx / sz) > er
              ? '↑'
              : (idx % sz) < ec
              ? '→'
              : '←';
          ctx.fillStyle = isHint ? 'rgba(251, 191, 36, 0.96)' : 'rgba(0, 168, 232, 0.9)';
          ctx.beginPath();
          ctx.arc(x + tileSize - 20, y + tileSize - 20, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#060E1E';
          ctx.font = '900 14px sans-serif';
          ctx.fillText(arrow, x + tileSize - 20, y + tileSize - 19);
        }

        // Magnetic hand lock overlay (steady golden frame + corner brackets + radial ring)
        if (hoverStateRef.current.tileIdx === idx && hoverStateRef.current.progress > 0.02) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.24)';
          ctx.fillRect(x, y, tileSize, tileSize);

          // Bold progress ring in tile center
          const cx = x + tileSize / 2;
          const cy = y + tileSize / 2;
          const ringR = Math.min(tileSize * 0.29, 36);
          ctx.strokeStyle = 'rgba(6, 14, 30, 0.72)';
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.strokeStyle = '#FBBF24';
          ctx.lineWidth = 5;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            ringR,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * hoverStateRef.current.progress
          );
          ctx.stroke();
          ctx.lineCap = 'butt';
        }

        ctx.restore();

        const isMagnetLocked = hoverStateRef.current.tileIdx === idx && hoverStateRef.current.progress > 0.02;
        ctx.strokeStyle = isMagnetLocked
          ? '#FDE047'
          : isHint
          ? '#FBBF24'
          : movable
          ? 'rgba(56, 189, 248, 0.88)'
          : 'rgba(148, 163, 184, 0.28)';
        ctx.lineWidth = isMagnetLocked ? 4.5 : isHint ? 4 : movable ? 2.5 : 1.5;
        ctx.beginPath();
        ctx.roundRect(x, y, tileSize, tileSize, 12);
        ctx.stroke();
      }

      return animStillRunning;
    };

    const kickAnim = () => {
      cancelAnimationFrame(rafId);
      const step = (now: number) => {
        const running = drawFrame(now);
        if (running) {
          rafId = requestAnimationFrame(step);
        }
      };
      rafId = requestAnimationFrame(step);
    };

    redrawRef.current = () => drawFrame(performance.now());
    kickAnim();
    window.addEventListener('resize', kickAnim);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', kickAnim);
    };
  }, [board, gridSize, hintTileIdx, artReady]);

  // Persistent magnetic hand-lock + pinch-to-slide polling (mounted once so board slides never wipe cooldown!)
  useEffect(() => {
    let lastTs = performance.now();
    let lastPinchSeq = visionTracker.getSnapshot().pinchSeq;
    let cachedRect: DOMRect | null = null;
    let lastRectTs = 0;

    const dwellTimer = window.setInterval(() => {
      const now = performance.now();
      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      cooldownRef.current = Math.max(0, cooldownRef.current - dt);

      const snap = visionTracker.getSnapshot();
      const pinchEdge = snap.pinchSeq !== lastPinchSeq;
      lastPinchSeq = snap.pinchSeq;

      const dwellAllowed =
        (snap.mode === 'camera' && snap.cameraReady && snap.active) ||
        (pointerDwellRef.current && snap.active);

      if (phaseRef.current !== 'playing' || completedRef.current || !dwellAllowed) {
        if (hoverStateRef.current.tileIdx !== null) {
          hoverStateRef.current = { tileIdx: null, progress: 0 };
          lockStateRef.current = { targetId: null, progress: 0 };
          redrawRef.current();
        }
        return;
      }

      const canvas = boardCanvasRef.current;
      if (!canvas) return;
      if (!cachedRect || now - lastRectTs > 250) {
        cachedRect = canvas.getBoundingClientRect();
        lastRectTs = now;
      }
      const rect = cachedRect;
      const cursorPxX = snap.cursorX * window.innerWidth;
      const cursorPxY = snap.cursorY * window.innerHeight;
      const sz = gridSizeRef.current;
      const curBoard = boardRef.current;
      const pad = 10;
      const gap = 8;
      const tileSize = (rect.width - pad * 2 - gap * (sz - 1)) / sz;

      // Build magnetic hit boxes strictly for currently movable tiles
      let matchedId: string | null = null;
      if (cooldownRef.current <= 0) {
        const movableBoxes: RectBox[] = [];
        for (let idx = 0; idx < curBoard.length; idx++) {
          if (!canSlideTile(curBoard, sz, idx)) continue;
          const r = Math.floor(idx / sz);
          const c = idx % sz;
          const left = rect.left + pad + c * (tileSize + gap);
          const top = rect.top + pad + r * (tileSize + gap);
          movableBoxes.push({
            id: String(idx),
            left,
            right: left + tileSize,
            top,
            bottom: top + tileSize,
          });
        }
        // Generous +26px magnetic lock envelope absorbs tile gaps & hand micro-tremor!
        const hit = findMagneticTarget(
          movableBoxes,
          cursorPxX,
          cursorPxY,
          lockStateRef.current.targetId,
          26
        );
        matchedId = hit?.id ?? null;
      }

      const { next, triggeredId } = stepDwellLock(
        lockStateRef.current,
        matchedId,
        dt,
        0.65,
        pinchEdge && matchedId !== null,
        1.45
      );
      lockStateRef.current = next;

      if (triggeredId !== null) {
        hoverStateRef.current = { tileIdx: null, progress: 0 };
        cooldownRef.current = 0.45;
        handleSlideRef.current(Number(triggeredId));
        return;
      }

      const nextTileIdx = next.targetId !== null ? Number(next.targetId) : null;
      const changed =
        hoverStateRef.current.tileIdx !== nextTileIdx ||
        Math.abs(hoverStateRef.current.progress - next.progress) > 0.008;
      if (changed) {
        hoverStateRef.current = { tileIdx: nextTileIdx, progress: next.progress };
        redrawRef.current();
      }
    }, 36);

    const onResize = () => {
      cachedRect = null;
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.clearInterval(dwellTimer);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const handleBoardClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = boardCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const sz = gridSize;
    const pad = 10;
    const gap = 8;
    const tileSize = (rect.width - pad * 2 - gap * (sz - 1)) / sz;
    const col = Math.floor((x - pad) / (tileSize + gap));
    const row = Math.floor((y - pad) / (tileSize + gap));
    if (col >= 0 && col < sz && row >= 0 && row < sz) {
      handleSlide(row * sz + col);
    }
  };

  const handleRequestHint = () => {
    const nextMove = getHintMove(board, gridSize);
    if (nextMove !== null) {
      setHintTileIdx(nextMove);
      setHintsUsed((h) => h + 1);
      soundEngine.playDwellConfirm();
    }
  };

  const completion = getCompletionPercent(board, gridSize);
  const liveProjectedScore = calculateKlotskiScore(gridSize, moves, elapsed, hintsUsed);

  return (
    <div
      className="relative w-full h-full overflow-hidden flex items-center justify-center pt-20 pb-6 px-4 sm:px-6"
      data-testid="klotski-game-arena"
    >
      <CameraVideoBackdrop visible={cameraReady} opacity={0.22} />

      <GameHud
        gameTitle="玛酷拼图华容道"
        ageTier="小学低龄 · 6-9岁"
        score={liveProjectedScore}
        secondaryLabel="步数"
        secondaryValue={`${moves} 步`}
        timerLabel="用时"
        timerText={`${elapsed}s`}
        muted={muted}
        onToggleMute={onToggleMute}
        onPause={onPause}
        onRestart={onRestart}
        onHome={onHome}
      />

      <div className="relative z-10 w-full max-w-[1360px] flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-5">
        {/* Main Interactive Puzzle Board */}
        <div className="relative p-2.5 rounded-3xl bg-[#0B1933] border-2 border-amber-400/50 shadow-[0_20px_50px_rgba(0,0,0,0.65)] shrink-0 self-center">
          <canvas
            ref={boardCanvasRef}
            data-testid="klotski-canvas"
            onClick={handleBoardClick}
            className="w-[320px] h-[320px] sm:w-[440px] sm:h-[440px] xl:w-[500px] xl:h-[500px] block cursor-pointer rounded-2xl"
          />
        </div>

        {/* Center Reference Picture & Camera-Dwell Controls */}
        <aside className="w-full max-w-[320px] lg:w-[276px] flex flex-col justify-between gap-3.5 p-4 rounded-3xl bg-[#0B1933]/95 border border-sky-400/35 shadow-[0_16px_40px_rgba(0,0,0,0.55)] shrink-0">
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-white">目标原图参考</h2>
              <span className="font-mono-num text-xs font-bold text-amber-300">
                还原 {completion}%
              </span>
            </div>

            <div className="relative w-full aspect-square rounded-2xl overflow-hidden border border-amber-400/40 bg-[#060E1E]">
              <img
                src={activeArtSrc}
                alt="玛酷 COOL 吉祥物十周年圣诞拼图目标原图"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-dwell-id="klotski-hint"
                data-dwell-ms="800"
                onClick={handleRequestHint}
                className="h-10 px-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                圣诞提示
              </button>

              <button
                type="button"
                data-dwell-id="klotski-shuffle"
                data-dwell-ms="850"
                onClick={() => resetPuzzle(gridSize)}
                className="h-10 px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 font-bold text-xs flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                重新打乱
              </button>

              <button
                type="button"
                data-dwell-id="klotski-size"
                data-dwell-ms="850"
                onClick={() => setGridSize((s) => (s === 3 ? 4 : 3))}
                className="h-10 px-2.5 rounded-xl bg-[#11254A] hover:bg-[#183363] border border-slate-600/80 text-slate-100 font-bold text-xs flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Grid3X3 className="w-3.5 h-3.5 text-sky-400" />
                {gridSize === 3 ? '切 4×4 挑战' : '切 3×3 启蒙'}
              </button>

              <button
                type="button"
                data-dwell-id="klotski-art"
                data-dwell-ms="850"
                onClick={() => setArtPreset((p) => (p === 'scene' ? 'portrait' : 'scene'))}
                className="h-10 px-2.5 rounded-xl bg-[#11254A] hover:bg-[#183363] border border-slate-600/80 text-slate-100 font-bold text-xs flex items-center justify-center gap-1 transition-colors whitespace-nowrap cursor-pointer"
              >
                <ImageIcon className="w-3.5 h-3.5 text-rose-400" />
                {artPreset === 'scene' ? '萌宠徽章' : '圣诞全景'}
              </button>
            </div>
          </div>

          <p className="text-[11px] text-slate-300 leading-relaxed">
            仅追踪手部悬停/捏合：对准带箭头拼块停留 0.65 秒即可磁吸滑入空位。
          </p>
        </aside>

        {/* Right-Side Live Game Leaderboard */}
        <InGameLeaderboard
          gameId="klotski"
          entries={leaderboard}
          currentScore={liveProjectedScore}
          maxRows={6}
          className="hidden lg:flex w-[268px] shrink-0"
        />
      </div>
    </div>
  );
}
