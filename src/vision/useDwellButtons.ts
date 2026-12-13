import { useEffect, useRef } from 'react';
import { visionTracker } from './cameraTracker';
import {
  findMagneticTarget,
  stepDwellLock,
  type DwellLockState,
  type RectBox,
} from './handFilter';
import { soundEngine } from '../utils/sound';

export interface DwellFeedback {
  x: number;
  y: number;
  active: boolean;
  progress: number;
  targetId: string | null;
  mode: 'camera' | 'pointer';
  showCursor: boolean;
  pinching: boolean;
  handLocked: boolean;
}

interface CachedTarget extends RectBox {
  el: HTMLElement;
  dwellMs: number;
}

/**
 * Zero-Reflow Magnetic Hand Gesture Dwell & Pinch Controller.
 * - Caches [data-dwell-id] rects every 220ms (zero 60Hz layout reflows).
 * - Uses +18px magnetic hysteresis + smooth grace decay so micro hand tremor never resets lock.
 * - Supports both steady hand hover confirmation and instant Thumb+Index pinch confirmation.
 */
export function useDwellController(
  enabled: boolean,
  dwellEnabledInPointerMode = false
): React.MutableRefObject<DwellFeedback> {
  const feedbackRef = useRef<DwellFeedback>({
    x: 0.5,
    y: 0.5,
    active: false,
    progress: 0,
    targetId: null,
    mode: 'pointer',
    showCursor: false,
    pinching: false,
    handLocked: false,
  });

  useEffect(() => {
    if (!enabled) return;

    let rafId = 0;
    let cachedTargets: CachedTarget[] = [];
    let lastCacheTs = 0;
    let lockState: DwellLockState = { targetId: null, progress: 0 };
    let hoveredEl: HTMLElement | null = null;
    let lastTriggerTs = 0;
    let lastTickTs = 0;
    let lastPinchSeq = visionTracker.getSnapshot().pinchSeq;

    const syncHoverAttr = (nextEl: HTMLElement | null) => {
      if (hoveredEl === nextEl) return;
      if (hoveredEl) {
        hoveredEl.removeAttribute('data-dwell-active');
      }
      hoveredEl = nextEl;
      if (hoveredEl) {
        hoveredEl.setAttribute('data-dwell-active', 'true');
      }
    };

    const refreshTargetCache = (now: number) => {
      lastCacheTs = now;
      const nodes = document.querySelectorAll<HTMLElement>('[data-dwell-id]');
      const next: CachedTarget[] = [];
      for (let i = 0; i < nodes.length; i++) {
        const el = nodes[i];
        if (el.hasAttribute('disabled')) continue;
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        next.push({
          el,
          id: el.dataset.dwellId || '',
          dwellMs: Number(el.dataset.dwellMs) || 850,
          left: r.left,
          right: r.right,
          top: r.top,
          bottom: r.bottom,
        });
      }
      cachedTargets = next;
    };

    const invalidateCache = () => {
      lastCacheTs = 0;
    };

    window.addEventListener('resize', invalidateCache);
    window.addEventListener('click', invalidateCache, true);

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (now - lastTickTs < 32) return;
      const dtSec = lastTickTs > 0 ? Math.min(0.08, (now - lastTickTs) / 1000) : 0.032;
      lastTickTs = now;

      const snap = visionTracker.getSnapshot();
      const isCamera = snap.mode === 'camera' && snap.cameraReady;
      const allowAutoDwell = isCamera ? snap.active : dwellEnabledInPointerMode && snap.active;

      const pinchEdge = snap.pinchSeq !== lastPinchSeq;
      lastPinchSeq = snap.pinchSeq;

      let matched: CachedTarget | null = null;
      if (allowAutoDwell && now - lastTriggerTs > 580) {
        if (now - lastCacheTs > 220) {
          refreshTargetCache(now);
        }
        const px = snap.cursorX * window.innerWidth;
        const py = snap.cursorY * window.innerHeight;
        // +18px magnetic hysteresis prevents edge tremor from breaking button lock
        matched = findMagneticTarget(cachedTargets, px, py, lockState.targetId, 18);
      }

      const dwellSec = (matched?.dwellMs ?? 850) / 1000;
      const { next, triggeredId } = stepDwellLock(
        lockState,
        matched?.id ?? null,
        dtSec,
        dwellSec,
        pinchEdge && matched !== null,
        1.8
      );
      lockState = next;

      if (triggeredId !== null && matched) {
        const targetEl = matched.el;
        lastTriggerTs = now;
        syncHoverAttr(null);
        lastCacheTs = 0;
        soundEngine.playDwellConfirm();
        targetEl.click();
      } else {
        const activeTarget =
          lockState.targetId !== null
            ? cachedTargets.find((t) => t.id === lockState.targetId)?.el ?? null
            : null;
        syncHoverAttr(activeTarget);
      }

      feedbackRef.current = {
        x: snap.cursorX,
        y: snap.cursorY,
        active: snap.active,
        progress: lockState.progress,
        targetId: lockState.targetId,
        mode: snap.mode,
        showCursor: (isCamera || dwellEnabledInPointerMode) && snap.active,
        pinching: snap.pinching,
        handLocked: snap.handLocked,
      };
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      syncHoverAttr(null);
      window.removeEventListener('resize', invalidateCache);
      window.removeEventListener('click', invalidateCache, true);
    };
  }, [enabled, dwellEnabledInPointerMode]);

  return feedbackRef;
}
