import { useEffect, useMemo, useRef, useState } from 'react';
import {
  createScreensaverWaveState,
  easeInOutCubic,
  generateMorphParticles,
  projectMorphParticle,
  stepScreensaverWaveWake,
  type ScreensaverShape,
} from '../game/treeParticles';
import { visionTracker } from '../vision/cameraTracker';

interface ParticleChristmasTreeProps {
  onWake: () => void;
}

/**
 * Builds a high-luminance 16x16 jewel-core stardust sprite:
 * bold incandescent center + vibrant saturated chroma halo + smooth bloom fade.
 * Compact 16x16 texture blits ~3x faster while making 4,500 particles appear dense and dazzling.
 */
function createJewelSprite(color: string): HTMLCanvasElement {
  const size = 16;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const gctx = c.getContext('2d');
  if (gctx) {
    const half = size / 2;
    const grad = gctx.createRadialGradient(half, half, 0.4, half, half, half);
    grad.addColorStop(0, '#FFFFFF');
    grad.addColorStop(0.28, '#FFFFFFEE');
    grad.addColorStop(0.52, color + 'DD');
    grad.addColorStop(0.78, color + '44');
    grad.addColorStop(1, color + '00');
    gctx.fillStyle = grad;
    gctx.fillRect(0, 0, size, size);
  }
  return c;
}

const AUTO_HOLD_MS = 8200;
const MORPH_DURATION_SEC = 1.65;

const FIREWORK_CONFIGS = [
  { cx: -1.55, cy: 0.72, cz: -0.45, period: 3.4, offset: 0.35, color: '#FDE047', secondary: '#FB923C' },
  { cx: 1.52, cy: 0.80, cz: -0.42, period: 3.8, offset: 1.45, color: '#38BDF8', secondary: '#C084FC' },
  { cx: -1.25, cy: 1.08, cz: -0.65, period: 4.1, offset: 2.35, color: '#FB7185', secondary: '#FDE047' },
  { cx: 1.28, cy: 0.38, cz: -0.55, period: 3.6, offset: 3.05, color: '#34D399', secondary: '#7DD3FC' },
  { cx: -1.78, cy: 0.25, cz: -0.58, period: 4.3, offset: 1.95, color: '#F472B6', secondary: '#FEF08A' },
  { cx: 1.72, cy: 1.12, cz: -0.68, period: 4.0, offset: 0.85, color: '#FBBF24', secondary: '#38BDF8' },
];

/**
 * Full-screen Epic 4,500-Particle Cyber-Holographic Screensaver:
 * Morphs between a blazing 8-tier Holographic Christmas Tree (with silky aurora ribbons,
 * shooting-star comets, and 8-ray diamond starburst crown) and a sculptural 10th Anniversary
 * 3-Tier Birthday Cake (with giant glowing molten-gold "10" candles, twin roaring flames,
 * and live blooming celebration fireworks) above counter-rotating 3D projector rings.
 */
export function ParticleChristmasTree({ onWake }: ParticleChristmasTreeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  const initialShape: ScreensaverShape =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('shape') === 'cake'
      ? 'cake'
      : 'tree';

  const [targetShape, setTargetShape] = useState<ScreensaverShape>(initialShape);
  const targetShapeRef = useRef<ScreensaverShape>(initialShape);
  const lastSwitchTsRef = useRef<number>(performance.now());
  const morphStartTsRef = useRef<number>(performance.now());
  const morphFromRef = useRef<number>(initialShape === 'cake' ? 1 : 0);
  const morphValueRef = useRef<number>(initialShape === 'cake' ? 1 : 0);
  const mountedAtRef = useRef<number>(performance.now());
  const wokenRef = useRef<boolean>(false);

  const particles = useMemo(() => generateMorphParticles(20261225), []);
  const WAKE_GRACE_MS = 2200;

  const attemptWake = () => {
    if (wokenRef.current) return;
    if (performance.now() - mountedAtRef.current < WAKE_GRACE_MS) return;
    wokenRef.current = true;
    onWakeRef.current();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const mountedAt = performance.now();
    mountedAtRef.current = mountedAt;
    wokenRef.current = false;
    lastSwitchTsRef.current = mountedAt;

    const triggerWake = () => {
      if (wokenRef.current) return;
      if (performance.now() - mountedAtRef.current < WAKE_GRACE_MS) return;
      wokenRef.current = true;
      onWakeRef.current();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter' && e.key !== 'Escape') return;
      triggerWake();
    };

    window.addEventListener('keydown', handleKeyDown);

    const spriteMap = new Map<string, HTMLCanvasElement>();
    for (const p of particles) {
      if (!spriteMap.has(p.treeColor)) spriteMap.set(p.treeColor, createJewelSprite(p.treeColor));
      if (!spriteMap.has(p.cakeColor)) spriteMap.set(p.cakeColor, createJewelSprite(p.cakeColor));
    }

    let width = window.innerWidth;
    let height = window.innerHeight;
    const bgTreeCache = document.createElement('canvas');
    const bgCakeCache = document.createElement('canvas');

    const paintCosmicBackdrop = (
      target: HTMLCanvasElement,
      innerColor: string,
      midColor: string,
      auraColor: string,
      accentColor: string
    ) => {
      target.width = width;
      target.height = height;
      const bctx = target.getContext('2d');
      if (!bctx) return;

      const bg = bctx.createRadialGradient(
        width * 0.5,
        height * 0.45,
        24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.78
      );
      bg.addColorStop(0, innerColor);
      bg.addColorStop(0.42, midColor);
      bg.addColorStop(1, '#02040B');
      bctx.fillStyle = bg;
      bctx.fillRect(0, 0, width, height);

      // Subtle deep-space starfield baked into static cache
      let s = 918273;
      const nextRand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };
      for (let i = 0; i < 120; i++) {
        const sx = nextRand() * width;
        const sy = nextRand() * height * 0.85;
        const sr = 0.6 + nextRand() * 1.4;
        bctx.fillStyle = i % 5 === 0 ? accentColor : 'rgba(224, 242, 254, 0.5)';
        bctx.globalAlpha = 0.25 + nextRand() * 0.55;
        bctx.beginPath();
        bctx.arc(sx, sy, sr, 0, Math.PI * 2);
        bctx.fill();
      }
      bctx.globalAlpha = 1;

      const scale = Math.min(width * 0.32, height * 0.355);
      const floorY = height * 0.535 + scale * 0.96;
      bctx.save();
      bctx.translate(width * 0.5, floorY);
      bctx.scale(1.85, 0.34);
      const nebula = bctx.createRadialGradient(0, 0, 8, 0, 0, scale * 1.35);
      nebula.addColorStop(0, auraColor);
      nebula.addColorStop(0.5, accentColor);
      nebula.addColorStop(1, 'rgba(0, 0, 0, 0)');
      bctx.fillStyle = nebula;
      bctx.beginPath();
      bctx.arc(0, 0, scale * 1.35, 0, Math.PI * 2);
      bctx.fill();
      bctx.restore();
    };

    const rebuildBackdrops = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width;
      canvas.height = height;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      paintCosmicBackdrop(
        bgTreeCache,
        '#0A2B4E',
        '#040F24',
        'rgba(16, 185, 129, 0.32)',
        'rgba(56, 189, 248, 0.1)'
      );
      paintCosmicBackdrop(
        bgCakeCache,
        '#341236',
        '#0E071D',
        'rgba(251, 191, 36, 0.32)',
        'rgba(251, 113, 133, 0.11)'
      );
    };
    rebuildBackdrops();
    window.addEventListener('resize', rebuildBackdrops);

    const tilt = 0.16;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const cameraDist = 3.9;

    const project3D = (wx: number, wy: number, wz: number) => {
      const scale = Math.min(width * 0.32, height * 0.355);
      const ty = wy * cosT - wz * sinT;
      const tz = wy * sinT + wz * cosT;
      const depth = Math.max(0.85, cameraDist - tz);
      const persp = cameraDist / depth;
      return {
        sx: width * 0.5 + wx * scale * persp,
        sy: height * 0.535 - ty * scale * persp,
        persp,
        tz,
      };
    };

    /**
     * Cyber-Holographic 3D Projector Pedestal
     */
    const drawHolographicPedestal = (m: number, timeSec: number) => {
      const floorY = -0.96 + m * 0.04;
      const primaryColor = m < 0.5 ? '#38BDF8' : '#FBBF24';
      const secondaryColor = m < 0.5 ? '#34D399' : '#FB7185';

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const strokeRingArc = (
        radius: number,
        startAng: number,
        endAng: number,
        steps: number,
        color: string,
        lineWidth: number,
        alpha: number
      ) => {
        ctx.strokeStyle = color;
        ctx.lineWidth = lineWidth;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const a = startAng + ((endAng - startAng) * s) / steps;
          const pt = project3D(Math.cos(a) * radius, floorY, Math.sin(a) * radius);
          if (s === 0) ctx.moveTo(pt.sx, pt.sy);
          else ctx.lineTo(pt.sx, pt.sy);
        }
        ctx.stroke();
      };

      strokeRingArc(1.06, 0, Math.PI * 2, 72, primaryColor, 1.8, 0.52);

      const rot1 = timeSec * 0.38;
      for (let seg = 0; seg < 6; seg++) {
        const a0 = rot1 + (seg * Math.PI * 2) / 6;
        strokeRingArc(1.32, a0, a0 + 0.68, 16, secondaryColor, 2.4, 0.58);
      }

      const rot2 = -timeSec * 0.24;
      strokeRingArc(1.58, 0, Math.PI * 2, 72, primaryColor, 1.1, 0.3);
      ctx.strokeStyle = primaryColor;
      ctx.lineWidth = 1.4;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      for (let i = 0; i < 36; i++) {
        const a = rot2 + (i * Math.PI * 2) / 36;
        const innerR = i % 3 === 0 ? 1.46 : 1.52;
        const p1 = project3D(Math.cos(a) * innerR, floorY, Math.sin(a) * innerR);
        const p2 = project3D(Math.cos(a) * 1.62, floorY, Math.sin(a) * 1.62);
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
      }
      ctx.stroke();

      const wavePhase = (timeSec * 0.42) % 1;
      const waveR = 0.85 + wavePhase * 1.25;
      const waveAlpha = (1 - wavePhase) * 0.55;
      strokeRingArc(waveR, 0, Math.PI * 2, 64, secondaryColor, 2.2 * (1 - wavePhase * 0.5), waveAlpha);

      ctx.restore();
    };

    /**
     * Renders a sculpted, zero-overlap volumetric light ribbon along a 3D projected path
     * ordered from tail (index 0) -> head (index last):
     * - Thick, blazing luminous head tapering organically to a whisper-thin dim tail (头粗尾细、头亮尾暗)
     * - 3 layered plasma passes (soft outer aura + saturated chroma ribbon + white-hot liquid core)
     * - Shimmering stardust wake & blazing 4-point diamond star flare at the leading head
     */
    const drawTaperedLightStream = (
      pts: { sx: number; sy: number; persp: number; tz: number }[],
      glowColor: string,
      bodyColor: string,
      maxGlowHalfW: number,
      maxBodyHalfW: number,
      maxCoreHalfW: number,
      overallAlpha: number,
      timeSec: number,
      seedOffset: number
    ) => {
      const n = pts.length;
      if (n < 3 || overallAlpha <= 0.01) return;

      // Precompute smooth unit normals & tapered profile per vertex
      const nx = new Float32Array(n);
      const ny = new Float32Array(n);
      const prof = new Float32Array(n);
      const depthGain = new Float32Array(n);

      for (let i = 0; i < n; i++) {
        const pPrev = pts[i > 0 ? i - 1 : 0];
        const pNext = pts[i < n - 1 ? i + 1 : n - 1];
        const dx = pNext.sx - pPrev.sx;
        const dy = pNext.sy - pPrev.sy;
        const len = Math.hypot(dx, dy) || 1;
        nx[i] = -dy / len;
        ny[i] = dx / len;

        const u = i / (n - 1);
        // Smooth organic taper: whisper-thin tail (u=0) swelling richly toward a bold head (u=0.92..1)
        const tipRound = u > 0.92 ? 1 - 0.35 * Math.pow((u - 0.92) / 0.08, 2) : 1;
        prof[i] = Math.pow(u, 1.42) * tipRound;
        depthGain[i] = Math.max(0.42, Math.min(1.22, (pts[i].tz + 1.45) / 1.9));
      }

      const drawQuadLayer = (
        color: string,
        maxHalfW: number,
        widthExp: number,
        alphaBase: number,
        alphaExp: number
      ) => {
        ctx.fillStyle = color;
        for (let i = 0; i < n - 1; i++) {
          const u0 = i / (n - 1);
          const u1 = (i + 1) / (n - 1);
          const uMid = (u0 + u1) * 0.5;
          const segAlpha =
            alphaBase *
            Math.pow(uMid, alphaExp) *
            ((depthGain[i] + depthGain[i + 1]) * 0.5) *
            overallAlpha;
          if (segAlpha < 0.008) continue;

          const w0 = Math.max(0.25, maxHalfW * Math.pow(prof[i], widthExp) * pts[i].persp);
          const w1 = Math.max(0.25, maxHalfW * Math.pow(prof[i + 1], widthExp) * pts[i + 1].persp);

          ctx.globalAlpha = Math.min(1, segAlpha);
          ctx.beginPath();
          ctx.moveTo(pts[i].sx + nx[i] * w0, pts[i].sy + ny[i] * w0);
          ctx.lineTo(pts[i + 1].sx + nx[i + 1] * w1, pts[i + 1].sy + ny[i + 1] * w1);
          ctx.lineTo(pts[i + 1].sx - nx[i + 1] * w1, pts[i + 1].sy - ny[i + 1] * w1);
          ctx.lineTo(pts[i].sx - nx[i] * w0, pts[i].sy - ny[i] * w0);
          ctx.closePath();
          ctx.fill();
        }
      };

      // 3 volumetric silk-plasma passes: wide outer halo -> rich chroma body -> liquid-white core
      drawQuadLayer(glowColor, maxGlowHalfW, 1.0, 0.34, 1.45);
      drawQuadLayer(bodyColor, maxBodyHalfW, 1.08, 0.78, 1.75);
      drawQuadLayer('#FFFFFF', maxCoreHalfW, 1.28, 0.96, 2.15);

      // Luminous stardust wake shedding off the upper 70% of the ribbon for tactile texture
      const sparkSprite = spriteMap.get(bodyColor) || spriteMap.get('#FEF08A');
      if (sparkSprite) {
        for (let i = Math.floor(n * 0.25); i < n - 1; i += 2) {
          const u = i / (n - 1);
          const wobble = Math.sin(i * 1.9 + timeSec * 5.2 + seedOffset);
          const spread = maxBodyHalfW * prof[i] * 1.35 * wobble;
          const sx = pts[i].sx + nx[i] * spread;
          const sy = pts[i].sy + ny[i] * spread;
          const sz = (3.5 + u * 8.5) * pts[i].persp;
          ctx.globalAlpha = Math.min(1, u * u * 0.85 * depthGain[i] * overallAlpha);
          ctx.drawImage(sparkSprite, sx - sz / 2, sy - sz / 2, sz, sz);
        }
      }

      // Blazing comet head plasma flare + crisp 4-point diamond star glint
      const head = pts[n - 1];
      const headScale = head.persp * depthGain[n - 1];
      const flareR = Math.max(14, maxGlowHalfW * 1.75 * headScale);
      const flareGrad = ctx.createRadialGradient(head.sx, head.sy, 1, head.sx, head.sy, flareR);
      flareGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
      flareGrad.addColorStop(0.22, '#FFFFFFEE');
      flareGrad.addColorStop(0.48, bodyColor + 'BB');
      flareGrad.addColorStop(0.78, glowColor + '44');
      flareGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.globalAlpha = Math.min(1, overallAlpha * 0.98);
      ctx.fillStyle = flareGrad;
      ctx.beginPath();
      ctx.arc(head.sx, head.sy, flareR, 0, Math.PI * 2);
      ctx.fill();

      // Crisp 4-point diamond sparkle cross on head
      const ray = Math.max(10, maxGlowHalfW * 1.25 * headScale);
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = Math.min(1, overallAlpha * 0.92);
      ctx.beginPath();
      ctx.moveTo(head.sx - ray, head.sy);
      ctx.lineTo(head.sx + ray, head.sy);
      ctx.moveTo(head.sx, head.sy - ray * 0.85);
      ctx.lineTo(head.sx, head.sy + ray * 0.85);
      ctx.stroke();
    };

    /**
     * Monumental Tapered Volumetric Aurora Streams & High-Speed Comets spiraling up the Christmas Tree
     */
    const drawTreeAuroraAndComets = (m: number, timeSec: number) => {
      const visibility = Math.max(0, 1 - m * 1.35);
      if (visibility <= 0.01) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      const spin = timeSec * 0.44;

      // 2 Hero Sweeping Volumetric Light Ribbons (Molten Gold & Electric Aurora Cyan)
      // Always prominently sweeping around the 8-tier tree with bold head -> fine tail taper!
      const heroRibbons = [
        {
          speed: 0.145,
          phase: 0.18,
          span: 0.56,
          turns: 4.3,
          angleOff: 0,
          radiusPad: 1.15,
          glow: '#F59E0B',
          body: '#FDE047',
          glowW: 19,
          bodyW: 8.5,
          coreW: 3.4,
          segs: 56,
        },
        {
          speed: 0.145,
          phase: 0.68,
          span: 0.56,
          turns: 4.3,
          angleOff: Math.PI,
          radiusPad: 1.15,
          glow: '#0284C7',
          body: '#38BDF8',
          glowW: 18,
          bodyW: 8.0,
          coreW: 3.2,
          segs: 56,
        },
      ];

      for (let h = 0; h < heroRibbons.length; h++) {
        const rb = heroRibbons[h];
        const cycle = (timeSec * rb.speed + rb.phase) % 1;
        const headT = 0.14 + cycle * 0.92;
        const tStart = Math.max(0, headT - rb.span);
        const tEnd = Math.min(0.99, headT);
        if (tEnd - tStart < 0.05) continue;

        const edgeFade =
          Math.min(1, Math.max(0, (headT - 0.14) / 0.14)) *
          Math.min(1, Math.max(0, (1.06 - headT) / 0.14));
        if (edgeFade <= 0.01) continue;

        const pts: { sx: number; sy: number; persp: number; tz: number }[] = [];
        for (let s = 0; s <= rb.segs; s++) {
          const u = s / rb.segs; // 0 = fine dim tail, 1 = thick blazing head
          const t = tStart + (tEnd - tStart) * u;
          const a = t * Math.PI * 2 * rb.turns + rb.angleOff + spin;
          const r = Math.pow(1 - t, 0.84) * rb.radiusPad + 0.04;
          const y = -0.92 + t * 1.90;
          pts.push(project3D(Math.cos(a) * r, y, Math.sin(a) * r));
        }

        drawTaperedLightStream(
          pts,
          rb.glow,
          rb.body,
          rb.glowW,
          rb.bodyW,
          rb.coreW,
          edgeFade * visibility,
          timeSec,
          h * 7.3
        );
      }

      // 4 Secondary Agile Tapered Shooting-Star Streams adding lively sparkle & layered motion
      const agileComets = [
        { phase: 0.05, angleOff: 0.9, glow: '#E11D48', body: '#FB7185' },
        { phase: 0.32, angleOff: 2.5, glow: '#059669', body: '#34D399' },
        { phase: 0.57, angleOff: 4.1, glow: '#D97706', body: '#FEF08A' },
        { phase: 0.82, angleOff: 5.4, glow: '#0284C7', body: '#7DD3FC' },
      ];

      for (let c = 0; c < agileComets.length; c++) {
        const cm = agileComets[c];
        const cycle = (timeSec * 0.21 + cm.phase) % 1;
        const headT = 0.1 + cycle * 0.92;
        const tStart = Math.max(0, headT - 0.25);
        const tEnd = Math.min(0.99, headT);
        if (tEnd - tStart < 0.04) continue;

        const edgeFade = Math.sin(cycle * Math.PI);
        if (edgeFade <= 0.02) continue;

        const segs = 28;
        const pts: { sx: number; sy: number; persp: number; tz: number }[] = [];
        for (let s = 0; s <= segs; s++) {
          const u = s / segs;
          const t = tStart + (tEnd - tStart) * u;
          const a = t * Math.PI * 2 * 4.6 + cm.angleOff + spin * 1.3;
          const r = Math.pow(1 - t, 0.84) * 1.21 + 0.05;
          const y = -0.92 + t * 1.90;
          pts.push(project3D(Math.cos(a) * r, y, Math.sin(a) * r));
        }

        drawTaperedLightStream(
          pts,
          cm.glow,
          cm.body,
          13,
          5.6,
          2.2,
          edgeFade * 0.92 * visibility,
          timeSec,
          20 + c * 5.1
        );
      }

      ctx.restore();
    };

    /**
     * Cake Mode: Vivid Celebration Cyber-Fireworks, Holographic Tier Bodies & Tapered Golden Streams
     */
    const drawCakeFireworksAndTiers = (m: number, timeSec: number) => {
      const visibility = Math.max(0, (m - 0.18) / 0.82);
      if (visibility <= 0.01) return;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';

      // 1. Vivid Multi-Color Blooming Fireworks in the Cosmic Sky behind the 10th Anniversary Cake
      for (let f = 0; f < FIREWORK_CONFIGS.length; f++) {
        const fw = FIREWORK_CONFIGS[f];
        const cycle = ((timeSec + fw.offset) % fw.period) / fw.period;

        if (cycle < 0.18) {
          const u = cycle / 0.18;
          const curY = -0.85 + (fw.cy + 0.85) * easeInOutCubic(u);
          const prevY = -0.85 + (fw.cy + 0.85) * easeInOutCubic(Math.max(0, u - 0.15));
          const pHead = project3D(fw.cx, curY, fw.cz);
          const pTail = project3D(fw.cx, prevY, fw.cz);

          ctx.strokeStyle = fw.color;
          ctx.lineWidth = 3.2;
          ctx.globalAlpha = 0.88 * visibility;
          ctx.beginPath();
          ctx.moveTo(pTail.sx, pTail.sy);
          ctx.lineTo(pHead.sx, pHead.sy);
          ctx.stroke();
        } else {
          const u = (cycle - 0.18) / 0.82;
          const fade = Math.pow(1 - u, 1.15) * visibility;
          if (fade <= 0.02) continue;

          const expand = Math.pow(u, 0.48) * 0.64;
          const tailExpand = Math.pow(Math.max(0, u - 0.15), 0.48) * 0.64;
          const droop = u * u * 0.24;
          const tailDroop = Math.max(0, u - 0.15) * Math.max(0, u - 0.15) * 0.24;

          const centerPt = project3D(fw.cx, fw.cy - droop * 0.3, fw.cz);
          const bloomR = 32 + expand * 120;
          const bloomGrad = ctx.createRadialGradient(
            centerPt.sx,
            centerPt.sy,
            2,
            centerPt.sx,
            centerPt.sy,
            bloomR
          );
          bloomGrad.addColorStop(0, fw.color + '88');
          bloomGrad.addColorStop(0.45, fw.secondary + '30');
          bloomGrad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = fade * 0.72;
          ctx.fillStyle = bloomGrad;
          ctx.beginPath();
          ctx.arc(centerPt.sx, centerPt.sy, bloomR, 0, Math.PI * 2);
          ctx.fill();

          const sparkCount = 28;
          for (let s = 0; s < sparkCount; s++) {
            const phi = (s / sparkCount) * Math.PI * 2 + f * 0.5;
            const ringScale = s % 2 === 0 ? 1 : 0.62;
            const dx = Math.cos(phi) * ringScale;
            const dy = Math.sin(phi) * ringScale;
            const dz = Math.sin(phi * 2 + f) * 0.32 * ringScale;

            const p1 = project3D(
              fw.cx + dx * tailExpand,
              fw.cy + dy * tailExpand - tailDroop,
              fw.cz + dz * tailExpand
            );
            const p2 = project3D(
              fw.cx + dx * expand,
              fw.cy + dy * expand - droop,
              fw.cz + dz * expand
            );

            ctx.strokeStyle = s % 3 === 0 ? fw.secondary : fw.color;
            ctx.lineWidth = s % 2 === 0 ? 2.6 : 1.8;
            ctx.globalAlpha = fade * 0.95;
            ctx.beginPath();
            ctx.moveTo(p1.sx, p1.sy);
            ctx.lineTo(p2.sx, p2.sy);
            ctx.stroke();

            ctx.fillStyle = '#FFFFFF';
            ctx.globalAlpha = fade;
            ctx.beginPath();
            ctx.arc(p2.sx, p2.sy, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2. Soft Organic Volumetric Radial Aura & Delicate 3D Elliptical Rim Highlights for the 3 Cake Tiers
      // (Pure radial falloff + curved 3D rings — zero flat rectangles or sharp straight edges!)
      const tierBodies = [
        { yBot: -0.90, yTop: -0.40, r: 1.05, glowInner: 'rgba(251, 191, 36, 0.16)', glowMid: 'rgba(245, 158, 11, 0.06)', rim: '#FDE047' },
        { yBot: -0.38, yTop: 0.01, r: 0.77, glowInner: 'rgba(251, 113, 133, 0.17)', glowMid: 'rgba(244, 63, 94, 0.06)', rim: '#FB7185' },
        { yBot: 0.03, yTop: 0.26, r: 0.53, glowInner: 'rgba(56, 189, 248, 0.17)', glowMid: 'rgba(14, 165, 233, 0.06)', rim: '#38BDF8' },
      ];
      for (const tier of tierBodies) {
        const yMid = (tier.yBot + tier.yTop) * 0.5;
        const centerPt = project3D(0, yMid, 0);
        const rightPt = project3D(tier.r, yMid, 0);
        const topPt = project3D(0, tier.yTop, 0);
        const botPt = project3D(0, tier.yBot, 0);

        const rx = Math.max(24, Math.abs(rightPt.sx - centerPt.sx) * 1.12);
        const ry = Math.max(18, Math.abs(botPt.sy - topPt.sy) * 0.85);

        ctx.save();
        ctx.translate(centerPt.sx, centerPt.sy);
        ctx.scale(rx, ry);
        const tierAura = ctx.createRadialGradient(0, 0, 0.06, 0, 0, 1);
        tierAura.addColorStop(0, tier.glowInner);
        tierAura.addColorStop(0.55, tier.glowMid);
        tierAura.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = visibility;
        ctx.fillStyle = tierAura;
        ctx.beginPath();
        ctx.arc(0, 0, 1, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        for (const ryPos of [tier.yBot, tier.yTop]) {
          ctx.strokeStyle = tier.rim;
          ctx.lineWidth = ryPos === tier.yTop ? 1.8 : 1.1;
          ctx.globalAlpha = (ryPos === tier.yTop ? 0.36 : 0.18) * visibility;
          ctx.beginPath();
          for (let i = 0; i <= 56; i++) {
            const a = (i / 56) * Math.PI * 2;
            const pt = project3D(Math.cos(a) * tier.r, ryPos, Math.sin(a) * tier.r);
            if (i === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.stroke();
        }
      }

      // 3. Three Lush Tapered Celebration Light Ribbons spiraling around the 10th Anniversary Cake!
      const cakeStreams = [
        { phase: 0.15, angleOff: 0.2, glow: '#F59E0B', body: '#FDE047' },
        { phase: 0.48, angleOff: 2.3, glow: '#E11D48', body: '#FB7185' },
        { phase: 0.80, angleOff: 4.4, glow: '#0284C7', body: '#38BDF8' },
      ];
      for (let i = 0; i < cakeStreams.length; i++) {
        const cs = cakeStreams[i];
        const cycle = (timeSec * 0.16 + cs.phase) % 1;
        const pStart = Math.max(0, cycle - 0.36);
        const pEnd = Math.min(1, cycle);
        if (pEnd - pStart < 0.06) continue;

        const edgeFade = Math.sin(cycle * Math.PI);
        if (edgeFade <= 0.02) continue;

        const segs = 36;
        const pts: { sx: number; sy: number; persp: number; tz: number }[] = [];
        for (let s = 0; s <= segs; s++) {
          const u = s / segs; // 0 = fine dim tail, 1 = thick blazing head
          const localPhase = pStart + (pEnd - pStart) * u;
          const y = -0.82 + localPhase * 1.48;
          const r = 1.28 - Math.max(0, y + 0.72) * 0.34;
          const a = timeSec * 0.95 + cs.angleOff + localPhase * Math.PI * 5.2;
          pts.push(project3D(Math.cos(a) * r, y, Math.sin(a) * r));
        }

        drawTaperedLightStream(
          pts,
          cs.glow,
          cs.body,
          17.5,
          7.6,
          3.0,
          edgeFade * visibility,
          timeSec,
          50 + i * 6.4
        );
      }

      ctx.restore();
    };

    /**
     * Hero Top Spectacle:
     * - Tree: Blazing 8-Ray Diamond Starburst Crown + Volumetric Lens Flare
     * - Cake: Smooth Radial Champagne-Gold Halo + Razor-Sharp 3D Neon-Gold "10" Core + Twin Flame Halos
     */
    const drawTopSpectacle = (m: number, timeSec: number) => {
      const scale = Math.min(width * 0.32, height * 0.355);

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';

      // Blazing Star Crown on Tree Apex
      if (m < 0.78) {
        const starAlpha = Math.max(0, 1 - m / 0.78);
        const apex = project3D(0, 1.03, 0);
        const r = Math.max(18, scale * 0.105);

        ctx.save();
        ctx.globalAlpha = starAlpha;
        ctx.translate(apex.sx, apex.sy);

        const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 4.4);
        halo.addColorStop(0, 'rgba(255, 255, 240, 0.96)');
        halo.addColorStop(0.24, 'rgba(253, 224, 71, 0.62)');
        halo.addColorStop(0.54, 'rgba(56, 189, 248, 0.20)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(0, 0, r * 4.4, 0, Math.PI * 2);
        ctx.fill();

        const pulse = 1 + Math.sin(timeSec * 3.8) * 0.14;
        const longRay = r * 3.4 * pulse;
        const diagRay = r * 1.85 * pulse;

        ctx.strokeStyle = 'rgba(255, 252, 220, 0.94)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-longRay, 0);
        ctx.lineTo(longRay, 0);
        ctx.moveTo(0, -longRay * 0.85);
        ctx.lineTo(0, longRay * 0.85);
        ctx.stroke();

        ctx.save();
        ctx.rotate(Math.PI / 4 + Math.sin(timeSec * 0.9) * 0.08);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.78)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-diagRay, 0);
        ctx.lineTo(diagRay, 0);
        ctx.moveTo(0, -diagRay);
        ctx.lineTo(0, diagRay);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 10th Anniversary Cake Crown: Silky Golden Radial Aura + Crisp 3D Glowing "10" Core + Twin Candle Flames
      if (m > 0.22) {
        const cakeAlpha = Math.max(0, (m - 0.22) / 0.78);
        const cakeSway = Math.sin(timeSec * 0.58) * 0.32;
        const cosS = Math.cos(cakeSway);
        const sinS = Math.sin(cakeSway);

        const projectSwayed = (bx: number, by: number, bz = 0) =>
          project3D(bx * cosS - bz * sinS, by, bx * sinS + bz * cosS);

        // Smooth silky radial champagne-gold aura behind "10" (zero hard edges!)
        const tenCenter = project3D(0, 0.58, 0);
        const auraR = scale * 1.15;
        const auraGrad = ctx.createRadialGradient(
          tenCenter.sx,
          tenCenter.sy,
          12,
          tenCenter.sx,
          tenCenter.sy,
          auraR
        );
        auraGrad.addColorStop(0, 'rgba(253, 224, 71, 0.24)');
        auraGrad.addColorStop(0.45, 'rgba(251, 113, 133, 0.11)');
        auraGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.globalAlpha = cakeAlpha;
        ctx.fillStyle = auraGrad;
        ctx.beginPath();
        ctx.arc(tenCenter.sx, tenCenter.sy, auraR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 3D holographic neon-gold filament inside the "10" particle sculpture for unmistakable readability!
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        const drawDigit10 = (color: string, widthPx: number, alpha: number) => {
          ctx.strokeStyle = color;
          ctx.lineWidth = widthPx;
          ctx.globalAlpha = alpha * cakeAlpha;

          // Digit "1"
          const p1Top = projectSwayed(-0.34, 0.86);
          const p1Bot = projectSwayed(-0.34, 0.28);
          const p1Serif = projectSwayed(-0.50, 0.72);
          const p1BaseL = projectSwayed(-0.50, 0.28);
          const p1BaseR = projectSwayed(-0.18, 0.28);
          ctx.beginPath();
          ctx.moveTo(p1Serif.sx, p1Serif.sy);
          ctx.lineTo(p1Top.sx, p1Top.sy);
          ctx.lineTo(p1Bot.sx, p1Bot.sy);
          ctx.moveTo(p1BaseL.sx, p1BaseL.sy);
          ctx.lineTo(p1BaseR.sx, p1BaseR.sy);
          ctx.stroke();

          // Digit "0"
          ctx.beginPath();
          for (let i = 0; i <= 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            const pt = projectSwayed(0.24 + Math.cos(a) * 0.235, 0.57 + Math.sin(a) * 0.295);
            if (i === 0) ctx.moveTo(pt.sx, pt.sy);
            else ctx.lineTo(pt.sx, pt.sy);
          }
          ctx.closePath();
          ctx.stroke();
        };

        drawDigit10('#F59E0B', 14, 0.34);
        drawDigit10('#FEF08A', 5.5, 0.65);
        drawDigit10('#FFFFFF', 2.2, 0.78);

        // Twin roaring flickering candle flame halos perched cleanly atop "1" and "0"
        const flameXs = [-0.34, 0.24];
        for (let f = 0; f < flameXs.length; f++) {
          const pt = projectSwayed(flameXs[f], 1.03);
          const flicker = 0.9 + Math.sin(timeSec * 14 + f * 2.1) * 0.14;
          const haloR = Math.max(24, scale * 0.19 * pt.persp) * flicker;

          const grad = ctx.createRadialGradient(pt.sx, pt.sy, 2, pt.sx, pt.sy, haloR);
          grad.addColorStop(0, 'rgba(255, 255, 240, 0.96)');
          grad.addColorStop(0.28, 'rgba(253, 224, 71, 0.68)');
          grad.addColorStop(0.6, 'rgba(249, 115, 22, 0.26)');
          grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          ctx.globalAlpha = cakeAlpha;
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(pt.sx, pt.sy, haloR, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    };

    let rafId = 0;
    let lastDrawTs = 0;
    let waveState = createScreensaverWaveState();
    const initialMorph = targetShapeRef.current === 'cake' ? 1 : 0;
    morphFromRef.current = initialMorph;
    morphValueRef.current = initialMorph;
    morphStartTsRef.current = mountedAt;

    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (now - lastDrawTs < 32) return;
      const dtSec = lastDrawTs === 0 ? 0.032 : Math.min(0.15, (now - lastDrawTs) / 1000);
      lastDrawTs = now;
      const timeSec = now / 1000;

      if (now - mountedAt >= WAKE_GRACE_MS && !wokenRef.current) {
        const snap = visionTracker.getSnapshot();
        const hasCameraHand = snap.mode === 'camera' && snap.cameraReady && snap.handDetected;
        waveState = stepScreensaverWaveWake(
          waveState,
          hasCameraHand,
          snap.cursorX,
          snap.cursorY,
          dtSec
        );
        if (waveState.shouldWake) {
          triggerWake();
          return;
        }
      }

      if (now - lastSwitchTsRef.current >= AUTO_HOLD_MS) {
        const next: ScreensaverShape = targetShapeRef.current === 'tree' ? 'cake' : 'tree';
        morphFromRef.current = morphValueRef.current;
        morphStartTsRef.current = now;
        targetShapeRef.current = next;
        lastSwitchTsRef.current = now;
        setTargetShape(next);
      }

      // Wall-clock frame-rate-independent morph progress (always finishes in MORPH_DURATION_SEC!)
      const goal = targetShapeRef.current === 'cake' ? 1 : 0;
      const elapsedSec = Math.max(0, (now - morphStartTsRef.current) / 1000);
      const frac = Math.min(1, elapsedSec / MORPH_DURATION_SEC);
      const morphValue = morphFromRef.current + (goal - morphFromRef.current) * frac;
      morphValueRef.current = morphValue;

      const easedMorph = easeInOutCubic(morphValue);

      // 1. Crossfade pre-cached cosmic starfield backdrops
      ctx.globalAlpha = 1;
      ctx.drawImage(bgTreeCache, 0, 0);
      if (easedMorph > 0.01) {
        ctx.globalAlpha = easedMorph;
        ctx.drawImage(bgCakeCache, 0, 0);
        ctx.globalAlpha = 1;
      }

      // 2. 3D Holographic Projector Pedestal + Celebration Fireworks & Silky Aurora Ribbons
      drawHolographicPedestal(easedMorph, timeSec);
      drawCakeFireworksAndTiers(easedMorph, timeSec);
      drawTreeAuroraAndComets(easedMorph, timeSec);

      // 3. Blazing Single-Pass Additive 4,500-Particle Cloud
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < particles.length; i++) {
        const pt = projectMorphParticle(particles[i], morphValue, timeSec, width, height);
        if (pt.sx < -36 || pt.sx > width + 36 || pt.sy < -36 || pt.sy > height + 36) continue;

        const sprite = spriteMap.get(pt.color);
        if (!sprite) continue;

        let mult = 2.65;
        let alphaScale = 0.88;
        if (pt.role === 'ornament') {
          mult = 4.0;
          alphaScale = 1;
        } else if (pt.role === 'topper') {
          mult = 3.15;
          alphaScale = 1;
        } else if (pt.role === 'ribbon') {
          mult = 2.85;
          alphaScale = 0.95;
        } else if (pt.role === 'floor') {
          mult = 2.4;
          alphaScale = 0.85;
        } else if (pt.role === 'snow') {
          mult = 2.6;
          alphaScale = 0.88;
        }

        const drawSize = pt.sizePx * mult;
        ctx.globalAlpha = Math.min(1, pt.alpha * alphaScale);
        ctx.drawImage(sprite, pt.sx - drawSize / 2, pt.sy - drawSize / 2, drawSize, drawSize);

        if (pt.glint > 0.65) {
          const ray = pt.sizePx * 2.4 * pt.glint;
          ctx.globalAlpha = pt.alpha * 0.92;
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(pt.sx - ray, pt.sy);
          ctx.lineTo(pt.sx + ray, pt.sy);
          ctx.moveTo(pt.sx, pt.sy - ray);
          ctx.lineTo(pt.sx, pt.sy + ray);
          ctx.stroke();
        }
      }
      ctx.restore();

      // 4. Hero Top Spectacle (Starburst Crown & Glowing "10" + Twin Candle Flames)
      drawTopSpectacle(easedMorph, timeSec);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', rebuildBackdrops);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [particles]);

  return (
    <div
      data-testid="particle-tree-screensaver"
      className="fixed inset-0 z-40 overflow-hidden bg-[#02040B] select-none cursor-pointer"
      onClick={attemptWake}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Festive Morphing Title Header */}
      <div className="pointer-events-none fixed top-7 inset-x-0 flex flex-col items-center text-center px-6">
        <div className="text-xs sm:text-sm font-bold tracking-[0.22em] text-sky-300/90">
          玛酷机器人编程中心 · 10周年圣诞特别企划
        </div>
        <h1
          key={targetShape}
          className="text-2xl sm:text-4xl font-black text-white tracking-tight mt-1"
        >
          {targetShape === 'tree' ? '星辰圣诞树 · 酷创未来' : '10年匠心 · 周年星光庆典'}
        </h1>
      </div>
    </div>
  );
}
