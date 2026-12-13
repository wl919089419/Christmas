import { useEffect, useRef } from 'react';

interface Flake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
  kind: 'snow' | 'gold' | 'cyan';
  isCrystal: boolean;
}

interface DataPulse {
  side: 'left' | 'right';
  xRatio: number;
  y: number;
  len: number;
  speed: number;
  width: number;
  color: string;
}

interface TwinkleStar {
  xRatio: number;
  yRatio: number;
  size: number;
  phase: number;
  speed: number;
  color: string;
}

/**
 * Ambient Lobby TV Motion Layer:
 * Brings the full-bleed anniversary poster lobby to life with:
 * - Futuristic cyber-tech data streaks & rotating holographic rings along the left/right frosted wings
 * - Drifting Christmas snowflakes & rising champagne-gold anniversary embers
 * - Periodic twinkling 4-point diamond star glints & a gentle diagonal aurora sheen sweep
 * Carefully keeps the center poster headline & COOL mascot crisp and unobstructed.
 */
export function LobbyMotionCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const SCALE = 0.75;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * SCALE));
      canvas.height = Math.max(1, Math.round(height * SCALE));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Deterministic lightweight particle pools
    const flakes: Flake[] = Array.from({ length: 68 }, (_, i) => {
      const kind: Flake['kind'] = i < 38 ? 'snow' : i < 56 ? 'gold' : 'cyan';
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: kind === 'snow' ? 1.8 + Math.random() * 2.8 : 1.6 + Math.random() * 2.6,
        vx: (Math.random() - 0.5) * 18,
        vy: kind === 'snow' ? 22 + Math.random() * 34 : -(18 + Math.random() * 28),
        phase: Math.random() * Math.PI * 2,
        kind,
        isCrystal: kind === 'snow' && i % 4 === 0,
      };
    });

    const dataPulses: DataPulse[] = Array.from({ length: 18 }, (_, i) => {
      const side: 'left' | 'right' = i % 2 === 0 ? 'left' : 'right';
      return {
        side,
        xRatio: side === 'left' ? 0.02 + Math.random() * 0.17 : 0.81 + Math.random() * 0.17,
        y: Math.random() * height,
        len: 46 + Math.random() * 88,
        speed: (side === 'left' ? -1 : 1) * (58 + Math.random() * 75),
        width: 1.5 + Math.random() * 2.2,
        color: side === 'left' ? (i % 4 === 0 ? '#7DD3FC' : '#38BDF8') : i % 4 === 1 ? '#FDE047' : '#FB7185',
      };
    });

    const stars: TwinkleStar[] = [
      { xRatio: 0.08, yRatio: 0.24, size: 12, phase: 0.2, speed: 2.2, color: '#BAE6FD' },
      { xRatio: 0.15, yRatio: 0.48, size: 10, phase: 1.4, speed: 2.7, color: '#FEF08A' },
      { xRatio: 0.06, yRatio: 0.64, size: 14, phase: 2.8, speed: 1.9, color: '#38BDF8' },
      { xRatio: 0.21, yRatio: 0.19, size: 11, phase: 3.9, speed: 2.4, color: '#FFFFFF' },
      { xRatio: 0.91, yRatio: 0.26, size: 13, phase: 0.9, speed: 2.3, color: '#FEF08A' },
      { xRatio: 0.84, yRatio: 0.46, size: 11, phase: 2.1, speed: 2.9, color: '#FDA4AF' },
      { xRatio: 0.94, yRatio: 0.62, size: 14, phase: 4.2, speed: 2.0, color: '#FDE047' },
      { xRatio: 0.78, yRatio: 0.20, size: 10, phase: 5.1, speed: 2.6, color: '#FFFFFF' },
      { xRatio: 0.30, yRatio: 0.14, size: 9, phase: 1.8, speed: 3.1, color: '#FEF08A' },
      { xRatio: 0.70, yRatio: 0.15, size: 9, phase: 3.4, speed: 2.8, color: '#FEF08A' },
      { xRatio: 0.12, yRatio: 0.35, size: 8, phase: 4.8, speed: 2.5, color: '#7DD3FC' },
      { xRatio: 0.88, yRatio: 0.36, size: 8, phase: 0.5, speed: 2.5, color: '#FDE047' },
    ];

    let rafId = 0;
    let lastTs = 0;

    const drawHoloRing = (
      cx: number,
      cy: number,
      radius: number,
      color: string,
      timeSec: number,
      dir: number
    ) => {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(timeSec * 0.28 * dir);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.28;
      ctx.setLineDash([18, 12, 6, 12]);
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.rotate(-timeSec * 0.52 * dir);
      ctx.lineWidth = 2.4;
      ctx.globalAlpha = 0.36;
      ctx.setLineDash([28, 36]);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Soft pulsing sonar ring
      const pulse = (timeSec * 0.35 + (dir > 0 ? 0 : 0.5)) % 1;
      ctx.globalAlpha = (1 - pulse) * 0.24;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, radius * (0.55 + pulse * 0.75), 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    };

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (now - lastTs < 42) return;
      const dt = lastTs > 0 ? Math.min(0.06, (now - lastTs) / 1000) : 0.042;
      lastTs = now;
      const timeSec = now / 1000;

      ctx.clearRect(0, 0, width, height);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // 1. Rotating Holographic Cyber-Tech Rings framing Left (Cyan) & Right (Gold-Rose) frosted wings
      const ringR = Math.min(width * 0.085, 115);
      drawHoloRing(width * 0.095, height * 0.42, ringR, '#38BDF8', timeSec, 1);
      drawHoloRing(width * 0.905, height * 0.42, ringR, '#FBBF24', timeSec, -1);

      // 2. Vertical Cyber Data Light-Streams gliding along Left & Right frosted glass edges (zero gradient allocs)
      ctx.lineCap = 'round';
      for (const dp of dataPulses) {
        dp.y += dp.speed * dt;
        if (dp.speed < 0 && dp.y + dp.len < 0) dp.y = height + dp.len;
        if (dp.speed > 0 && dp.y - dp.len > height) dp.y = -dp.len;

        const x = dp.xRatio * width;
        const tailY = dp.speed < 0 ? dp.y + dp.len : dp.y - dp.len;
        const midY = (tailY + dp.y) * 0.5;

        ctx.strokeStyle = dp.color;
        ctx.lineWidth = dp.width * 0.85;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(x, tailY);
        ctx.lineTo(x, midY);
        ctx.stroke();

        ctx.lineWidth = dp.width * 1.35;
        ctx.globalAlpha = 0.72;
        ctx.beginPath();
        ctx.moveTo(x, midY);
        ctx.lineTo(x, dp.y);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 0.9;
        ctx.beginPath();
        ctx.arc(x, dp.y, dp.width * 1.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Subtle Sweeping Diagonal Holographic Sheen across the Lobby Backdrop
      const sweepPhase = (timeSec * 0.14) % 1;
      const sweepX = -width * 0.25 + sweepPhase * width * 1.5;
      ctx.fillStyle = 'rgba(254, 249, 195, 0.055)';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(sweepX - 110, 0);
      ctx.lineTo(sweepX + 35, 0);
      ctx.lineTo(sweepX - 110 + height * 0.32, height);
      ctx.lineTo(sweepX - 255 + height * 0.32, height);
      ctx.closePath();
      ctx.fill();

      // 4. Drifting Christmas Snowflakes & Rising Golden Anniversary Bokeh Embers
      for (const f of flakes) {
        f.x += (f.vx + Math.sin(timeSec * 1.1 + f.phase) * 14) * dt;
        f.y += f.vy * dt;

        if (f.y > height + 12) {
          f.y = -12;
          f.x = Math.random() * width;
        } else if (f.y < -12) {
          f.y = height + 12;
          f.x = Math.random() * width;
        }
        if (f.x < -12) f.x = width + 12;
        if (f.x > width + 12) f.x = -12;

        const centerDist = Math.abs(f.x / width - 0.5);
        const zoneAlpha = centerDist < 0.26 ? 0.42 : 0.85;
        const twinkle = 0.62 + 0.38 * Math.sin(timeSec * 2.8 + f.phase);
        ctx.globalAlpha = zoneAlpha * twinkle;

        if (f.isCrystal) {
          ctx.strokeStyle = '#E0F2FE';
          ctx.lineWidth = 1.2;
          const arm = f.r * 1.7;
          ctx.beginPath();
          ctx.moveTo(f.x - arm, f.y);
          ctx.lineTo(f.x + arm, f.y);
          ctx.moveTo(f.x, f.y - arm);
          ctx.lineTo(f.x, f.y + arm);
          const diag = arm * 0.7;
          ctx.moveTo(f.x - diag, f.y - diag);
          ctx.lineTo(f.x + diag, f.y + diag);
          ctx.moveTo(f.x - diag, f.y + diag);
          ctx.lineTo(f.x + diag, f.y - diag);
          ctx.stroke();
        } else {
          ctx.fillStyle =
            f.kind === 'snow' ? '#E0F2FE' : f.kind === 'gold' ? '#FDE047' : '#38BDF8';
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Twinkling 4-Point Diamond Star Glints framing the Lobby
      for (const st of stars) {
        const pulse = Math.max(0, Math.sin(timeSec * st.speed + st.phase));
        if (pulse < 0.15) continue;
        const sx = st.xRatio * width;
        const sy = st.yRatio * height;
        const ray = st.size * (0.45 + pulse * 0.85);

        ctx.strokeStyle = st.color;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = pulse * 0.88;
        ctx.beginPath();
        ctx.moveTo(sx - ray, sy);
        ctx.lineTo(sx + ray, sy);
        ctx.moveTo(sx, sy - ray);
        ctx.lineTo(sx, sy + ray);
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = pulse;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="lobby-motion-canvas"
      aria-hidden="true"
      className="fixed inset-0 z-[5] pointer-events-none block w-full h-full"
      style={{ contain: 'strict', transform: 'translateZ(0)' }}
    />
  );
}
