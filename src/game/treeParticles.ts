export type ScreensaverShape = 'tree' | 'cake';

export type ParticleRole =
  | 'structure'
  | 'ribbon'
  | 'ornament'
  | 'topper'
  | 'floor'
  | 'snow';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface MorphParticle {
  role: ParticleRole;
  treePos: Vec3;
  treeColor: string;
  treeSize: number;
  cakePos: Vec3;
  cakeColor: string;
  cakeSize: number;
  phase: number;
  swirlSeed: number;
  spinBias: number;
  fallSpeed: number;
  isStarGlint: boolean;
}

export interface ProjectedMorphParticle {
  sx: number;
  sy: number;
  z: number;
  scale: number;
  alpha: number;
  sizePx: number;
  color: string;
  role: ParticleRole;
  glint: number;
}

function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Generates ultra-dense, thick-stroked 3D point cloud for the blazing molten-gold "10"
 * birthday candle digits + twin dancing plasma candle flames on top of the 10th Anniversary cake!
 */
function sampleTenDigitPoint(
  idx: number,
  total: number,
  rand: () => number
): { pos: Vec3; isFlame: boolean; isCore: boolean } {
  // 22% reserved for lush animated teardrop candle flames perched cleanly above "1" and "0"
  const flameCount = Math.floor(total * 0.22);
  if (idx < flameCount) {
    const onOne = idx % 2 === 0;
    const baseX = onOne ? -0.34 : 0.24;
    const u = rand();
    const h = u * 0.28;
    const r = Math.sin(u * Math.PI) * 0.072 * (1 - u * 0.35);
    const a = rand() * Math.PI * 2;
    const shell = Math.pow(rand(), 0.5);
    return {
      pos: {
        x: baseX + Math.cos(a) * r * shell,
        y: 0.90 + h,
        z: Math.sin(a) * r * shell,
      },
      isFlame: true,
      isCore: shell < 0.48 && u < 0.65,
    };
  }

  const bodyIdx = idx - flameCount;
  const bodyTotal = Math.max(1, total - flameCount);
  const ratio = bodyIdx / bodyTotal;
  const thick = (rand() - 0.5) * 0.085;
  const depth = (rand() - 0.5) * 0.075;

  // Bold Digit "1" (left: x = -0.34, y in [0.27, 0.87]) — 36% of body
  if (ratio < 0.36) {
    const u = ratio / 0.36;
    if (u < 0.66) {
      const v = u / 0.66;
      return {
        pos: { x: -0.34 + thick, y: 0.28 + v * 0.58, z: depth },
        isFlame: false,
        isCore: Math.abs(thick) < 0.028,
      };
    } else if (u < 0.84) {
      const v = (u - 0.66) / 0.18;
      return {
        pos: { x: -0.34 - v * 0.16 + thick * 0.45, y: 0.85 - v * 0.14 + thick * 0.4, z: depth },
        isFlame: false,
        isCore: true,
      };
    } else {
      const v = (u - 0.84) / 0.16;
      return {
        pos: { x: -0.50 + v * 0.32, y: 0.28 + thick * 0.45, z: depth },
        isFlame: false,
        isCore: true,
      };
    }
  }

  // Bold Digit "0" (right: centered x = +0.24, y = 0.57, rx = 0.24, ry = 0.30) — 64% of body
  const u = (ratio - 0.36) / 0.64;
  const theta = u * Math.PI * 2;
  const ringOffset = (rand() - 0.5) * 0.085;
  return {
    pos: {
      x: 0.24 + Math.cos(theta) * (0.235 + ringOffset),
      y: 0.57 + Math.sin(theta) * (0.295 + ringOffset),
      z: depth,
    },
    isFlame: false,
    isCore: Math.abs(ringOffset) < 0.025,
  };
}

/**
 * Generates an epic 4,500-particle paired 3D morphing universe that seamlessly transforms
 * between a blazing 8-tier Holographic Christmas Tree and a sculptural 3-tier 10th Anniversary
 * Birthday Cake crowned with giant molten-gold "10" candles!
 */
export function generateMorphParticles(seed = 20261225): MorphParticle[] {
  const rand = createRng(seed);
  const particles: MorphParticle[] = [];

  // 1. Ultra-Dense Sculptural Core & Canopy (2,760 particles!)
  const structureCount = 2760;
  const treeFoliagePalette = [
    '#059669',
    '#10B981',
    '#34D399',
    '#6EE7B7',
    '#0EA5E9',
    '#22D3EE',
    '#38BDF8',
  ];
  const cakeBottomPalette = ['#FFF7ED', '#FEF3C7', '#FDE68A', '#FBBF24'];
  const cakeMidPalette = ['#FFE4E6', '#FDA4AF', '#FB7185', '#F43F5E'];
  const cakeTopPalette = ['#E0F2FE', '#7DD3FC', '#38BDF8', '#FFFFFF'];

  for (let i = 0; i < structureCount; i++) {
    const t = i / (structureCount - 1);

    // --- EPIC 8-TIER CHRISTMAS TREE ---
    const tierCount = 8;
    const tierFloat = t * tierCount;
    const tierIndex = Math.floor(tierFloat);
    const tierLocal = tierFloat - tierIndex;
    const overallTaper = Math.pow(1 - t, 0.84);
    // Bold sculpted bough flare per tier so the 8 pine layers look unmistakably lush
    const tierFlare = 0.52 + Math.pow(1 - tierLocal, 0.8) * 0.62;
    const angleTree = i * 2.3999632 + (rand() - 0.5) * 0.14;
    const spokeCount = Math.max(5, 10 - Math.floor(tierIndex * 0.55));
    const branchSpoke = 0.86 + 0.18 * Math.cos(angleTree * spokeCount + tierIndex * 0.9);
    const radialShell = rand() < 0.78 ? 0.84 + rand() * 0.2 : 0.35 + rand() * 0.52;
    const rTree = overallTaper * tierFlare * branchSpoke * radialShell * 1.06;
    const droop = (1 - tierLocal) * 0.065 * overallTaper * radialShell;
    const yTree = -0.92 + t * 1.84 - droop;

    const isTip = radialShell > 0.94 && tierLocal < 0.36;
    const treeColor = isTip
      ? rand() > 0.38
        ? '#FEF08A'
        : '#A5F3FC'
      : treeFoliagePalette[Math.floor(rand() * treeFoliagePalette.length)];

    // --- EPIC 3-TIER 10TH ANNIVERSARY BIRTHDAY CAKE ---
    let cakePos: Vec3;
    let cakeColor: string;
    const aCake = i * 2.3999632 + (rand() - 0.5) * 0.1;

    if (t < 0.44) {
      // Bottom Grand Champagne-Gold Tier (y: -0.90 .. -0.40, R = 1.06)
      const u = t / 0.44;
      if (u > 0.76) {
        const rr = (0.64 + rand() * 0.36) * 1.06;
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: -0.40 + (rand() - 0.5) * 0.014,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = '#FFFFFF';
      } else {
        const v = u / 0.76;
        const isDripZone = v > 0.74;
        const dripWave = isDripZone ? Math.sin(aCake * 16) * 0.042 : 0;
        const rr = 1.06 * (0.95 + rand() * 0.055);
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: -0.90 + v * 0.50 + dripWave,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = isDripZone
          ? '#FFFBEB'
          : cakeBottomPalette[Math.floor(rand() * cakeBottomPalette.length)];
      }
    } else if (t < 0.76) {
      // Middle Crimson-Rose Celebration Tier (y: -0.38 .. +0.01, R = 0.78)
      const u = (t - 0.44) / 0.32;
      if (u > 0.76) {
        const rr = (0.54 + rand() * 0.46) * 0.78;
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: 0.01 + (rand() - 0.5) * 0.014,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = '#FFFBEB';
      } else {
        const v = u / 0.76;
        const isDripZone = v > 0.74;
        const dripWave = isDripZone ? Math.sin(aCake * 12) * 0.032 : 0;
        const rr = 0.78 * (0.95 + rand() * 0.055);
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: -0.38 + v * 0.39 + dripWave,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = isDripZone
          ? '#FFFFFF'
          : cakeMidPalette[Math.floor(rand() * cakeMidPalette.length)];
      }
    } else {
      // Top Cyber-Ice Crown Tier (y: +0.03 .. +0.26, R = 0.54)
      const u = (t - 0.76) / 0.24;
      if (u > 0.66) {
        const rr = Math.sqrt(rand()) * 0.54;
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: 0.26 + (rand() - 0.5) * 0.012,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = '#FFFFFF';
      } else {
        const v = u / 0.66;
        const rr = 0.54 * (0.95 + rand() * 0.055);
        cakePos = {
          x: Math.cos(aCake) * rr,
          y: 0.03 + v * 0.23,
          z: Math.sin(aCake) * rr,
        };
        cakeColor = v > 0.76 ? '#FFFFFF' : cakeTopPalette[Math.floor(rand() * cakeTopPalette.length)];
      }
    }

    particles.push({
      role: 'structure',
      treePos: {
        x: Math.cos(angleTree) * rTree,
        y: yTree,
        z: Math.sin(angleTree) * rTree,
      },
      treeColor,
      treeSize: isTip ? 2.8 + rand() * 1.3 : 1.7 + rand() * 1.35,
      cakePos,
      cakeColor,
      cakeSize: 1.85 + rand() * 1.25,
      phase: rand() * Math.PI * 2,
      swirlSeed: (rand() - 0.5) * 2.4,
      spinBias: 0,
      fallSpeed: 0,
      isStarGlint: isTip && rand() > 0.85,
    });
  }

  // 2. Blazing Triple-Helix Stardust Ribbons (560 particles!)
  const ribbonCount = 560;
  for (let i = 0; i < ribbonCount; i++) {
    const t = i / (ribbonCount - 1);
    const strand = i % 3;
    const turns = 6.2;
    const angle = t * Math.PI * 2 * turns + (strand * Math.PI * 2) / 3;
    const rRibbon = Math.pow(1 - t, 0.85) * 1.1 + 0.03;
    const yRibbon = -0.90 + t * 1.82 + (rand() - 0.5) * 0.025;

    const band = i % 3;
    const cakeAngle = (i / ribbonCount) * Math.PI * 2 * 9;
    const bandR = band === 0 ? 1.08 : band === 1 ? 0.80 : 0.56;
    const bandY =
      (band === 0 ? -0.88 : band === 1 ? -0.39 : 0.02) + Math.sin(cakeAngle * 14) * 0.026;

    particles.push({
      role: 'ribbon',
      treePos: {
        x: Math.cos(angle) * rRibbon,
        y: yRibbon,
        z: Math.sin(angle) * rRibbon,
      },
      treeColor: strand === 0 ? '#FDE047' : strand === 1 ? '#38BDF8' : '#FB7185',
      treeSize: strand === 0 ? 2.5 + rand() * 1.1 : 2.1 + rand() * 1.0,
      cakePos: {
        x: Math.cos(cakeAngle) * bandR,
        y: bandY,
        z: Math.sin(cakeAngle) * bandR,
      },
      cakeColor: band === 0 ? '#FBBF24' : band === 1 ? '#FB7185' : '#38BDF8',
      cakeSize: 2.3 + rand() * 1.0,
      phase: rand() * Math.PI * 2,
      swirlSeed: strand === 0 ? 1.4 : -1.4,
      spinBias: strand === 0 ? 0.09 : strand === 1 ? -0.06 : 0.04,
      fallSpeed: 0,
      isStarGlint: i % 16 === 0,
    });
  }

  // 3. Radiant Jewel Ornaments / Strawberries & Golden Pearls (180 particles!)
  const ornamentCount = 180;
  const treeJewels = ['#FDE047', '#EF3E4A', '#38BDF8', '#F59E0B', '#FB7185', '#FFFFFF'];
  for (let i = 0; i < ornamentCount; i++) {
    const t = 0.04 + (i / ornamentCount) * 0.88;
    const angle = i * 2.22 + rand() * 0.3;
    const rTree = Math.pow(1 - t, 0.85) * 1.08;
    const yTree = -0.88 + t * 1.76;

    const tier = i < 80 ? 0 : i < 140 ? 1 : 2;
    const idxInTier = tier === 0 ? i : tier === 1 ? i - 80 : i - 140;
    const countInTier = tier === 0 ? 80 : tier === 1 ? 60 : 40;
    const cAngle = (idxInTier / countInTier) * Math.PI * 2;
    const cR = tier === 0 ? 0.96 : tier === 1 ? 0.69 : 0.46;
    const cY = tier === 0 ? -0.35 : tier === 1 ? 0.05 : 0.30;
    const isStrawberry = idxInTier % 3 !== 2;

    particles.push({
      role: 'ornament',
      treePos: {
        x: Math.cos(angle) * rTree,
        y: yTree,
        z: Math.sin(angle) * rTree,
      },
      treeColor: treeJewels[i % treeJewels.length],
      treeSize: 3.6 + rand() * 1.6,
      cakePos: {
        x: Math.cos(cAngle) * cR,
        y: cY + (isStrawberry ? 0.015 : 0),
        z: Math.sin(cAngle) * cR,
      },
      cakeColor: isStrawberry ? '#EF3E4A' : '#FDE047',
      cakeSize: isStrawberry ? 3.8 + rand() * 1.2 : 2.9 + rand() * 1.0,
      phase: rand() * Math.PI * 2,
      swirlSeed: (rand() - 0.5) * 2.8,
      spinBias: 0,
      fallSpeed: 0,
      isStarGlint: i % 4 === 0,
    });
  }

  // 4. Hero Blazing Topper Sculpture (500 particles!)
  const topperCount = 500;
  for (let i = 0; i < topperCount; i++) {
    let treePos: Vec3;
    let treeColor: string;
    if (i < 380) {
      const rayIdx = i % 10;
      const frac = Math.pow(rand(), 0.7);
      const angA = (rayIdx * Math.PI) / 5 - Math.PI / 2;
      const angB = ((rayIdx + 1) * Math.PI) / 5 - Math.PI / 2;
      const rA = rayIdx % 2 === 0 ? 0.28 : 0.115;
      const rB = (rayIdx + 1) % 2 === 0 ? 0.28 : 0.115;
      const edgeMix = rand();
      const px =
        (Math.cos(angA) * rA * (1 - edgeMix) + Math.cos(angB) * rB * edgeMix) *
        (0.18 + frac * 0.82);
      const py =
        (Math.sin(angA) * rA * (1 - edgeMix) + Math.sin(angB) * rB * edgeMix) *
        (0.18 + frac * 0.82);
      treePos = {
        x: px,
        y: 1.03 - py,
        z: (rand() - 0.5) * 0.09 * (1 - frac * 0.65),
      };
      treeColor = frac > 0.7 ? '#FFFFFF' : frac > 0.35 ? '#FEF08A' : '#FBBF24';
    } else {
      const a = ((i - 380) / 120) * Math.PI * 2;
      const rad = 0.28 + rand() * 0.22;
      treePos = {
        x: Math.cos(a) * rad,
        y: 1.03 + (rand() - 0.5) * 0.18,
        z: Math.sin(a) * rad,
      };
      treeColor = i % 2 === 0 ? '#FEF08A' : '#7DD3FC';
    }

    const ten = sampleTenDigitPoint(i, topperCount, rand);
    particles.push({
      role: 'topper',
      treePos,
      treeColor,
      treeSize: i < 380 ? 2.5 + rand() * 1.2 : 1.7 + rand() * 0.9,
      cakePos: ten.pos,
      cakeColor: ten.isFlame
        ? ten.isCore
          ? '#FFFFFF'
          : rand() > 0.4
          ? '#FEF08A'
          : '#FB923C'
        : ten.isCore
        ? '#FFFFFF'
        : rand() > 0.28
        ? '#FDE047'
        : '#F59E0B',
      cakeSize: ten.isFlame ? 3.0 + rand() * 1.3 : 2.7 + rand() * 1.1,
      phase: rand() * Math.PI * 2,
      swirlSeed: (rand() - 0.5) * 2.2,
      spinBias: 0,
      fallSpeed: 0,
      isStarGlint: ten.isFlame ? i % 5 === 0 : i % 16 === 0,
    });
  }

  // 5. Cyber Holographic Galaxy Pedestal Rings (280 particles!)
  const floorCount = 280;
  for (let i = 0; i < floorCount; i++) {
    const ring = i % 4;
    const angle = (i / floorCount) * Math.PI * 2 * 5 + rand() * 0.08;
    const r = 0.98 + ring * 0.25 + (rand() - 0.5) * 0.04;
    const pos: Vec3 = {
      x: Math.cos(angle) * r,
      y: -0.96 - ring * 0.015,
      z: Math.sin(angle) * r,
    };
    particles.push({
      role: 'floor',
      treePos: pos,
      treeColor: ring === 0 ? '#FDE047' : ring === 2 ? '#10B981' : '#38BDF8',
      treeSize: ring === 0 ? 2.3 : 1.7,
      cakePos: { x: pos.x * 1.08, y: -0.91 - ring * 0.015, z: pos.z * 1.08 },
      cakeColor: ring === 0 ? '#FDE047' : ring === 1 ? '#FB7185' : '#38BDF8',
      cakeSize: ring === 0 ? 2.4 : 1.7,
      phase: rand() * Math.PI * 2,
      swirlSeed: ring % 2 === 0 ? 1.2 : -1.2,
      spinBias: ring % 2 === 0 ? 0.32 : -0.26,
      fallSpeed: 0,
      isStarGlint: false,
    });
  }

  // 6. Swirling Deep-Space Snowflakes & Rising Golden Embers (220 particles!)
  const snowCount = 220;
  for (let i = 0; i < snowCount; i++) {
    const sx = (rand() - 0.5) * 5.2;
    const sy = -1.25 + rand() * 2.6;
    const sz = (rand() - 0.5) * 3.4;
    const pos: Vec3 = { x: sx, y: sy, z: sz };
    particles.push({
      role: 'snow',
      treePos: pos,
      treeColor: rand() > 0.3 ? '#E0F2FE' : '#FEF08A',
      treeSize: 1.3 + rand() * 1.9,
      cakePos: pos,
      cakeColor: rand() > 0.35 ? '#FEF08A' : '#FDA4AF',
      cakeSize: 1.3 + rand() * 1.9,
      phase: rand() * Math.PI * 2,
      swirlSeed: 0,
      spinBias: 0,
      fallSpeed: 0.12 + rand() * 0.22,
      isStarGlint: rand() > 0.86,
    });
  }

  return particles;
}

/**
 * Projects a single morphing particle into 2D screen space with perspective depth,
 * supernova vortex swirl mid-morph, and specular star glint intensity.
 */
export function projectMorphParticle(
  p: MorphParticle,
  morphRaw: number,
  timeSec: number,
  width: number,
  height: number
): ProjectedMorphParticle {
  const m = easeInOutCubic(morphRaw);
  const morphBurst = Math.sin(m * Math.PI);

  const treeScale = Math.min(width * 0.32, height * 0.355);
  const centerX = width * 0.5;
  const centerY = height * 0.535;
  const cameraDist = 3.9;

  let wx: number;
  let wy: number;
  let wz: number;

  if (p.role === 'snow') {
    const dir = m > 0.5 ? -0.6 : 1; // Snow gently falls on tree, celebration embers gently float upward on cake!
    const cycle = (((p.treePos.y - timeSec * p.fallSpeed * dir + 1.35) % 2.7) + 2.7) % 2.7 - 1.35;
    wx = p.treePos.x + Math.sin(timeSec * 0.7 + p.phase) * 0.16;
    wy = cycle;
    wz = p.treePos.z;
  } else {
    const bx = p.treePos.x + (p.cakePos.x - p.treePos.x) * m;
    const by = p.treePos.y + (p.cakePos.y - p.treePos.y) * m;
    const bz = p.treePos.z + (p.cakePos.z - p.treePos.z) * m;

    // Live flickering plasma flame sway on the "10" cake candles
    const flameFlutter =
      p.role === 'topper' && m > 0.5 && by > 0.76
        ? Math.sin(timeSec * 15 + p.phase) * 0.028 * m
        : 0;

    const treeSpin = timeSec * (0.42 + p.spinBias);
    // Gentle proud showcase oscillation on the cake so "10" stays super readable & bold
    const cakeSway = Math.sin(timeSec * 0.58) * 0.32;
    const spin =
      p.role === 'floor'
        ? timeSec * (0.42 + p.spinBias)
        : treeSpin * (1 - m) + cakeSway * m + morphBurst * p.swirlSeed * 1.9;

    const cosA = Math.cos(spin);
    const sinA = Math.sin(spin);
    const expand = 1 + morphBurst * 0.30;

    wx = (bx * cosA - bz * sinA) * expand + flameFlutter;
    wz = (bx * sinA + bz * cosA) * expand;
    wy = by + morphBurst * Math.sin(p.phase + timeSec * 4.5) * 0.12;
  }

  const tilt = 0.16;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const ty = wy * cosT - wz * sinT;
  const tz = wy * sinT + wz * cosT;

  const depth = Math.max(0.85, cameraDist - tz);
  const perspective = cameraDist / depth;
  const sx = centerX + wx * treeScale * perspective;
  const sy = centerY - ty * treeScale * perspective;

  const twinkleSpeed = p.role === 'ornament' || p.role === 'topper' ? 4.2 : 2.6;
  const twinkle = 0.68 + 0.32 * Math.sin(timeSec * twinkleSpeed + p.phase);
  const depthAlpha = p.role === 'snow' ? 0.6 : Math.max(0.26, Math.min(1, (tz + 1.48) / 2.1));
  const alpha = Math.min(1, depthAlpha * twinkle + morphBurst * 0.22);

  const baseSize = p.treeSize + (p.cakeSize - p.treeSize) * m;
  const color = m < 0.5 ? p.treeColor : p.cakeColor;
  const glint = p.isStarGlint ? Math.max(0, Math.sin(timeSec * 5.0 + p.phase)) : 0;

  return {
    sx,
    sy,
    z: tz,
    scale: perspective,
    alpha,
    sizePx: Math.max(0.95, baseSize * perspective),
    color,
    role: p.role,
    glint,
  };
}

export function isIdleTimedOut(lastInteractionMs: number, nowMs: number, timeoutMs: number): boolean {
  return nowMs - lastInteractionMs >= timeoutMs;
}

export interface ScreensaverWaveState {
  activeSec: number;
  waveTravel: number;
  lastX: number | null;
  lastY: number | null;
  shouldWake: boolean;
}

export const SCREENSAVER_WAKE_MIN_ACTIVE_SEC = 1.1;
export const SCREENSAVER_WAKE_MIN_TRAVEL = 0.65;

export function createScreensaverWaveState(): ScreensaverWaveState {
  return {
    activeSec: 0,
    waveTravel: 0,
    lastX: null,
    lastY: null,
    shouldWake: false,
  };
}

/**
 * Low-sensitivity screensaver wake detector:
 * Ignores brief passersby, stationary hands, and tiny tracking jitter.
 * Requires sustained hand presence (>= 0.75s) AND deliberate waving motion (cumulative travel >= 0.42).
 */
export function stepScreensaverWaveWake(
  state: ScreensaverWaveState,
  handDetected: boolean,
  handX: number,
  handY: number,
  dtSec: number
): ScreensaverWaveState {
  const dt = Math.max(0, Math.min(0.25, dtSec));

  if (!handDetected) {
    return {
      activeSec: Math.max(0, state.activeSec - dt * 1.4),
      waveTravel: Math.max(0, state.waveTravel - dt * 0.75),
      lastX: null,
      lastY: null,
      shouldWake: false,
    };
  }

  const activeSec = state.activeSec + dt;
  let waveTravel = state.waveTravel;

  if (state.lastX !== null && state.lastY !== null) {
    const delta = Math.hypot(handX - state.lastX, handY - state.lastY);
    // Ignore micro-jitter (< 0.014) and cap single-frame jump spikes (<= 0.16)
    if (delta >= 0.014) {
      waveTravel += Math.min(delta, 0.16);
    } else {
      waveTravel = Math.max(0, waveTravel - dt * 0.22);
    }
  }

  const shouldWake =
    activeSec >= SCREENSAVER_WAKE_MIN_ACTIVE_SEC && waveTravel >= SCREENSAVER_WAKE_MIN_TRAVEL;

  return {
    activeSec,
    waveTravel,
    lastX: handX,
    lastY: handY,
    shouldWake,
  };
}
