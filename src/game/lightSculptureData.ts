export const SCULPTURE_KIND = {
  FOLIAGE: 0,
  GARLAND: 1,
  GLINT: 2,
  STAR: 3,
  GROUND: 4,
  SNOW: 5,
  FLARE: 6,
  SPARK: 7,
  DUST: 8,
  TRUNK: 9,
  PEARL: 10,
  ORNAMENT: 11,
} as const;

export type SculptureKind = (typeof SCULPTURE_KIND)[keyof typeof SCULPTURE_KIND];

/**
 * Shared 3D world metrics matching luxury WebGL light-sculpture proportions.
 * Both the Christmas Tree and the 10th Anniversary Cake stand on the exact same
 * obsidian mirror floor (FLOOR_Y) with matched crown height & visual weight.
 */
export const SCULPTURE_METRICS = {
  BASE_Y: -4.1,
  HEIGHT: 9.8,
  RADIUS: 3.8,
  TIERS: 6,
  TRUNK_H: 1.8,
  FLOOR_Y: -5.9,
  TREE_TOP: [0, 6.05, 0] as readonly [number, number, number],
  CAKE_FLAME_LEFT: [-0.84, 5.22, 0] as readonly [number, number, number],
  CAKE_FLAME_RIGHT: [0.62, 5.22, 0] as readonly [number, number, number],
  RING_INNER_R: 4.5,
  RING_OUTER_R: 6.35,
  BLAST_CENTER_Y: -0.5,
  BLAST_RADIUS: 8.2,
  BLAST_FAR: 12.2,
} as const;

/**
 * Signature Octy-10/xmas Rose-Gold & Blue-Pink Aurora Palette (linear RGB).
 * Indices align 1-to-1 with the GLSL uPalette[17] uniform array.
 */
export const LUXURY_PALETTE_COLORS: readonly (readonly [number, number, number])[] = [
  [1.0, 0.56, 0.18],    // 0: GOLD
  [1.0, 0.80, 0.48],    // 1: CHAMPAGNE
  [1.0, 0.95, 0.86],    // 2: IVORY
  [0.82, 0.88, 1.0],    // 3: PLATINUM
  [0.08, 0.34, 0.96],   // 4: SAPPHIRE
  [0.16, 0.66, 1.0],    // 5: AURORA
  [0.94, 0.24, 0.60],   // 6: ROSE
  [1.0, 0.50, 0.62],    // 7: BLUSH
  [0.46, 0.16, 0.86],   // 8: NEBULA
  [0.94, 0.24, 0.60],   // 9: BAUBLE (Rose glass)
  [1.0, 0.50, 0.62],    // 10: BAUBLE_SOFT (Blush lacquer)
  [1.0, 0.50, 0.62],    // 11: BULB_A
  [0.94, 0.24, 0.60],   // 12: BULB_B
  [0.0022, 0.001, 0.004],   // 13: NIGHT_LOW
  [0.0003, 0.0004, 0.002],  // 14: NIGHT_HIGH
  [0.90, 0.92, 1.12],   // 15: GRADE_LOW
  [1.04, 1.0, 0.95],    // 16: GRADE_HIGH
];

export const PARTICLE_STRIDE = 14; // aTree(3) + aCake(3) + aBurst(3) + aData(4) + aCakeMeta(1)

export interface LightSculptureGeometry {
  additiveData: Float32Array;
  additiveCount: number;
  ornamentData: Float32Array;
  ornamentCount: number;
  totalCount: number;
}

const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function createMulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 6-tier scalloped Christmas tree radius profile matching Octy-10/xmas */
function treeRadiusAt(h: number): number {
  const tierFrac = (h * SCULPTURE_METRICS.TIERS) % 1;
  return SCULPTURE_METRICS.RADIUS * Math.max(0, 1 - h) * (1 - 0.17 * Math.sqrt(tierFrac));
}

function treePoint(h: number, angle: number, r: number): [number, number, number] {
  return [
    Math.cos(angle) * r,
    SCULPTURE_METRICS.BASE_Y + h * SCULPTURE_METRICS.HEIGHT - 0.3 * (r / SCULPTURE_METRICS.RADIUS),
    Math.sin(angle) * r,
  ];
}

function garlandPoint(
  t: number,
  radialJitter: number,
  turns: number,
  angleOffset: number,
  radiusScale: number,
  radiusPad: number
): [number, number, number] {
  const h = 0.03 + 0.92 * t;
  const r = SCULPTURE_METRICS.RADIUS * (1 - h) * radiusScale + radiusPad + radialJitter;
  return treePoint(h, t * turns * TAU + angleOffset, r);
}

/**
 * 3-Tier Luxury 10th Anniversary Cake dimensions (matched height & stage footprint to the Tree).
 */
const CAKE_TIERS = [
  { yBot: -4.55, yTop: -2.25, radius: 3.45, weight: 0.45 },
  { yBot: -2.25, yTop: -0.18, radius: 2.50, weight: 0.33 },
  { yBot: -0.18, yTop: 1.62, radius: 1.64, weight: 0.22 },
] as const;

function sampleCakeShellPoint(
  u: number,
  angle: number,
  isVolume: boolean,
  rand: () => number
): { pos: [number, number, number]; tierRatio: number; isRim: boolean } {
  const tier =
    u < CAKE_TIERS[0].weight
      ? CAKE_TIERS[0]
      : u < CAKE_TIERS[0].weight + CAKE_TIERS[1].weight
      ? CAKE_TIERS[1]
      : CAKE_TIERS[2];

  const localU =
    tier === CAKE_TIERS[0]
      ? u / CAKE_TIERS[0].weight
      : tier === CAKE_TIERS[1]
      ? (u - CAKE_TIERS[0].weight) / CAKE_TIERS[1].weight
      : (u - CAKE_TIERS[0].weight - CAKE_TIERS[1].weight) / CAKE_TIERS[2].weight;

  const tierH = tier.yTop - tier.yBot;

  if (isVolume) {
    // Soft glowing inner sponge cloud so the cake has luminous 3D depth with zero hollow gap
    const r = tier.radius * Math.pow(rand(), 0.48) * 0.92;
    const y = tier.yBot + rand() * tierH;
    return {
      pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
      tierRatio: (y - tier.yBot) / tierH,
      isRim: false,
    };
  }

  // 22% of shell particles paint the luminous frosting top deck of each tier
  if (localU > 0.78) {
    const innerBound =
      tier === CAKE_TIERS[0]
        ? CAKE_TIERS[1].radius * 0.88
        : tier === CAKE_TIERS[1]
        ? CAKE_TIERS[2].radius * 0.86
        : 0.08;
    const f = Math.sqrt(rand());
    const r = innerBound + (tier.radius - innerBound) * f;
    const isOuterRim = r > tier.radius * 0.93;
    const y = tier.yTop + (isOuterRim ? 0.05 : 0) + (rand() - 0.5) * 0.04;
    return {
      pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
      tierRatio: 0.98,
      isRim: isOuterRim,
    };
  }

  // Cylindrical couture cake wall with gentle scalloped frosting drip along top 16%
  const v = localU / 0.78;
  const scallopFreq = tier === CAKE_TIERS[0] ? 18 : tier === CAKE_TIERS[1] ? 14 : 10;
  const nearTop = v > 0.82;
  const dripOffset = nearTop ? Math.sin(angle * scallopFreq) * 0.14 * ((v - 0.82) / 0.18) : 0;
  const r = tier.radius * (0.985 + (rand() - 0.5) * 0.045) + (nearTop ? 0.05 : 0);
  const y = tier.yBot + v * tierH - Math.max(0, -dripOffset);
  return {
    pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
    tierRatio: v,
    isRim: nearTop || v < 0.06,
  };
}

/**
 * Samples a bold, sculptural 3D particle on the glowing "10" birthday numeral candles
 * perched atop Tier 3 of the 10th Anniversary cake (y: 1.72 -> 4.78).
 */
function sampleTenCandlePoint(
  idx: number,
  total: number,
  rand: () => number
): { pos: [number, number, number]; isFlame: boolean } {
  const flameCount = Math.floor(total * 0.18);
  if (idx < flameCount) {
    const onOne = idx % 2 === 0;
    const cx = onOne ? SCULPTURE_METRICS.CAKE_FLAME_LEFT[0] : SCULPTURE_METRICS.CAKE_FLAME_RIGHT[0];
    const u = rand();
    const h = u * 0.88;
    const r = Math.sin(u * Math.PI) * 0.24 * (1 - u * 0.35);
    const a = rand() * TAU;
    const shell = Math.pow(rand(), 0.45);
    return {
      pos: [cx + Math.cos(a) * r * shell, 4.78 + h, Math.sin(a) * r * shell],
      isFlame: true,
    };
  }

  const bodyIdx = idx - flameCount;
  const bodyTotal = Math.max(1, total - flameCount);
  const ratio = bodyIdx / bodyTotal;
  const thick = (rand() - 0.5) * 0.28;
  const depth = (rand() - 0.5) * 0.26;

  // Bold sculpted "1" (centered x = -0.84, y: 1.74 -> 4.68)
  if (ratio < 0.37) {
    const u = ratio / 0.37;
    if (u < 0.65) {
      const v = u / 0.65;
      return {
        pos: [-0.84 + thick, 1.78 + v * 2.86, depth],
        isFlame: false,
      };
    }
    if (u < 0.84) {
      const v = (u - 0.65) / 0.19;
      return {
        pos: [-0.84 - v * 0.58 + thick * 0.5, 4.62 - v * 0.56 + thick * 0.5, depth],
        isFlame: false,
      };
    }
    const v = (u - 0.84) / 0.16;
    return {
      pos: [-1.40 + v * 1.12, 1.78 + thick * 0.5, depth],
      isFlame: false,
    };
  }

  // Bold sculpted "0" (centered x = +0.62, y = 3.22, rx = 0.78, ry = 1.44)
  const u = (ratio - 0.37) / 0.63;
  const theta = u * TAU;
  const ringOff = (rand() - 0.5) * 0.28;
  return {
    pos: [0.62 + Math.cos(theta) * (0.78 + ringOff), 3.22 + Math.sin(theta) * (1.44 + ringOff), depth],
    isFlame: false,
  };
}

/**
 * Generates draped catenary pearl swags for the Christmas tree's 5 lower tier edges
 * AND matching couture frosting pearl swags for all 3 tiers of the 10th Anniversary cake.
 */
function buildPearlSwags(): {
  treePearls: [number, number, number][];
  cakePearls: [number, number, number][];
  treeHooks: { point: [number, number, number]; h: number }[];
} {
  const treePearls: [number, number, number][] = [];
  const treeHooks: { point: [number, number, number]; h: number }[] = [];
  const pearlStep = 0.082;

  for (let n = 0; n < SCULPTURE_METRICS.TIERS - 1; n++) {
    const h = (n + 0.002) / SCULPTURE_METRICS.TIERS;
    const reach = treeRadiusAt(h) + 0.05;
    const swags = Math.max(5, Math.round(reach * 3.2));
    const sag = 0.12 + 0.06 * reach;
    const offset = n * 0.9;
    for (let s = 0; s < swags; s++) {
      const a0 = offset + (s / swags) * TAU;
      treeHooks.push({ point: treePoint(h, a0, reach), h });
      const steps = Math.max(4, Math.round(((TAU / swags) * reach + sag) / pearlStep));
      for (let k = 1; k < steps; k++) {
        const u = k / steps;
        const arch = Math.sin(Math.PI * u);
        const pt = treePoint(h, a0 + (u * TAU) / swags, reach + 0.04 * arch);
        pt[1] -= sag * arch;
        treePearls.push(pt);
      }
    }
  }

  // Match exact pearl count onto graceful draped frosting swags around all 3 cake tiers!
  const cakePearls: [number, number, number][] = [];
  const tierSwags = [
    { y: CAKE_TIERS[0].yTop - 0.05, r: CAKE_TIERS[0].radius + 0.09, count: 14, sag: 0.42, share: 0.46 },
    { y: CAKE_TIERS[1].yTop - 0.05, r: CAKE_TIERS[1].radius + 0.09, count: 10, sag: 0.34, share: 0.33 },
    { y: CAKE_TIERS[2].yTop - 0.04, r: CAKE_TIERS[2].radius + 0.08, count: 7, sag: 0.25, share: 0.21 },
  ];

  const totalPearls = treePearls.length;
  for (let tIdx = 0; tIdx < tierSwags.length; tIdx++) {
    const ts = tierSwags[tIdx];
    const targetCount =
      tIdx === tierSwags.length - 1
        ? totalPearls - cakePearls.length
        : Math.round(totalPearls * ts.share);
    for (let i = 0; i < targetCount; i++) {
      const u = i / Math.max(1, targetCount);
      const ang = u * TAU;
      const swagPos = (u * ts.count) % 1;
      const arch = Math.sin(Math.PI * swagPos);
      const r = ts.r + 0.04 * arch;
      const y = ts.y - ts.sag * arch;
      cakePearls.push([Math.cos(ang) * r, y, Math.sin(ang) * r]);
    }
  }

  return { treePearls, cakePearls, treeHooks };
}

/**
 * Generates the complete paired 3D WebGL2 Light-Sculpture point cloud:
 * - Additive light beads (Foliage/Cake tiers, Garlands, Pearls, Glints, "10" Candles / Star, Trunk / Cake Stand, Mirror Ground, Snow, Dust, Spark, Crown Flares)
 * - Solid depth-sorted Ray-Traced 3D Ornaments (Champagne Gold Metal, Ivory Pearl, Rose Glass, Blush Heart)
 */
export function generateLightSculptureData(
  density = 1.0,
  seed = 1225
): LightSculptureGeometry {
  const rand = createMulberry32(seed);
  const gauss = () =>
    Math.sqrt(-2 * Math.log(Math.max(1e-6, 1 - rand()))) * Math.cos(TAU * rand());
  const scaleCount = (n: number) => Math.max(1, Math.round(n * density));
  const powRange = (min: number, max: number, p: number) => min + (max - min) * Math.pow(rand(), p);
  const delayOf = (h: number) => Math.min(1, (1 - h) * 0.72 + rand() * 0.28);
  const coneDist = (u: number) => 1 - Math.sqrt(Math.max(0, 1 - u));

  const { treePearls, cakePearls, treeHooks } = buildPearlSwags();

  // Firework-bloom spokes used for mid-morph swirling stardust expansion
  const spokes = Array.from({ length: 120 }, () => ({
    cosPhi: rand() * 2 - 1,
    theta: rand() * TAU,
    len: SCULPTURE_METRICS.BLAST_RADIUS * (0.35 + 0.65 * Math.pow(rand(), 0.7)),
  }));
  const sphericalPoint = (cosPhi: number, theta: number, r: number): [number, number, number] => [
    Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi)) * r * Math.cos(theta),
    SCULPTURE_METRICS.BLAST_CENTER_Y + cosPhi * r,
    Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi)) * r * Math.sin(theta),
  ];
  const sampleBurst = (): [number, number, number] => {
    const pick = rand();
    if (pick < 0.48) {
      return sphericalPoint(rand() * 2 - 1, rand() * TAU, 1.2 + (SCULPTURE_METRICS.BLAST_FAR - 1.2) * Math.pow(rand(), 0.8));
    }
    const sp = spokes[Math.floor(rand() * spokes.length)];
    const isTip = pick > 0.86;
    const spread = isTip ? 0.06 : 0.022;
    const c = Math.max(-0.998, Math.min(0.998, sp.cosPhi + gauss() * spread));
    const th = sp.theta + (gauss() * spread) / Math.sqrt(1 - c * c);
    const rr = isTip ? sp.len + gauss() * 0.25 : 0.6 + (sp.len - 0.6) * Math.pow(rand(), 0.6);
    return sphericalPoint(c, th, rr);
  };

  const counts = {
    shell: scaleCount(8400),
    volume: scaleCount(4600),
    garland: scaleCount(1500),
    glint: scaleCount(560),
    pearl: treePearls.length,
    star: scaleCount(680), // generously dense so the "10" birthday candle digits are crystal-clear!
    trunk: scaleCount(380),
    ground: scaleCount(3000),
    snow: scaleCount(380),
    flare: 2, // 1 unified apex star on Tree -> splits into 2 candle flames on Cake!
    spark: scaleCount(1600),
    dust: scaleCount(860),
  };

  const ornamentTargetCount = scaleCount(128) + treeHooks.length;
  const additiveCount = Object.values(counts).reduce((acc, v) => acc + v, 0);

  const additiveData = new Float32Array(additiveCount * PARTICLE_STRIDE);
  const ornamentData = new Float32Array(ornamentTargetCount * PARTICLE_STRIDE);
  let addCursor = 0;
  let ornCursor = 0;

  const pushAdd = (
    tree: readonly [number, number, number],
    cake: readonly [number, number, number],
    burst: readonly [number, number, number],
    phaseVariant: number,
    delay: number,
    size: number,
    kind: SculptureKind,
    cakeMeta = 0.5
  ) => {
    additiveData[addCursor++] = tree[0];
    additiveData[addCursor++] = tree[1];
    additiveData[addCursor++] = tree[2];
    additiveData[addCursor++] = cake[0];
    additiveData[addCursor++] = cake[1];
    additiveData[addCursor++] = cake[2];
    additiveData[addCursor++] = burst[0];
    additiveData[addCursor++] = burst[1];
    additiveData[addCursor++] = burst[2];
    additiveData[addCursor++] = phaseVariant;
    additiveData[addCursor++] = delay;
    additiveData[addCursor++] = size;
    additiveData[addCursor++] = kind;
    additiveData[addCursor++] = cakeMeta;
  };

  const pushOrn = (
    tree: readonly [number, number, number],
    cake: readonly [number, number, number],
    burst: readonly [number, number, number],
    phaseVariant: number,
    delay: number,
    size: number,
    cakeMeta = 0.5
  ) => {
    ornamentData[ornCursor++] = tree[0];
    ornamentData[ornCursor++] = tree[1];
    ornamentData[ornCursor++] = tree[2];
    ornamentData[ornCursor++] = cake[0];
    ornamentData[ornCursor++] = cake[1];
    ornamentData[ornCursor++] = cake[2];
    ornamentData[ornCursor++] = burst[0];
    ornamentData[ornCursor++] = burst[1];
    ornamentData[ornCursor++] = burst[2];
    ornamentData[ornCursor++] = phaseVariant;
    ornamentData[ornCursor++] = delay;
    ornamentData[ornCursor++] = size;
    ornamentData[ornCursor++] = SCULPTURE_KIND.ORNAMENT;
    ornamentData[ornCursor++] = cakeMeta;
  };

  // 1. Sculptural Shell (Tree 6-tier foliage <-> Cake 3-tier couture frosting & walls)
  for (let i = 0; i < counts.shell; i++) {
    const u = (i + 0.5) / counts.shell;
    const h = coneDist(u);
    const rTree = treeRadiusAt(h) * (1.02 - 0.16 * rand() * rand());
    const isSkirtEdge = ((h * SCULPTURE_METRICS.TIERS) % 1) < 0.085 && rand() < 0.75;
    const pick = rand();
    const variant = isSkirtEdge ? 1 : pick < 0.1 ? 2 : pick < 0.3 ? 3 : 0;
    const taper = 1 - 0.48 * h;
    const cakeSample = sampleCakeShellPoint(u, i * GOLDEN_ANGLE, false, rand);
    // Encode cake rim highlight cleanly in cakeMeta (>0.92 means rim pearl frosting!)
    const cakeMeta = cakeSample.isRim ? 0.96 : cakeSample.tierRatio * 0.85;

    pushAdd(
      treePoint(h, i * GOLDEN_ANGLE, rTree),
      cakeSample.pos,
      sampleBurst(),
      variant + rand(),
      delayOf(h),
      powRange(0.036, 0.11, 2.4) * taper,
      SCULPTURE_KIND.FOLIAGE,
      cakeMeta
    );
  }

  // 2. Luminous Interior Volume (Tree pine depth <-> Cake warm glowing interior)
  for (let i = 0; i < counts.volume; i++) {
    const h = coneDist(rand());
    const rTree = treeRadiusAt(h) * Math.pow(rand(), 0.4);
    const taper = 1 - 0.48 * h;
    const cakeSample = sampleCakeShellPoint(rand(), rand() * TAU, true, rand);

    pushAdd(
      treePoint(h, rand() * TAU, rTree),
      cakeSample.pos,
      sampleBurst(),
      rand(),
      delayOf(h),
      powRange(0.04, 0.12, 2.2) * taper,
      SCULPTURE_KIND.FOLIAGE,
      cakeSample.tierRatio * 0.72
    );
  }

  // 3. Twin Counter-Spiraling Chasing Light Garlands (Tree <-> Cake)
  const warmGarlandCount = Math.round(counts.garland * 0.62);
  for (let i = 0; i < counts.garland; i++) {
    const t = rand();
    const h = 0.03 + 0.92 * t;
    const taper = 1 - 0.45 * h;
    const isWarm = i < warmGarlandCount;
    const tPt = isWarm
      ? garlandPoint(t, gauss() * 0.045, 5.5, 0, 0.97, 0.12)
      : garlandPoint(t, gauss() * 0.045, -3.5, 1.2, 1.03, 0.18);
    tPt[1] += gauss() * 0.035;

    // Matching twin silk light ribbons gracefully orbiting the 3-tier cake
    const cakeY = -4.35 + t * 5.95 + gauss() * 0.04;
    const cakeR =
      (cakeY < -2.25
        ? CAKE_TIERS[0].radius + 0.22
        : cakeY < -0.18
        ? CAKE_TIERS[1].radius + 0.24
        : CAKE_TIERS[2].radius + 0.24) +
      gauss() * 0.05;
    const cakeAng = isWarm ? t * 4.2 * TAU : -t * 3.0 * TAU + 1.4;
    const cPt: [number, number, number] = [Math.cos(cakeAng) * cakeR, cakeY, Math.sin(cakeAng) * cakeR];

    pushAdd(
      tPt,
      cPt,
      sampleBurst(),
      (isWarm ? 0 : 1) + t,
      delayOf(h),
      (isWarm ? powRange(0.068, 0.19, 1.8) : powRange(0.058, 0.16, 1.9)) * taper,
      SCULPTURE_KIND.GARLAND,
      t
    );
  }

  // 4. Diamond Cross-Spike Glints (Tree tips <-> Cake frosting rims & "10" sparkle)
  for (let i = 0; i < counts.glint; i++) {
    const h = coneDist(rand());
    const ang = rand() * TAU;
    const tPt = treePoint(h, ang, treeRadiusAt(h) * (0.94 + rand() * 0.12));

    let cPt: [number, number, number];
    if (i % 5 === 0) {
      // Twinkling diamond glints accenting the "10" birthday candles!
      cPt = sampleTenCandlePoint(i, counts.glint, rand).pos;
    } else {
      const tier = CAKE_TIERS[i % 3];
      const a = rand() * TAU;
      const y = tier.yTop - rand() * (tier.yTop - tier.yBot) * 0.35;
      const r = tier.radius + 0.08 + rand() * 0.08;
      cPt = [Math.cos(a) * r, y, Math.sin(a) * r];
    }

    pushAdd(
      tPt,
      cPt,
      sampleBurst(),
      rand(),
      delayOf(h),
      powRange(0.065, 0.16, 1.8) * (1 - 0.35 * h),
      SCULPTURE_KIND.GLINT,
      0.85
    );
  }

  // 5. Draped Couture Pearl Chains (Tree tier swags <-> Cake frosting swags)
  for (let i = 0; i < counts.pearl; i++) {
    const tp = treePearls[i];
    const cp = cakePearls[i];
    const h = Math.max(0, Math.min(1, (tp[1] - SCULPTURE_METRICS.BASE_Y) / SCULPTURE_METRICS.HEIGHT));
    pushAdd(
      tp,
      cp,
      sampleBurst(),
      rand(),
      delayOf(h),
      powRange(0.062, 0.105, 1.6),
      SCULPTURE_KIND.PEARL,
      0.92
    );
  }

  // 6. Hero Crown Particle Sculpture (Tree 5-Pointed 3D Star <-> Cake Sculpted "10" Candles + Flames)
  for (let i = 0; i < counts.star; i++) {
    // 5-pointed faceted 3D Christmas star perched at TREE_TOP
    const rayIdx = i % 10;
    const angA = (rayIdx * Math.PI) / 5 - Math.PI / 2;
    const angB = ((rayIdx + 1) * Math.PI) / 5 - Math.PI / 2;
    const rA = rayIdx % 2 === 0 ? 0.92 : 0.38;
    const rB = (rayIdx + 1) % 2 === 0 ? 0.92 : 0.38;
    const edgeMix = rand();
    const radialFrac = Math.pow(rand(), 0.58);
    const sx = (Math.cos(angA) * rA * (1 - edgeMix) + Math.cos(angB) * rB * edgeMix) * radialFrac;
    const sy = (Math.sin(angA) * rA * (1 - edgeMix) + Math.sin(angB) * rB * edgeMix) * radialFrac;
    const sz = (rand() - 0.5) * 0.28 * (1 - radialFrac * 0.65);
    const tPt: [number, number, number] = [
      SCULPTURE_METRICS.TREE_TOP[0] + sx,
      SCULPTURE_METRICS.TREE_TOP[1] - sy,
      SCULPTURE_METRICS.TREE_TOP[2] + sz,
    ];

    const ten = sampleTenCandlePoint(i, counts.star, rand);
    pushAdd(
      tPt,
      ten.pos,
      sampleBurst(),
      (ten.isFlame ? 1 : 0) + rand(),
      0.06 + rand() * 0.14,
      ten.isFlame ? powRange(0.085, 0.18, 1.6) : powRange(0.078, 0.155, 1.7),
      SCULPTURE_KIND.STAR,
      ten.isFlame ? 1.0 : 0.45
    );
  }

  // 7. Trunk <-> Sculpted Luxury Cake Pedestal Base (bridges down to FLOOR_Y mirror stage)
  for (let i = 0; i < counts.trunk; i++) {
    const v = rand();
    const ang = rand() * TAU;
    const rTrunk = (0.36 + 0.16 * (1 - v)) * Math.sqrt(rand());
    const tPt: [number, number, number] = [
      Math.cos(ang) * rTrunk,
      SCULPTURE_METRICS.FLOOR_Y + v * (SCULPTURE_METRICS.TRUNK_H + 0.55),
      Math.sin(ang) * rTrunk,
    ];

    // Fluted gold cake pedestal platter + tapered stem resting cleanly on FLOOR_Y
    let cPt: [number, number, number];
    if (i < counts.trunk * 0.55) {
      // Wide gilded cake platter rim right under Tier 1
      const platterR = 3.55 + rand() * 0.34;
      cPt = [Math.cos(ang) * platterR, -4.64 + (rand() - 0.5) * 0.14, Math.sin(ang) * platterR];
    } else {
      // Elegant sculpted pedestal base down to FLOOR_Y
      const stemV = rand();
      const stemR = 0.85 + Math.pow(1 - stemV, 1.4) * 1.35;
      cPt = [
        Math.cos(ang) * stemR * (0.86 + rand() * 0.14),
        SCULPTURE_METRICS.FLOOR_Y + stemV * 1.26,
        Math.sin(ang) * stemR * (0.86 + rand() * 0.14),
      ];
    }

    pushAdd(
      tPt,
      cPt,
      sampleBurst(),
      rand(),
      delayOf(0),
      powRange(0.048, 0.13, 2.1),
      SCULPTURE_KIND.TRUNK,
      0.5
    );
  }

  // 8. Obsidian Mirror Floor Light Carpet & Concentric Sweeping Rings
  for (let i = 0; i < counts.ground; i++) {
    const pick = rand();
    const ringType = pick < 0.2 ? 1 : pick < 0.36 ? 2 : 0;
    const rad =
      ringType === 1
        ? SCULPTURE_METRICS.RING_INNER_R + gauss() * 0.038
        : ringType === 2
        ? SCULPTURE_METRICS.RING_OUTER_R + gauss() * 0.048
        : 0.25 + 7.5 * Math.pow(rand(), 1.45);
    const ang = rand() * TAU;
    const pt: [number, number, number] = [
      Math.cos(ang) * rad,
      SCULPTURE_METRICS.FLOOR_Y + 0.02,
      Math.sin(ang) * rad,
    ];
    pushAdd(
      pt,
      pt,
      sphericalPoint(rand() * 2 - 1, rand() * TAU, 2.0 + (SCULPTURE_METRICS.BLAST_FAR - 2.0) * rand()),
      ringType + rand(),
      0.6 + rand() * 0.4,
      ringType > 0 ? powRange(0.048, 0.115, 1.8) : powRange(0.052, 0.16, 2.2),
      SCULPTURE_KIND.GROUND,
      0.5
    );
  }

  // 9. Gentle Falling Velvet Snowflakes
  for (let i = 0; i < counts.snow; i++) {
    const pt: [number, number, number] = [
      (rand() - 0.5) * 36,
      (rand() - 0.5) * 20,
      -15 + rand() * 22,
    ];
    pushAdd(pt, pt, [0, 0, 0], rand(), 0, 0.07 + rand() * rand() * 0.1, SCULPTURE_KIND.SNOW, 0.5);
  }

  // 10. Hero 8-Point Starburst Crown Flares (1 unified apex star on Tree -> 2 candle flames on Cake!)
  pushAdd(
    SCULPTURE_METRICS.TREE_TOP,
    SCULPTURE_METRICS.CAKE_FLAME_LEFT,
    [0, SCULPTURE_METRICS.BLAST_CENTER_Y, 0],
    0,
    0,
    6.1,
    SCULPTURE_KIND.FLARE,
    0.0
  );
  pushAdd(
    SCULPTURE_METRICS.TREE_TOP,
    SCULPTURE_METRICS.CAKE_FLAME_RIGHT,
    [0, SCULPTURE_METRICS.BLAST_CENTER_Y, 0],
    1,
    0,
    5.8,
    SCULPTURE_KIND.FLARE,
    1.0
  );

  // 11. Crown Gold-Dust Shower Sparks (emitted gracefully from top star / twin candles on burst!)
  for (let i = 0; i < counts.spark; i++) {
    const cosPhi = rand() * 2 - 1;
    const theta = rand() * TAU;
    const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
    const speed = 2.0 + rand() * 5.0;
    const vel: [number, number, number] = [
      Math.cos(theta) * sinPhi * speed,
      cosPhi * speed + 0.7,
      Math.sin(theta) * sinPhi * speed,
    ];
    // aCake encodes [slotIndex (0 or 1), lifeSeconds, hueSeed] for spark shader
    pushAdd(
      vel,
      [i % 2, 2.6 + rand() * 2.6, rand()],
      [0, 0, 0],
      rand(),
      0,
      powRange(0.055, 0.16, 1.7),
      SCULPTURE_KIND.SPARK,
      0.5
    );
  }

  // 12. Rising Spiral Gold Dust
  for (let i = 0; i < counts.dust; i++) {
    const isAurora = i % 3 === 0 ? 1 : 0;
    const params: [number, number, number] = [rand() * TAU, 0.018 + rand() * 0.032, 0.2 + rand() * 1.65];
    pushAdd(
      params,
      params,
      [0, 0, 0],
      isAurora + rand(),
      0,
      powRange(0.065, 0.19, 2.0),
      SCULPTURE_KIND.DUST,
      0.5
    );
  }

  // 13. Solid Depth-Sorted Ray-Traced 3D Ornaments (Champagne Metal, Pearl, Rose Glass, Blush Heart)
  const totalOrnaments = ornamentTargetCount;
  for (let i = 0; i < totalOrnaments; i++) {
    let tPt: [number, number, number];
    let h: number;
    let variant: number;
    let size: number;

    if (i < treeHooks.length) {
      tPt = treeHooks[i].point;
      h = treeHooks[i].h;
      variant = i % 4;
      size = 0.25 + rand() * 0.1;
    } else {
      h = 0.06 + 0.82 * coneDist(rand());
      const ang = (i - treeHooks.length) * GOLDEN_ANGLE + rand() * 0.25;
      tPt = treePoint(h, ang, treeRadiusAt(h) * (0.98 + rand() * 0.08));
      variant = i % 4;
      size = (0.23 + rand() * 0.13) * (1 - 0.34 * h);
    }

    // Matching Couture Cake Ornaments: evenly distributed around each tier's frosting lip & pearl swag hooks!
    const tier0End = Math.round(totalOrnaments * 0.45);
    const tier1End = Math.round(totalOrnaments * 0.78);
    const tierIdx = i < tier0End ? 0 : i < tier1End ? 1 : 2;
    const tierStart = tierIdx === 0 ? 0 : tierIdx === 1 ? tier0End : tier1End;
    const tierCount = Math.max(
      1,
      tierIdx === 0 ? tier0End : tierIdx === 1 ? tier1End - tier0End : totalOrnaments - tier1End
    );
    const localIdx = i - tierStart;
    const tier = CAKE_TIERS[tierIdx];
    const onTopEdge = localIdx % 2 === 0;
    const cakeAng = (localIdx / tierCount) * TAU + tierIdx * 0.42;
    const cakeR = onTopEdge ? tier.radius * 0.96 : tier.radius + 0.11;
    const cakeY = onTopEdge ? tier.yTop + 0.08 : tier.yBot + 0.20;
    const cPt: [number, number, number] = [Math.cos(cakeAng) * cakeR, cakeY, Math.sin(cakeAng) * cakeR];

    pushOrn(tPt, cPt, sampleBurst(), variant + rand() * 0.99, delayOf(h), size, onTopEdge ? 1 : 0);
  }

  return {
    additiveData,
    additiveCount,
    ornamentData,
    ornamentCount: totalOrnaments,
    totalCount: additiveCount + totalOrnaments,
  };
}

// --- Pure 3D Matrix & Projection Math (zero dependencies, unit-tested) ---

export function buildPerspective(
  out: Float32Array,
  fovRad: number,
  aspect: number,
  near: number,
  far: number
): Float32Array {
  const f = 1 / Math.tan(fovRad / 2);
  out.fill(0);
  out[0] = f / Math.max(aspect, 0.01);
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function buildLookAt(
  out: Float32Array,
  eye: readonly [number, number, number],
  target: readonly [number, number, number],
  up: readonly [number, number, number]
): Float32Array {
  let zx = eye[0] - target[0];
  let zy = eye[1] - target[1];
  let zz = eye[2] - target[2];
  let zLen = Math.hypot(zx, zy, zz) || 1;
  zx /= zLen;
  zy /= zLen;
  zz /= zLen;

  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  let xLen = Math.hypot(xx, xy, xz) || 1;
  xx /= xLen;
  xy /= xLen;
  xz /= xLen;

  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;

  out[0] = xx;
  out[1] = yx;
  out[2] = zx;
  out[3] = 0;
  out[4] = xy;
  out[5] = yy;
  out[6] = zy;
  out[7] = 0;
  out[8] = xz;
  out[9] = yz;
  out[10] = zz;
  out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

export function mulMat4(out: Float32Array, a: Float32Array, b: Float32Array): Float32Array {
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      out[col * 4 + row] =
        a[0 * 4 + row] * b[col * 4 + 0] +
        a[1 * 4 + row] * b[col * 4 + 1] +
        a[2 * 4 + row] * b[col * 4 + 2] +
        a[3 * 4 + row] * b[col * 4 + 3];
    }
  }
  return out;
}

export function projectPointToUv(
  viewProj: Float32Array,
  pt: readonly [number, number, number]
): [number, number] {
  const x = pt[0];
  const y = pt[1];
  const z = pt[2];
  const w = viewProj[3] * x + viewProj[7] * y + viewProj[11] * z + viewProj[15];
  if (w <= 0.001) return [0.5, 0.5];
  const cx = (viewProj[0] * x + viewProj[4] * y + viewProj[8] * z + viewProj[12]) / w;
  const cy = (viewProj[1] * x + viewProj[5] * y + viewProj[9] * z + viewProj[13]) / w;
  return [cx * 0.5 + 0.5, cy * 0.5 + 0.5];
}
