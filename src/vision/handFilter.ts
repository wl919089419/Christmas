import type { VisionSensitivity } from '../game/types';

export interface Point2D {
  x: number;
  y: number;
}

export interface Landmark3D {
  x: number;
  y: number;
  z?: number;
}

export interface OneEuroConfig {
  minCutoff: number;
  beta: number;
  dCutoff: number;
  deadzone: number;
}

export const HAND_FILTER_PRESETS: Record<VisionSensitivity, OneEuroConfig> = {
  // Ultra-steady for small kids / shaky camera stands
  low: { minCutoff: 0.55, beta: 2.4, dCutoff: 1.0, deadzone: 0.0085 },
  // Balanced zero-jitter lock + crisp wave response
  medium: { minCutoff: 0.8, beta: 3.6, dCutoff: 1.0, deadzone: 0.006 },
  // Snappy arcade response for fast slashing
  high: { minCutoff: 1.15, beta: 5.0, dCutoff: 1.2, deadzone: 0.0038 },
};

function smoothingFactor(dtSec: number, cutoffHz: number): number {
  const r = 2 * Math.PI * cutoffHz * dtSec;
  return r / (r + 1);
}

/**
 * Adaptive One-Euro 2D Low-Pass Filter with micro-tremor deadzone.
 * - Eliminates cursor twitching/jitter when holding a hand steady over a button or Klotski tile.
 * - Dynamically increases cutoff during fast intentional hand sweeps for zero perceived lag.
 */
export class OneEuroFilter2D {
  private initialized = false;
  private xPrev = 0.5;
  private yPrev = 0.5;
  private dxPrev = 0;
  private dyPrev = 0;
  private outX = 0.5;
  private outY = 0.5;
  private lastTsSec = 0;
  private config: OneEuroConfig;

  constructor(config: OneEuroConfig = HAND_FILTER_PRESETS.medium) {
    this.config = { ...config };
  }

  public setConfig(config: OneEuroConfig): void {
    this.config = { ...config };
  }

  public reset(x = 0.5, y = 0.5): void {
    this.initialized = false;
    this.xPrev = x;
    this.yPrev = y;
    this.outX = x;
    this.outY = y;
    this.dxPrev = 0;
    this.dyPrev = 0;
    this.lastTsSec = 0;
  }

  public filter(rawX: number, rawY: number, tsSec: number): Point2D {
    const cx = Math.max(0.01, Math.min(0.99, rawX));
    const cy = Math.max(0.01, Math.min(0.99, rawY));

    if (!this.initialized) {
      this.initialized = true;
      this.xPrev = cx;
      this.yPrev = cy;
      this.outX = cx;
      this.outY = cy;
      this.dxPrev = 0;
      this.dyPrev = 0;
      this.lastTsSec = tsSec;
      return { x: this.outX, y: this.outY };
    }

    const dt = Math.max(1 / 120, Math.min(0.25, tsSec - this.lastTsSec));
    this.lastTsSec = tsSec;

    // Smoothed velocity derivative
    const aD = smoothingFactor(dt, this.config.dCutoff);
    const dx = (cx - this.xPrev) / dt;
    const dy = (cy - this.yPrev) / dt;
    const dxHat = aD * dx + (1 - aD) * this.dxPrev;
    const dyHat = aD * dy + (1 - aD) * this.dyPrev;

    const speed = Math.hypot(dxHat, dyHat);
    const cutoff = this.config.minCutoff + this.config.beta * speed;
    const a = smoothingFactor(dt, cutoff);

    const xHat = a * cx + (1 - a) * this.xPrev;
    const yHat = a * cy + (1 - a) * this.yPrev;

    this.xPrev = xHat;
    this.yPrev = yHat;
    this.dxPrev = dxHat;
    this.dyPrev = dyHat;

    // Micro-deadzone: lock visual cursor completely still when tremor is tiny
    const delta = Math.hypot(xHat - this.outX, yHat - this.outY);
    if (delta > this.config.deadzone) {
      // Smoothly pull out of the deadzone edge so motion never pops abruptly
      const excess = (delta - this.config.deadzone * 0.45) / delta;
      this.outX += (xHat - this.outX) * Math.max(0.2, Math.min(1, excess));
      this.outY += (yHat - this.outY) * Math.max(0.2, Math.min(1, excess));
    }

    return { x: this.outX, y: this.outY };
  }
}

/**
 * Extracts a rock-steady mirrored screen coordinate from 21 MediaPipe hand landmarks.
 * Anchors primarily on the rigid palm core (wrist + 4 metacarpals) blended lightly with index tip
 * so finger wiggling or pinching never causes the cursor to jump.
 */
export function extractStableHandAnchor(landmarks: Landmark3D[]): Point2D {
  if (landmarks.length < 21) {
    const first = landmarks[0] ?? { x: 0.5, y: 0.5 };
    return { x: Math.max(0.01, Math.min(0.99, 1 - first.x)), y: Math.max(0.01, Math.min(0.99, first.y)) };
  }

  const wrist = landmarks[0];
  const indexMcp = landmarks[5];
  const middleMcp = landmarks[9];
  const ringMcp = landmarks[13];
  const pinkyMcp = landmarks[17];
  const indexTip = landmarks[8];

  const palmX = (wrist.x + indexMcp.x + middleMcp.x + ringMcp.x + pinkyMcp.x) / 5;
  const palmY = (wrist.y + indexMcp.y + middleMcp.y + ringMcp.y + pinkyMcp.y) / 5;

  // 82% rigid palm core + 18% index tip keeps pointer natural yet ultra-steady
  const rawX = palmX * 0.82 + indexTip.x * 0.18;
  const rawY = palmY * 0.82 + indexTip.y * 0.18;

  // Mirror horizontally for natural TV mirror interaction
  const mirroredX = 1 - rawX;

  // Remap comfortable inner camera work-zone so kids can reach screen corners effortlessly
  const marginX = 0.11;
  const marginTop = 0.09;
  const marginBottom = 0.15;

  const normX = (mirroredX - marginX) / (1 - marginX * 2);
  const normY = (rawY - marginTop) / (1 - marginTop - marginBottom);

  return {
    x: Math.max(0.01, Math.min(0.99, normX)),
    y: Math.max(0.01, Math.min(0.99, normY)),
  };
}

/**
 * Scale-invariant Thumb + Index pinch detector with Schmitt hysteresis.
 * Lets users optionally pinch fingers to confirm a button or slide a puzzle tile instantly.
 */
export function detectPinchGesture(landmarks: Landmark3D[], wasPinching: boolean): boolean {
  if (landmarks.length < 21) return false;
  const wrist = landmarks[0];
  const middleMcp = landmarks[9];
  const thumbTip = landmarks[4];
  const indexTip = landmarks[8];

  const palmScale = Math.max(0.05, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const pinchDist = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y);
  const ratio = pinchDist / palmScale;

  return wasPinching ? ratio < 0.48 : ratio < 0.33;
}

export interface RectBox {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * Magnetic target lookup: if the cursor is already locking onto `currentLockedId`,
 * expand its hit rectangle by `magnetPadPx` so hand micro-tremor near edges never breaks lock!
 */
export function findMagneticTarget<T extends RectBox>(
  targets: T[],
  px: number,
  py: number,
  currentLockedId: string | null,
  magnetPadPx = 20
): T | null {
  if (currentLockedId !== null) {
    for (let i = targets.length - 1; i >= 0; i--) {
      const t = targets[i];
      if (t.id === currentLockedId) {
        if (
          px >= t.left - magnetPadPx &&
          px <= t.right + magnetPadPx &&
          py >= t.top - magnetPadPx &&
          py <= t.bottom + magnetPadPx
        ) {
          return t;
        }
        break;
      }
    }
  }

  // Standard hit test (reverse order so topmost modals win)
  for (let i = targets.length - 1; i >= 0; i--) {
    const t = targets[i];
    if (px >= t.left && px <= t.right && py >= t.top && py <= t.bottom) {
      return t;
    }
  }
  return null;
}

export interface DwellLockState {
  targetId: string | null;
  progress: number; // 0..1
}

/**
 * Smooth hysteresis dwell step:
 * - Advances steadily while on the locked target.
 * - Gently decays (instead of instant 0-reset!) if cursor momentarily leaves the target.
 */
export function stepDwellLock(
  prev: DwellLockState,
  matchedId: string | null,
  dtSec: number,
  dwellDurationSec: number,
  pinchJustTriggered: boolean,
  decayRate = 1.6
): { next: DwellLockState; triggeredId: string | null } {
  const safeDwell = Math.max(0.15, dwellDurationSec);

  if (matchedId !== null) {
    if (pinchJustTriggered) {
      return {
        next: { targetId: null, progress: 0 },
        triggeredId: matchedId,
      };
    }

    if (prev.targetId === matchedId) {
      const nextProg = Math.min(1, prev.progress + dtSec / safeDwell);
      if (nextProg >= 1) {
        return {
          next: { targetId: null, progress: 0 },
          triggeredId: matchedId,
        };
      }
      return {
        next: { targetId: matchedId, progress: nextProg },
        triggeredId: null,
      };
    }

    // Switching to a brand-new target
    return {
      next: { targetId: matchedId, progress: Math.min(0.12, dtSec / safeDwell) },
      triggeredId: null,
    };
  }

  // Cursor momentarily slipped off: grace decay instead of instant wipe!
  if (prev.targetId !== null && prev.progress > 0) {
    const decayed = prev.progress - dtSec * decayRate;
    if (decayed > 0.01) {
      return {
        next: { targetId: prev.targetId, progress: decayed },
        triggeredId: null,
      };
    }
  }

  return {
    next: { targetId: null, progress: 0 },
    triggeredId: null,
  };
}
