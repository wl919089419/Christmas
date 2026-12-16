import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import type { VisionMode, VisionSensitivity } from '../game/types';
import {
  HAND_FILTER_PRESETS,
  OneEuroFilter2D,
  detectPinchGesture,
  extractStableHandAnchor,
  type Landmark3D,
} from './handFilter';

export interface TrailSample {
  x: number;
  y: number;
  t: number;
}

export interface TrackedHand {
  x: number;
  y: number;
  speed: number;
  pinching: boolean;
}

export type HandEngineStatus = 'idle' | 'loading' | 'ready' | 'fallback';

export interface VisionSnapshot {
  mode: VisionMode;
  sensitivity: VisionSensitivity;
  cameraReady: boolean;
  cameraError: string | null;
  handEngineStatus: HandEngineStatus;
  handDetected: boolean;
  handCount: number;
  cursorX: number;
  cursorY: number;
  vx: number;
  vy: number;
  speed: number;
  active: boolean;
  handLocked: boolean;
  pinching: boolean;
  pinchSeq: number;
  hands: TrackedHand[];
  trail: TrailSample[];
}

const PROC_W = 80;
const PROC_H = 60;
const GRID_COLS = 16;
const GRID_ROWS = 12;

const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FALLBACK_DIFF: Record<VisionSensitivity, number> = {
  low: 32,
  medium: 22,
  high: 15,
};

/**
 * True AI Hand-Landmark Vision Tracker powered by self-hosted MediaPipe HandLandmarker.
 * - Tracks 21-point human hand landmarks ONLY (completely ignores head, face, and body movement).
 * - Filters hand cursor coordinates via an adaptive One-Euro Filter + micro-deadzone so holding
 *   a hand over a Klotski tile or button is rock-steady with zero twitching.
 * - Supports up to 2 hands simultaneously (dual-hand Whack-a-Bot & Neon Code Slash) and
 *   thumb+index pinch instant confirmation.
 */
class CameraVisionTracker {
  private video: HTMLVideoElement | null = null;
  private stream: MediaStream | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private handEngineStatus: HandEngineStatus = 'idle';
  private engineInitPromise: Promise<void> | null = null;
  private lastVideoTime = -1;

  // Dedicated lightweight offscreen canvas for fast AI hand inference even on 1080p/4K webcams
  private aiCanvas: HTMLCanvasElement | null = null;
  private aiCtx: CanvasRenderingContext2D | null = null;

  // Fallback frame-diff buffers (used only if AI HandLandmarker fails to initialize)
  private procCanvas: HTMLCanvasElement | null = null;
  private procCtx: CanvasRenderingContext2D | null = null;
  private prevLuma = new Uint8Array(PROC_W * PROC_H);
  private currLuma = new Uint8Array(PROC_W * PROC_H);
  private hasPrevFrame = false;
  private energyGrid = new Float32Array(GRID_COLS * GRID_ROWS);
  private pointerEnergyGrid = new Float32Array(GRID_COLS * GRID_ROWS);
  private cellCounts = new Uint16Array(GRID_COLS * GRID_ROWS);

  private primaryFilter = new OneEuroFilter2D(HAND_FILTER_PRESETS.medium);
  private secondaryFilter = new OneEuroFilter2D(HAND_FILTER_PRESETS.medium);

  private mode: VisionMode = 'pointer';
  private sensitivity: VisionSensitivity = 'medium';
  private cameraReady = false;
  private cameraError: string | null = null;

  private cursorX = 0.5;
  private cursorY = 0.5;
  private prevCursorX = 0.5;
  private prevCursorY = 0.5;
  private vx = 0;
  private vy = 0;
  private speed = 0;
  private active = false;
  private handLocked = false;
  private handDetected = false;
  private handCount = 0;
  private pinching = false;
  private pinchSeq = 0;
  private lastPinchTriggerTs = 0;
  private lastHandSeenTs = 0;

  private trackedHands: TrackedHand[] = [];
  private prevSecondaryX = 0.5;
  private prevSecondaryY = 0.5;
  private latestLandmarks: Landmark3D[][] = [];

  private pointerX = 0.5;
  private pointerY = 0.5;
  private pointerActive = false;
  private pointerLastTs = 0;
  private pointerDown = false;

  private trail: TrailSample[] = [];
  private rafId: number | null = null;
  private lastLoopTs = 0;
  private started = false;

  private listeners = new Set<() => void>();

  public start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    this.aiCanvas = document.createElement('canvas');
    this.aiCanvas.width = 512;
    this.aiCanvas.height = 288;
    this.aiCtx = this.aiCanvas.getContext('2d');

    this.procCanvas = document.createElement('canvas');
    this.procCanvas.width = PROC_W;
    this.procCanvas.height = PROC_H;
    this.procCtx = this.procCanvas.getContext('2d', { willReadFrequently: true });

    window.addEventListener('pointermove', this.handlePointerMove, { passive: true });
    window.addEventListener('pointerdown', this.handlePointerDown, { passive: true });
    window.addEventListener('pointerup', this.handlePointerUp, { passive: true });
    window.addEventListener('blur', this.handleWindowBlur);

    this.rafId = requestAnimationFrame(this.loop);
    void this.enableCamera();
  }

  public stop(): void {
    if (!this.started) return;
    this.started = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    this.releaseCamera();
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  public setSensitivity(level: VisionSensitivity): void {
    this.sensitivity = level;
    const preset = HAND_FILTER_PRESETS[level];
    this.primaryFilter.setConfig(preset);
    this.secondaryFilter.setConfig(preset);
    this.notify();
  }

  public cycleSensitivity(): void {
    const order: VisionSensitivity[] = ['low', 'medium', 'high'];
    const idx = order.indexOf(this.sensitivity);
    this.setSensitivity(order[(idx + 1) % order.length]);
  }

  private initHandLandmarker(): Promise<void> {
    if (this.handLandmarker) return Promise.resolve();
    if (this.engineInitPromise) return this.engineInitPromise;

    this.handEngineStatus = 'loading';
    this.notify();

    this.engineInitPromise = (async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
        try {
          this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.48,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
        } catch {
          // Graceful CPU delegate fallback for kiosks without WebGL2 GPU acceleration
          this.handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath: '/mediapipe/hand_landmarker.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.48,
            minHandPresenceConfidence: 0.45,
            minTrackingConfidence: 0.45,
          });
        }
        this.handEngineStatus = 'ready';
        this.notify();
      } catch {
        this.handLandmarker = null;
        this.handEngineStatus = 'fallback';
        this.notify();
      }
    })();

    return this.engineInitPromise;
  }

  private enablingPromise: Promise<boolean> | null = null;

  public async enableCamera(): Promise<boolean> {
    if (this.enablingPromise) {
      return this.enablingPromise;
    }

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      this.cameraReady = false;
      this.cameraError = '当前为 HTTP 非安全访问，请改用 https:// 域名打开以启用摄像头';
      this.mode = 'pointer';
      this.notify();
      return false;
    }

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      this.cameraReady = false;
      this.cameraError = '当前浏览器不支持摄像头接口，请使用新版 Chrome / Edge 并通过 HTTPS 访问';
      this.mode = 'pointer';
      this.notify();
      return false;
    }

    if (this.cameraReady && this.stream) {
      this.mode = 'camera';
      this.cameraError = null;
      if (this.video && this.video.paused) {
        void this.video.play().catch(() => {});
      }
      this.notify();
      void this.initHandLandmarker();
      return true;
    }

    this.enablingPromise = (async () => {
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: 'user',
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              frameRate: { ideal: 30 },
            },
            audio: false,
          });
        } catch (firstErr) {
          const name = firstErr instanceof DOMException ? firstErr.name : '';
          // Retry with minimal constraints for USB / TV webcams that reject facingMode or resolution hints
          if (
            name === 'OverconstrainedError' ||
            name === 'ConstraintNotSatisfiedError' ||
            name === 'NotFoundError' ||
            name === 'AbortError'
          ) {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } else {
            throw firstErr;
          }
        }

        const video = document.createElement('video');
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        video.setAttribute('playsinline', 'true');
        video.setAttribute('muted', 'true');

        try {
          await video.play();
        } catch {
          // Some browsers defer autoplay until user interaction; stream is still active
        }

        this.stream = stream;
        this.video = video;
        this.lastVideoTime = -1;
        this.hasPrevFrame = false;
        this.cameraReady = true;
        this.cameraError = null;
        this.mode = 'camera';
        this.primaryFilter.reset(0.5, 0.5);
        this.secondaryFilter.reset(0.5, 0.5);
        this.notify();

        // Load self-hosted MediaPipe HandLandmarker model immediately
        void this.initHandLandmarker();
        return true;
      } catch (err) {
        const name = err instanceof DOMException ? err.name : '';
        let reason = '摄像头启用失败，请检查浏览器权限与设备连接';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          reason = '摄像头权限被拒绝，请在浏览器地址栏左侧允许此网站使用摄像头';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          reason = '未检测到可用摄像头设备，请检查 USB 摄像头连接';
        } else if (name === 'NotReadableError' || name === 'TrackStartError') {
          reason = '摄像头正被其他软件占用，请关闭占用摄像头的程序后重试';
        } else if (name === 'SecurityError') {
          reason = '安全策略阻止调用摄像头，请确认通过 https:// 顶层窗口访问';
        }

        this.cameraReady = false;
        this.cameraError = reason;
        this.mode = 'pointer';
        this.notify();
        return false;
      } finally {
        this.enablingPromise = null;
      }
    })();

    return this.enablingPromise;
  }

  public setMode(mode: VisionMode): void {
    if (mode === 'camera') {
      void this.enableCamera();
    } else {
      this.mode = 'pointer';
      this.notify();
    }
  }

  public toggleMode(): void {
    if (this.mode === 'camera') {
      this.setMode('pointer');
    } else {
      this.setMode('camera');
    }
  }

  public getMediaStream(): MediaStream | null {
    return this.cameraReady ? this.stream : null;
  }

  private releaseCamera(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.video = null;
    this.cameraReady = false;
    this.hasPrevFrame = false;
    this.latestLandmarks = [];
    this.trackedHands = [];
    this.handDetected = false;
    this.handCount = 0;
  }

  private handleWindowBlur = (): void => {
    this.pointerDown = false;
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.pointerDown = true;
    this.handlePointerMove(e);
  };

  private handlePointerUp = (): void => {
    this.pointerDown = false;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const nx = Math.max(0, Math.min(1, e.clientX / w));
    const ny = Math.max(0, Math.min(1, e.clientY / h));

    const dx = nx - this.pointerX;
    const dy = ny - this.pointerY;
    const dist = Math.hypot(dx, dy);

    this.pointerX = nx;
    this.pointerY = ny;
    this.pointerActive = true;
    this.pointerLastTs = performance.now();

    const gc = Math.min(GRID_COLS - 1, Math.max(0, Math.floor(nx * GRID_COLS)));
    const gr = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(ny * GRID_ROWS)));
    const energy = Math.min(1, 0.36 + dist * 11 + (this.pointerDown ? 0.5 : 0));
    this.pointerEnergyGrid[gr * GRID_COLS + gc] = Math.max(
      this.pointerEnergyGrid[gr * GRID_COLS + gc],
      energy
    );
  };

  private loop = (now: number): void => {
    if (!this.started) return;
    this.rafId = requestAnimationFrame(this.loop);

    // Steady ~30fps vision cadence for silky performance and low CPU load
    if (now - this.lastLoopTs < 32) return;
    this.lastLoopTs = now;

    // Fast decay on pointer energy grid
    for (let i = 0; i < this.pointerEnergyGrid.length; i++) {
      this.pointerEnergyGrid[i] *= 0.74;
    }

    if (this.mode === 'camera' && this.cameraReady && this.video && this.video.readyState >= 2) {
      if (this.handEngineStatus === 'ready' && this.handLandmarker) {
        this.processAiHandFrame(now);
      } else if (this.handEngineStatus === 'fallback') {
        this.processFallbackCameraFrame(now);
      } else {
        // Model still loading (~0.5s): keep cursor cleanly idle (never track head!)
        this.active = false;
        this.handDetected = false;
        this.handCount = 0;
        this.trackedHands = [];
        this.latestLandmarks = [];
      }
    } else {
      this.processPointerFrame(now);
    }

    const dvx = this.cursorX - this.prevCursorX;
    const dvy = this.cursorY - this.prevCursorY;
    this.vx = this.vx * 0.4 + dvx * 0.6;
    this.vy = this.vy * 0.4 + dvy * 0.6;
    this.speed = Math.min(1, Math.hypot(this.vx, this.vy) * 30);
    this.prevCursorX = this.cursorX;
    this.prevCursorY = this.cursorY;

    if (this.active) {
      this.trail.push({ x: this.cursorX, y: this.cursorY, t: now });
      if (this.trail.length > 16) this.trail.shift();
    }
    while (this.trail.length > 0 && now - this.trail[0].t > 240) {
      this.trail.shift();
    }
  };

  private processPointerFrame(now: number): void {
    const smooth = 0.68;
    this.cursorX += (this.pointerX - this.cursorX) * smooth;
    this.cursorY += (this.pointerY - this.cursorY) * smooth;
    this.active = this.pointerActive && now - this.pointerLastTs < 4800;
    this.handLocked = this.active && this.speed < 0.06;
    this.handDetected = false;
    this.handCount = 0;
    this.pinching = false;
    this.trackedHands = this.active
      ? [{ x: this.cursorX, y: this.cursorY, speed: this.speed, pinching: this.pointerDown }]
      : [];
    this.latestLandmarks = [];
  }

  /**
   * True MediaPipe AI Hand-Landmark pipeline:
   * Recognizes ONLY real human hands—head nodding or walking past NEVER moves the cursor!
   */
  private processAiHandFrame(now: number): void {
    if (!this.handLandmarker || !this.video) return;

    // Gentle decay on hand energy grid
    for (let i = 0; i < this.energyGrid.length; i++) {
      this.energyGrid[i] *= 0.62;
    }

    if (this.video.currentTime === this.lastVideoTime) {
      return;
    }
    this.lastVideoTime = this.video.currentTime;

    let detectedHands: Landmark3D[][] = [];
    try {
      let source: HTMLCanvasElement | HTMLVideoElement = this.video;
      if (this.aiCanvas && this.aiCtx) {
        const vw = this.video.videoWidth || 1280;
        const vh = this.video.videoHeight || 720;
        const targetW = 512;
        const targetH = Math.max(180, Math.round((vh / Math.max(1, vw)) * targetW));
        if (this.aiCanvas.width !== targetW || this.aiCanvas.height !== targetH) {
          this.aiCanvas.width = targetW;
          this.aiCanvas.height = targetH;
        }
        this.aiCtx.drawImage(this.video, 0, 0, targetW, targetH);
        source = this.aiCanvas;
      }
      const result = this.handLandmarker.detectForVideo(source, now);
      detectedHands = result.landmarks ?? [];
    } catch {
      return;
    }

    this.latestLandmarks = detectedHands;
    this.handCount = detectedHands.length;

    if (detectedHands.length === 0) {
      this.handDetected = false;
      this.pinching = false;
      this.trackedHands = [];

      // Keep cursor calmly in place for 550ms grace window if hand blurs for a few frames
      const missingMs = now - this.lastHandSeenTs;
      if (missingMs < 550 && this.lastHandSeenTs > 0) {
        this.active = true;
        this.handLocked = true;
      } else {
        this.active = false;
        this.handLocked = false;
      }
      return;
    }

    this.handDetected = true;
    const isFreshAppearance = now - this.lastHandSeenTs > 650;
    this.lastHandSeenTs = now;

    // Extract mirrored palm anchors for all detected hands
    const rawAnchors = detectedHands.map((lms) => extractStableHandAnchor(lms));

    // Keep primary hand identity consistent when 2 hands are visible (nearest to current cursor)
    let primaryIdx = 0;
    if (rawAnchors.length > 1 && !isFreshAppearance) {
      const d0 = Math.hypot(rawAnchors[0].x - this.cursorX, rawAnchors[0].y - this.cursorY);
      const d1 = Math.hypot(rawAnchors[1].x - this.cursorX, rawAnchors[1].y - this.cursorY);
      primaryIdx = d1 < d0 ? 1 : 0;
    }

    const primaryRaw = rawAnchors[primaryIdx];
    const tsSec = now / 1000;
    if (isFreshAppearance) {
      this.primaryFilter.reset(primaryRaw.x, primaryRaw.y);
    }

    const filteredPrimary = this.primaryFilter.filter(primaryRaw.x, primaryRaw.y, tsSec);
    this.cursorX = filteredPrimary.x;
    this.cursorY = filteredPrimary.y;
    this.active = true;

    const wasPinching = this.pinching;
    const nowPinching = detectPinchGesture(detectedHands[primaryIdx], wasPinching);
    this.pinching = nowPinching;
    if (nowPinching && !wasPinching && now - this.lastPinchTriggerTs > 420) {
      this.pinchSeq++;
      this.lastPinchTriggerTs = now;
    }

    const primarySpeed = Math.min(
      1,
      Math.hypot(this.cursorX - this.prevCursorX, this.cursorY - this.prevCursorY) * 30
    );
    this.handLocked = primarySpeed < 0.08;

    const nextTracked: TrackedHand[] = [
      {
        x: this.cursorX,
        y: this.cursorY,
        speed: primarySpeed,
        pinching: nowPinching,
      },
    ];
    this.stampHandEnergy(this.cursorX, this.cursorY, Math.max(0.52, Math.min(1, 0.45 + primarySpeed * 0.9)));

    // Secondary hand support (great for 2-hand Whack-a-Bot & Neon Code Slash!)
    if (detectedHands.length > 1) {
      const secIdx = primaryIdx === 0 ? 1 : 0;
      const secRaw = rawAnchors[secIdx];
      const filteredSec = this.secondaryFilter.filter(secRaw.x, secRaw.y, tsSec);
      const secSpeed = Math.min(
        1,
        Math.hypot(filteredSec.x - this.prevSecondaryX, filteredSec.y - this.prevSecondaryY) * 30
      );
      this.prevSecondaryX = filteredSec.x;
      this.prevSecondaryY = filteredSec.y;
      const secPinch = detectPinchGesture(detectedHands[secIdx], false);
      nextTracked.push({
        x: filteredSec.x,
        y: filteredSec.y,
        speed: secSpeed,
        pinching: secPinch,
      });
      this.stampHandEnergy(filteredSec.x, filteredSec.y, Math.max(0.52, Math.min(1, 0.45 + secSpeed * 0.9)));
    }

    this.trackedHands = nextTracked;
  }

  private stampHandEnergy(nx: number, ny: number, strength: number): void {
    const gc = Math.min(GRID_COLS - 1, Math.max(0, Math.floor(nx * GRID_COLS)));
    const gr = Math.min(GRID_ROWS - 1, Math.max(0, Math.floor(ny * GRID_ROWS)));
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        const r = gr + dr;
        const c = gc + dc;
        if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) continue;
        const falloff = dr === 0 && dc === 0 ? 1 : 0.65;
        const idx = r * GRID_COLS + c;
        this.energyGrid[idx] = Math.max(this.energyGrid[idx], strength * falloff);
      }
    }
  }

  /**
   * Safety fallback if MediaPipe WASM cannot initialize:
   * Uses frame-difference with explicit top-center head exclusion + One-Euro filtering.
   */
  private processFallbackCameraFrame(now: number): void {
    if (!this.procCtx || !this.video) return;

    this.procCtx.drawImage(this.video, 0, 0, PROC_W, PROC_H);
    const data = this.procCtx.getImageData(0, 0, PROC_W, PROC_H).data;

    this.energyGrid.fill(0);
    this.cellCounts.fill(0);

    const diffThreshold = FALLBACK_DIFF[this.sensitivity];
    const cellW = PROC_W / GRID_COLS;
    const cellH = PROC_H / GRID_ROWS;

    for (let y = 0; y < PROC_H; y++) {
      const gr = Math.min(GRID_ROWS - 1, (y / cellH) | 0);
      const rowOffset = y * PROC_W;
      for (let x = 0; x < PROC_W; x++) {
        const pIdx = rowOffset + x;
        const o = pIdx << 2;
        const luma = (data[o] * 77 + data[o + 1] * 150 + data[o + 2] * 29) >> 8;
        this.currLuma[pIdx] = luma;

        if (this.hasPrevFrame) {
          const diff = Math.abs(luma - this.prevLuma[pIdx]);
          if (diff > diffThreshold) {
            const mirroredX = PROC_W - 1 - x;
            const gc = Math.min(GRID_COLS - 1, (mirroredX / cellW) | 0);
            const cellIdx = gr * GRID_COLS + gc;
            this.energyGrid[cellIdx] += Math.min(1, (diff - diffThreshold + 4) / 70);
            this.cellCounts[cellIdx]++;
          }
        }
      }
    }

    const tmp = this.prevLuma;
    this.prevLuma = this.currLuma;
    this.currLuma = tmp;
    this.hasPrevFrame = true;

    const normDiv = cellW * cellH * 0.42;
    let maxEnergy = 0;
    for (let i = 0; i < this.energyGrid.length; i++) {
      const val = this.cellCounts[i] > 0 ? Math.min(1, this.energyGrid[i] / normDiv) : 0;
      this.energyGrid[i] = val;
      if (val > maxEnergy) maxEnergy = val;
    }

    if (maxEnergy > 0.16) {
      const cutoff = maxEnergy * 0.55;
      let weightedX = 0;
      let weightedY = 0;
      let totalW = 0;

      for (let r = 0; r < GRID_ROWS; r++) {
        const ny = (r + 0.5) / GRID_ROWS;
        for (let c = 0; c < GRID_COLS; c++) {
          const nx = (c + 0.5) / GRID_COLS;
          // Suppress top-center head/face zone so nodding doesn't hijack the cursor
          const inHeadZone = nx > 0.32 && nx < 0.68 && ny < 0.44;
          const e = this.energyGrid[r * GRID_COLS + c] * (inHeadZone ? 0.15 : 1);
          if (e >= cutoff) {
            const w = e * e;
            weightedX += nx * w;
            weightedY += ny * w;
            totalW += w;
          }
        }
      }

      if (totalW > 0.02) {
        const rawX = Math.max(0.02, Math.min(0.98, weightedX / totalW));
        const rawY = Math.max(0.02, Math.min(0.98, weightedY / totalW));
        const filtered = this.primaryFilter.filter(rawX, rawY, now / 1000);
        this.cursorX = filtered.x;
        this.cursorY = filtered.y;
        this.lastHandSeenTs = now;
        this.active = true;
        this.handDetected = true;
        this.handCount = 1;
        this.handLocked = this.speed < 0.08;
        this.trackedHands = [{ x: this.cursorX, y: this.cursorY, speed: this.speed, pinching: false }];
        return;
      }
    }

    const idleMs = now - this.lastHandSeenTs;
    if (idleMs < 3500 && this.lastHandSeenTs > 0) {
      this.active = true;
      this.handLocked = true;
    } else {
      this.active = false;
      this.handLocked = false;
      this.handDetected = false;
      this.handCount = 0;
      this.trackedHands = [];
    }
  }

  public getSnapshot(): VisionSnapshot {
    return {
      mode: this.mode,
      sensitivity: this.sensitivity,
      cameraReady: this.cameraReady,
      cameraError: this.cameraError,
      handEngineStatus: this.handEngineStatus,
      handDetected: this.handDetected,
      handCount: this.handCount,
      cursorX: this.cursorX,
      cursorY: this.cursorY,
      vx: this.vx,
      vy: this.vy,
      speed: this.speed,
      active: this.active,
      handLocked: this.handLocked,
      pinching: this.pinching,
      pinchSeq: this.pinchSeq,
      hands: this.trackedHands,
      trail: this.trail,
    };
  }

  public getRegionEnergy(nx: number, ny: number, nw: number, nh: number): number {
    const grid =
      this.mode === 'camera' && this.cameraReady ? this.energyGrid : this.pointerEnergyGrid;
    const c0 = Math.max(0, (nx * GRID_COLS) | 0);
    const c1 = Math.min(GRID_COLS - 1, ((nx + nw) * GRID_COLS) | 0);
    const r0 = Math.max(0, (ny * GRID_ROWS) | 0);
    const r1 = Math.min(GRID_ROWS - 1, ((ny + nh) * GRID_ROWS) | 0);

    let peak = 0;
    let sum = 0;
    let count = 0;
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const v = grid[r * GRID_COLS + c];
        if (v > peak) peak = v;
        sum += v;
        count++;
      }
    }
    if (count === 0) return 0;
    return Math.min(1, peak * 0.74 + (sum / count) * 0.42);
  }

  /**
   * Draws the live mirrored camera calibration monitor with glowing 21-point AI hand skeletons!
   */
  public drawMotionMonitor(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const scale = Math.max(1, w / 96);
    ctx.fillStyle = '#071226';
    ctx.fillRect(0, 0, w, h);

    if (this.cameraReady && this.video && this.video.readyState >= 2) {
      const vw = this.video.videoWidth || 1280;
      const vh = this.video.videoHeight || 720;
      const videoAspect = vw / Math.max(1, vh);
      const canvasAspect = w / Math.max(1, h);

      let sx = 0;
      let sy = 0;
      let sw = vw;
      let sh = vh;
      if (videoAspect > canvasAspect) {
        sw = vh * canvasAspect;
        sx = (vw - sw) / 2;
      } else {
        sh = vw / canvasAspect;
        sy = (vh - sh) / 2;
      }

      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.video, sx, sy, sw, sh, 0, 0, w, h);
      ctx.restore();

      // Draw live 21-point hand skeleton overlay aligned accurately with the cover-cropped frame
      if (this.latestLandmarks.length > 0) {
        const mapX = (lx: number) => (1 - (lx * vw - sx) / sw) * w;
        const mapY = (ly: number) => ((ly * vh - sy) / sh) * h;

        for (const lms of this.latestLandmarks) {
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
          ctx.lineWidth = 1.6 * scale;
          ctx.beginPath();
          for (const [a, b] of HAND_CONNECTIONS) {
            const pa = lms[a];
            const pb = lms[b];
            if (!pa || !pb) continue;
            ctx.moveTo(mapX(pa.x), mapY(pa.y));
            ctx.lineTo(mapX(pb.x), mapY(pb.y));
          }
          ctx.stroke();

          ctx.fillStyle = '#FBBF24';
          for (let i = 0; i < lms.length; i++) {
            const p = lms[i];
            const r = (i === 8 || i === 4 || i === 9 ? 2.4 : 1.4) * scale;
            ctx.beginPath();
            ctx.arc(mapX(p.x), mapY(p.y), r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    } else {
      // Clean cyber radar grid when simulating without hardware camera
      ctx.strokeStyle = 'rgba(0, 168, 232, 0.28)';
      ctx.lineWidth = Math.max(1, 0.9 * scale);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.25, 0, Math.PI * 2);
      ctx.arc(w / 2, h / 2, Math.min(w, h) * 0.44, 0, Math.PI * 2);
      ctx.moveTo(w / 2, 4 * scale);
      ctx.lineTo(w / 2, h - 4 * scale);
      ctx.moveTo(4 * scale, h / 2);
      ctx.lineTo(w - 4 * scale, h / 2);
      ctx.stroke();
    }

    // Draw tracked hand crosshair
    if (this.active) {
      const cx = this.cursorX * w;
      const cy = this.cursorY * h;
      ctx.strokeStyle = this.pinching ? '#10B981' : this.handLocked ? '#FBBF24' : '#38BDF8';
      ctx.lineWidth = 1.8 * scale;
      ctx.beginPath();
      ctx.arc(cx, cy, 6.2 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  public captureVictorySelfie(): string | null {
    if (!this.cameraReady || !this.video || this.video.readyState < 2) return null;
    try {
      const size = 320;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      const vw = this.video.videoWidth || 1280;
      const vh = this.video.videoHeight || 720;
      const side = Math.min(vw, vh);
      const sx = (vw - side) / 2;
      const sy = (vh - side) / 2;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.translate(size, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(this.video, sx, sy, side, side, 0, 0, size, size);
      return canvas.toDataURL('image/jpeg', 0.86);
    } catch {
      return null;
    }
  }
}

export const visionTracker = new CameraVisionTracker();
