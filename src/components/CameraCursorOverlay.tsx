import { useEffect, useRef } from 'react';
import type { DwellFeedback } from '../vision/useDwellButtons';

/**
 * GPU-composited holographic hand-tracking cursor and radial dwell-lock ring.
 * Applies silky sub-pixel visual interpolation on top of the One-Euro hand filter
 * so cursor movement is 100% twitch-free across 60Hz/120Hz lobby displays.
 */
export function CameraCursorOverlay({
  feedbackRef,
}: {
  feedbackRef: React.MutableRefObject<DwellFeedback>;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const coreRef = useRef<SVGCircleElement | null>(null);
  const labelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let lastVisible = false;
    let renderX = -1;
    let renderY = -1;
    let lastWrittenX = -999;
    let lastWrittenY = -999;
    let lastProg = -1;
    let lastPinch = false;
    const circumference = 2 * Math.PI * 24;

    const tick = () => {
      rafId = requestAnimationFrame(tick);
      const fb = feedbackRef.current;
      const el = wrapRef.current;
      const ring = ringRef.current;
      const core = coreRef.current;
      const lbl = labelRef.current;

      const visible = fb.showCursor;
      if (!visible && !lastVisible) return;

      if (el) {
        if (visible !== lastVisible) {
          el.style.opacity = visible ? '1' : '0';
          lastVisible = visible;
          if (visible) {
            renderX = fb.x * window.innerWidth;
            renderY = fb.y * window.innerHeight;
          }
        }
        if (visible) {
          const targetX = fb.x * window.innerWidth;
          const targetY = fb.y * window.innerHeight;
          const dist = Math.hypot(targetX - renderX, targetY - renderY);

          if (renderX < 0 || dist > 220) {
            renderX = targetX;
            renderY = targetY;
          } else if (dist > 0.6) {
            // Smooth visual damping: crisp when sweeping, rock-steady when holding
            const follow = dist > 28 ? 0.55 : fb.progress > 0.05 ? 0.22 : 0.36;
            renderX += (targetX - renderX) * follow;
            renderY += (targetY - renderY) * follow;
          }

          const rx = Math.round(renderX);
          const ry = Math.round(renderY);
          if (rx !== lastWrittenX || ry !== lastWrittenY) {
            el.style.transform = `translate3d(${rx - 30}px, ${ry - 30}px, 0)`;
            lastWrittenX = rx;
            lastWrittenY = ry;
          }
        }
      }

      if (core && fb.pinching !== lastPinch) {
        core.setAttribute('fill', fb.pinching ? '#10B981' : '#00A8E8');
        core.setAttribute('r', fb.pinching ? '8' : '5.5');
        lastPinch = fb.pinching;
      }

      if (ring && Math.abs(fb.progress - lastProg) > 0.005) {
        const dashOffset = circumference * (1 - fb.progress);
        ring.style.strokeDashoffset = String(dashOffset);
        if (lbl) {
          lbl.style.opacity = fb.progress > 0.08 ? '1' : '0';
        }
        lastProg = fb.progress;
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [feedbackRef]);

  const circumference = 2 * Math.PI * 24;

  return (
    <div
      ref={wrapRef}
      aria-hidden="true"
      className="fixed top-0 left-0 z-50 pointer-events-none will-change-transform"
      style={{ opacity: 0, width: 60, height: 60 }}
    >
      <svg viewBox="0 0 60 60" className="w-[60px] h-[60px]">
        <circle
          cx="30"
          cy="30"
          r="24"
          fill="rgba(0, 168, 232, 0.14)"
          stroke="rgba(125, 211, 252, 0.6)"
          strokeWidth="2"
        />
        <circle
          ref={ringRef}
          cx="30"
          cy="30"
          r="24"
          fill="none"
          stroke="#FBBF24"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference}
          transform="rotate(-90 30 30)"
        />
        <circle
          ref={coreRef}
          cx="30"
          cy="30"
          r="5.5"
          fill="#00A8E8"
          stroke="#FFFFFF"
          strokeWidth="2"
        />
      </svg>
      <div
        ref={labelRef}
        className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-extrabold text-amber-300 hud-text-stroke"
        style={{ opacity: 0 }}
      >
        手势锁定中
      </div>
    </div>
  );
}
