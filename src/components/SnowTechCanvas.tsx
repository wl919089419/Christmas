import { useEffect, useRef } from 'react';

interface Snowflake {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  rot: number;
  vrot: number;
  tech: boolean;
}

const POOL_SIZE = 36;

/**
 * Ambient 10th-Anniversary Cyber-Christmas background.
 * Uses pure CSS radial/blueprint backdrop (zero per-frame full-screen fill) + lightweight
 * transparent snowflake canvas that pauses during active 60fps action games so gameplay stays butter-smooth.
 */
export function SnowTechCanvas({ paused = false }: { paused?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const flakes: Snowflake[] = Array.from({ length: POOL_SIZE }, (_, i) => ({
      x: Math.random(),
      y: Math.random(),
      r: 2 + Math.random() * 4,
      vx: (Math.random() - 0.5) * 0.015,
      vy: 0.02 + Math.random() * 0.036,
      alpha: 0.25 + Math.random() * 0.45,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.9,
      tech: i % 4 === 0,
    }));

    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
    };

    resize();
    window.addEventListener('resize', resize);

    let rafId = 0;
    let lastDrawTs = 0;
    let lastSimTs = performance.now();

    const draw = (now: number) => {
      rafId = requestAnimationFrame(draw);
      if (pausedRef.current) return;
      if (now - lastDrawTs < 40) return; // Lightweight 25fps ambient snow
      lastDrawTs = now;

      const dt = Math.min(0.05, (now - lastSimTs) / 1000);
      lastSimTs = now;

      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < POOL_SIZE; i++) {
        const f = flakes[i];
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rot += f.vrot * dt;

        if (f.y > 1.04) {
          f.y = -0.04;
          f.x = Math.random();
        }
        if (f.x < -0.04) f.x = 1.04;
        if (f.x > 1.04) f.x = -0.04;

        const px = f.x * width;
        const py = f.y * height;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(f.rot);
        ctx.globalAlpha = f.alpha;

        if (f.tech) {
          ctx.strokeStyle = i % 8 === 0 ? '#FBBF24' : '#7DD3FC';
          ctx.lineWidth = 1.25;
          ctx.beginPath();
          for (let b = 0; b < 3; b++) {
            const ang = (b * Math.PI) / 3;
            const dx = Math.cos(ang) * f.r * 1.4;
            const dy = Math.sin(ang) * f.r * 1.4;
            ctx.moveTo(-dx, -dy);
            ctx.lineTo(dx, dy);
          }
          ctx.stroke();
        } else {
          ctx.fillStyle = '#E2F1FF';
          ctx.beginPath();
          ctx.arc(0, 0, f.r * 0.62, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
      style={{
        backgroundColor: '#060E1E',
        backgroundImage:
          'radial-gradient(circle at 14% 25%, rgba(0, 168, 232, 0.2), transparent 46%), radial-gradient(circle at 86% 28%, rgba(239, 62, 74, 0.18), transparent 45%), linear-gradient(rgba(56, 189, 248, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(56, 189, 248, 0.045) 1px, transparent 1px)',
        backgroundSize: '100% 100%, 100% 100%, 48px 48px, 48px 48px',
      }}
    >
      {!paused && <canvas ref={canvasRef} className="w-full h-full block" />}
    </div>
  );
}
