import { SCULPTURE_KIND, SCULPTURE_METRICS } from './lightSculptureData';

const GLSL_CONSTANTS = /* glsl */ `
const int FOLIAGE = ${SCULPTURE_KIND.FOLIAGE};
const int GARLAND = ${SCULPTURE_KIND.GARLAND};
const int GLINT = ${SCULPTURE_KIND.GLINT};
const int STAR = ${SCULPTURE_KIND.STAR};
const int GROUND = ${SCULPTURE_KIND.GROUND};
const int SNOW = ${SCULPTURE_KIND.SNOW};
const int FLARE = ${SCULPTURE_KIND.FLARE};
const int SPARK = ${SCULPTURE_KIND.SPARK};
const int DUST = ${SCULPTURE_KIND.DUST};
const int TRUNK = ${SCULPTURE_KIND.TRUNK};
const int PEARL = ${SCULPTURE_KIND.PEARL};
const int ORNAMENT = ${SCULPTURE_KIND.ORNAMENT};

const float BASE = ${SCULPTURE_METRICS.BASE_Y.toFixed(3)};
const float HEIGHT = ${SCULPTURE_METRICS.HEIGHT.toFixed(3)};
const float RADIUS = ${SCULPTURE_METRICS.RADIUS.toFixed(3)};
const float TIERS = ${SCULPTURE_METRICS.TIERS.toFixed(1)};
const float FLOOR = ${SCULPTURE_METRICS.FLOOR_Y.toFixed(3)};
const vec3 TREE_TOP = vec3(${SCULPTURE_METRICS.TREE_TOP.map((n) => n.toFixed(3)).join(', ')});
const vec3 CAKE_L = vec3(${SCULPTURE_METRICS.CAKE_FLAME_LEFT.map((n) => n.toFixed(3)).join(', ')});
const vec3 CAKE_R = vec3(${SCULPTURE_METRICS.CAKE_FLAME_RIGHT.map((n) => n.toFixed(3)).join(', ')});
const float SPIKES = 5.8;
const float PI = 3.14159265;
const float TAU = 6.28318531;
`;

const GLSL_PALETTE = /* glsl */ `
uniform vec3 uPalette[17];
#define GOLD uPalette[0]
#define CHAMPAGNE uPalette[1]
#define IVORY uPalette[2]
#define PLATINUM uPalette[3]
#define SAPPHIRE uPalette[4]
#define AURORA uPalette[5]
#define ROSE uPalette[6]
#define BLUSH uPalette[7]
#define NEBULA uPalette[8]
#define BAUBLE uPalette[9]
#define BAUBLE_SOFT uPalette[10]
#define BULB_A uPalette[11]
#define BULB_B uPalette[12]
#define NIGHT_LOW uPalette[13]
#define NIGHT_HIGH uPalette[14]
#define GRADE_LOW uPalette[15]
#define GRADE_HIGH uPalette[16]
`;

const GLSL_SPIN = /* glsl */ `
vec3 spinY(vec3 p, float a) {
  float c = cos(a);
  float s = sin(a);
  return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
}
`;

export const FULLSCREEN_VERT = /* glsl */ `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}
`;

/**
 * Cinema-grade midnight aurora sky backdrop:
 * Flowing blue/pink aurora curtains, diagonal Milky Way, 3-layer parallax starfield,
 * shooting stars, counter-rotating Tyndall crown rays, obsidian floor champagne pool,
 * interactive pointer halo, and celebratory expanding burst ring.
 */
export const SKY_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform float uAspect;
uniform float uTime;
uniform float uYaw;
uniform float uMorph;
uniform float uBurst;
uniform vec2 uBase;
uniform vec2 uCrownL;
uniform vec2 uCrownR;
uniform vec4 uPointer;
out vec4 outColor;
${GLSL_PALETTE}

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float bloom(vec2 p, vec2 at, vec2 size) {
  vec2 q = (p - at) / max(size, vec2(1e-4));
  return exp(-dot(q, q));
}

void main() {
  vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y);
  vec3 c = mix(NIGHT_LOW, NIGHT_HIGH, smoothstep(0.0, 0.9, vUv.y));

  // Soft undulating blue & rose aurora ribbons
  vec2 q = vec2(p.x * 0.82 + uYaw * 0.07, vUv.y * 1.05);
  q += 0.28 * vec2(sin(q.y * 2.1 + uTime * 0.055 + 0.5), cos(q.x * 1.75 - uTime * 0.045));
  q += 0.14 * vec2(cos(q.y * 3.3 - uTime * 0.07), sin(q.x * 2.7 + uTime * 0.05));
  float skyMask = smoothstep(0.06, 0.48, vUv.y) * smoothstep(1.12, 0.58, vUv.y);
  float fold = 0.72 + 0.28 * sin(q.x * 3.1 + q.y * 1.8 - uTime * 0.09);
  float blueArc = exp(-pow((q.y - 0.64 - 0.16 * sin(q.x * 1.4 + 0.4)) / 0.34, 2.0)) *
    smoothstep(-1.05, 0.55, -p.x * 0.52 + 0.32);
  float pinkArc = exp(-pow((q.y - 0.50 + 0.19 * sin(q.x * 1.35 - 0.7)) / 0.32, 2.0)) *
    smoothstep(-0.95, 0.65, p.x * 0.52 + 0.28);
  float ribbon = pow(max(0.5 + 0.5 * sin(q.x * 3.6 - q.y * 1.4 - uTime * 0.11), 0.0), 2.4);
  float morphWave = sin(uMorph * 3.14159265);
  float auroraBoost = 1.0 + 0.55 * morphWave;

  c += mix(SAPPHIRE, AURORA, 0.5 + 0.5 * sin(q.x * 1.6)) * (0.010 * blueArc * blueArc * fold) * skyMask * auroraBoost;
  c += mix(NEBULA, ROSE, 0.58 + 0.32 * cos(q.y * 2.0 - uTime * 0.04)) * (0.012 * pinkArc * pinkArc * fold) * skyMask * auroraBoost;
  c += mix(AURORA, ROSE, 0.5 + 0.5 * sin(q.x * 1.3 + uTime * 0.06)) * (0.0045 * ribbon) * skyMask * auroraBoost;

  // Delicate diagonal Milky Way band
  float band = exp(-pow((p.y - 0.8 - 0.2 * p.x + 0.035 * sin(p.x * 5.0 + 1.0)) / 0.12, 2.0));
  float grain = 0.6 + 0.4 * sin(p.x * 23.0 + p.y * 31.0) * sin(p.x * 13.0 - p.y * 17.0);
  c += mix(PLATINUM, mix(NEBULA, ROSE, 0.4), 0.55) * 0.006 * band * grain;

  // 3-layer parallax starfield with cross glints on brightest stars
  float high = smoothstep(0.12, 0.8, vUv.y);
  for (int layer = 0; layer < 3; layer++) {
    float fl = float(layer);
    float scale = layer == 0 ? 36.0 : layer == 1 ? 68.0 : 118.0;
    vec2 grid = (p + vec2(uYaw * (0.02 + fl * 0.018) + fl * 11.7, fl * 5.3)) * scale;
    vec2 cell = floor(grid);
    float h = hash(cell + fl * 37.0);
    float density = mix(0.003, 0.03, high) + 0.05 * band;
    if (h > 1.0 - density) {
      vec2 at = cell + 0.5 + (vec2(hash(cell + 3.1), hash(cell + 7.7)) - 0.5) * 0.5;
      vec2 d = grid - at;
      float magnitude = 0.2 + 0.8 * pow(hash(cell + 5.5), 4.0);
      float twinkle = 0.55 + 0.45 * sin(uTime * (0.5 + h * 1.4) + h * 60.0);
      float tintPick = hash(cell + 1.3);
      vec3 starHue = tintPick > 0.8 ? BLUSH : tintPick > 0.45 ? PLATINUM : IVORY;
      float light = exp(-dot(d, d) * 70.0);
      if (layer == 0 && magnitude > 0.6) {
        vec2 a = abs(d);
        light += 0.55 * (exp(-a.x * 30.0 - a.y * 4.5) + exp(-a.y * 30.0 - a.x * 4.5));
      }
      c += starHue * light * magnitude * (0.42 - fl * 0.1) * twinkle;
    }
  }

  // Three staggered diagonal shooting stars
  for (int slot = 0; slot < 3; slot++) {
    float fs = float(slot);
    float period = 5.3 + fs * 2.3;
    float phaseTime = uTime + fs * 3.9;
    float id = floor(phaseTime / period);
    float local = fract(phaseTime / period);
    if (local < 0.2) {
      float t = local / 0.2;
      float r0 = hash(vec2(id, fs + 1.7));
      float r1 = hash(vec2(id + 9.3, fs + 4.1));
      vec2 start = vec2((r0 - 0.5) * uAspect * 0.9, 0.8 + r1 * 0.2);
      vec2 dir = normalize(vec2(r0 > 0.5 ? -0.82 : 0.82, -0.36 - 0.2 * r1));
      vec2 head = start + dir * (t * 0.85);
      vec2 rel = p - head;
      float along = dot(rel, -dir);
      float perp = abs(dot(rel, vec2(-dir.y, dir.x)));
      float tail = step(0.0, along) * exp(-along * 9.0);
      float core = (exp(-perp * 520.0) + 0.06 * exp(-perp * 90.0)) * tail + 0.9 * exp(-dot(rel, rel) * 22000.0);
      c += mix(IVORY, mix(AURORA, BLUSH, r1), 0.35) * core * sin(t * 3.14159265) * 1.1;
    }
  }

  // Volumetric aura, Tyndall light beams & warm champagne obsidian stage footlight
  vec2 base = vec2((uBase.x - 0.5) * uAspect, uBase.y);
  vec2 crownMid = (uCrownL + uCrownR) * 0.5;
  vec2 star = vec2((crownMid.x - 0.5) * uAspect, crownMid.y);
  float span = max(star.y - base.y, 0.22);
  float solidMask = 1.0 - 0.55 * morphWave;

  c += mix(ROSE, NEBULA, 0.45) * 0.006 * bloom(p, mix(base, star, 0.45), vec2(0.55, 0.66) * span) * solidMask;
  c += mix(CHAMPAGNE, BLUSH, 0.42) * 0.011 * bloom(p, mix(base, star, 0.42), vec2(0.30, 0.48) * span) * solidMask;

  float rayAngle = atan(p.y - star.y, p.x - star.x + 1e-5);
  float rayWave = (0.6 + 0.4 * sin(rayAngle * 7.0 + uTime * 0.22)) * (0.6 + 0.4 * sin(rayAngle * 11.0 - uTime * 0.31));
  c += mix(CHAMPAGNE, mix(BLUSH, IVORY, 0.5), 0.5) * 0.025 * rayWave * bloom(p, mix(base, star, 0.58), vec2(0.24, 0.62) * span) * solidMask;

  c += mix(CHAMPAGNE, BLUSH, 0.3) * 0.072 * bloom(p, base, vec2(0.75, 0.078) * span) * solidMask;
  c += mix(GOLD, BLUSH, 0.45) * 0.013 * bloom(p, base + vec2(0.0, 0.1 * span), vec2(0.45, 0.22) * span) * solidMask;
  c += mix(AURORA, ROSE, 0.5 + 0.4 * sin(p.x * 1.5)) * 0.013 * bloom(p, base, vec2(1.25, 0.16) * span);

  if (uPointer.z > 0.01) {
    vec2 cp = vec2(uPointer.x * 0.5 * uAspect, uPointer.y * 0.5 + 0.5);
    c += mix(AURORA, ROSE, 0.55) * exp(-dot(p - cp, p - cp) / 0.09) * 0.032 * uPointer.z;
  }

  if (uBurst < 2.4) {
    float ringR = uBurst * 0.54;
    float ring = exp(-pow((length(p - star) - ringR) / 0.075, 2.0)) * exp(-uBurst * 1.65);
    c += mix(CHAMPAGNE, mix(AURORA, ROSE, 0.45), 0.4) * ring * 0.08;
  }

  outColor = vec4(max(c, 0.0), 1.0);
}
`;

/**
 * Paired Tree <-> 10th Anniversary Cake WebGL2 Particle Vertex Shader:
 * - Smooth staggered ballistic morph with mid-transition firework-stardust bloom
 * - Real optical Depth-of-Field (Circle of Confusion), front/back 3D volume shading
 * - Dark mirror floor reflection pass (uReflect > 0.5)
 * - Interactive pointer/hand stardust swirl wake (uPointer)
 */
export const PARTICLE_VERT = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec3 aTree;
layout(location = 1) in vec3 aCake;
layout(location = 2) in vec3 aBurst;
layout(location = 3) in vec4 aData;
layout(location = 4) in float aCakeMeta;

uniform mat4 uView;
uniform mat4 uProj;
uniform float uTime;
uniform float uMorph;
uniform float uYaw;
uniform float uCakeYaw;
uniform float uPixelScale;
uniform float uFocus;
uniform float uAperture;
uniform float uMaxBlur;
uniform float uMaxPoint;
uniform float uBurstAge;
uniform vec4 uPointer;
uniform float uReflect;

out vec3 vColor;
out float vSharp;
out float vScale;
flat out int vKind;
flat out int vVariant;

${GLSL_CONSTANTS}
${GLSL_PALETTE}
${GLSL_SPIN}

float hash(float n) {
  return fract(sin(n * 91.3458) * 47453.5453);
}

float flash(float phase, float power) {
  return pow(0.5 + 0.5 * sin(phase), power);
}

float heightOf(vec3 p) {
  return clamp((p.y - BASE) / HEIGHT, 0.0, 1.0);
}

vec3 tintColor(int kind, float phase, float seed, float morphP, vec3 curTree, vec3 curCake) {
  int variant = int(phase);
  float h = mix(heightOf(curTree), clamp((curCake.y + 4.6) / 7.5, 0.0, 1.0), morphP);

  if (kind == FOLIAGE) {
    // Christmas Tree foliage shading: deep champagne-gold inner glow, 6-tier skirt shadows, ivory rim pearls & breathing rose/aurora lights
    float innerT = 1.0 - clamp(length(curTree.xz) / max(RADIUS * (1.0 - heightOf(curTree)), 0.15), 0.0, 1.0);
    vec3 treeC = mix(mix(GOLD, ROSE, 0.42), CHAMPAGNE, pow(1.0 - innerT, 1.3)) *
      (0.45 + 0.55 * seed) * (1.0 - 0.52 * innerT) * 0.92;
    treeC *= 1.0 - 0.5 * smoothstep(0.5, 1.0, fract(heightOf(curTree) * TIERS)) * (1.0 - heightOf(curTree));
    treeC = treeC * 1.55 + mix(GOLD, BLUSH, 0.4) * 0.28 * (1.0 - smoothstep(0.0, 0.3, heightOf(curTree))) * (0.4 + 0.6 * seed);
    if (variant == 1) treeC = IVORY * (0.62 + 0.48 * seed);
    else if (variant == 3) treeC = mix(BULB_A, BULB_B, 0.3 * seed) * (0.76 + 0.52 * flash(uTime * 0.5 + phase * TAU, 3.0));
    else if (variant == 2) treeC = mix(PLATINUM, mix(AURORA, ROSE, seed), 0.65) * (0.54 + 0.56 * flash(uTime * 0.75 + phase * TAU, 6.0));

    // Matching-style 10th Anniversary Cake shading: warm champagne-gold lower tier, rose-blush middle tier, ivory-platinum top tier
    float cy = curCake.y;
    vec3 tierHue = cy < -2.25
      ? mix(GOLD, CHAMPAGNE, 0.45 + 0.4 * seed)
      : cy < -0.18
      ? mix(ROSE, BLUSH, 0.48 + 0.42 * seed)
      : mix(CHAMPAGNE, mix(PLATINUM, IVORY, 0.65), 0.5 + 0.4 * seed);
    // Subtle sculptural vertical shading inside each tier so the 3 tiers separate cleanly with zero flat rectangles!
    float tierShade = 0.72 + 0.38 * smoothstep(0.0, 0.85, aCakeMeta);
    vec3 cakeC = tierHue * (0.52 + 0.52 * seed) * tierShade * 1.18;
    if (aCakeMeta > 0.9) {
      // Crisp luminous ivory-champagne pearl frosting along every tier lip
      cakeC = mix(IVORY, CHAMPAGNE, 0.32) * (0.78 + 0.42 * seed);
    } else if (variant == 3) {
      cakeC = mix(BULB_A, CHAMPAGNE, 0.35) * (0.78 + 0.48 * flash(uTime * 0.55 + phase * TAU, 3.0));
    } else if (variant == 2) {
      cakeC = mix(PLATINUM, mix(AURORA, BLUSH, seed), 0.6) * (0.58 + 0.52 * flash(uTime * 0.75 + phase * TAU, 6.0));
    }

    vec3 c = mix(treeC, cakeC, morphP);
    float wave = 0.82 + 0.30 * sin(h * 14.0 - uTime * 1.4 + atan(curTree.z, curTree.x + 1e-5) * 2.0 + phase * TAU);
    return c * wave;
  }

  if (kind == GARLAND) {
    float s = fract(phase);
    float apexCalm = 1.0 - 0.30 * h * h;
    if (variant == 0) {
      float chase = flash(s * TAU * 4.0 - uTime * 0.95, 11.0);
      return (CHAMPAGNE * 0.62 + IVORY * 1.28 * chase) * apexCalm;
    }
    float chase = flash(s * TAU * 3.0 + uTime * 0.85, 11.0);
    vec3 ribbonHue = mix(AURORA, ROSE, 0.5 + 0.5 * sin(s * TAU * 2.0 - uTime * 0.4));
    return (ribbonHue * 0.68 + IVORY * 1.12 * chase) * apexCalm;
  }

  if (kind == PEARL) {
    return IVORY * (0.36 + 0.88 * flash(uTime * (0.25 + seed * 0.4) + phase * TAU, 24.0)) * (1.0 - 0.22 * h * h);
  }

  if (kind == ORNAMENT) {
    return IVORY * 0.92;
  }

  if (kind == GLINT) {
    float twinkle = flash(uTime * (0.38 + seed * 0.65) + uYaw * 4.5 + phase * TAU, 12.0);
    return mix(IVORY, mix(PLATINUM, ROSE, seed * 0.35), 0.42) * (0.18 + 2.15 * twinkle);
  }

  if (kind == STAR) {
    // Tree star crown <-> Glowing molten-champagne "10" birthday candles & warm dancing flames
    float flicker = flash(uTime * (0.6 + seed * 1.1) + phase * TAU, 4.5);
    vec3 treeStar = mix(CHAMPAGNE, IVORY, seed) * (0.48 + 0.92 * flicker);
    vec3 candleBody = mix(GOLD, IVORY, 0.42 + 0.5 * seed) * (0.76 + 0.68 * flicker);
    vec3 candleFlame = mix(GOLD, IVORY, 0.62 + 0.38 * seed) * (1.05 + 0.85 * flash(uTime * 6.5 + seed * 19.0, 2.0));
    vec3 cakeCrown = aCakeMeta > 0.75 ? candleFlame : candleBody;
    return mix(treeStar, cakeCrown, morphP);
  }

  if (kind == TRUNK) {
    return mix(GOLD * 0.55, CHAMPAGNE, seed * seed) * mix(0.75, 0.92, morphP);
  }

  if (kind == GROUND) {
    float r = length(curTree.xz);
    float glint = flash(uTime * (0.35 + seed * 0.65) + phase * 40.0, 22.0);
    float wave = 0.5 + 0.5 * sin(r * 2.4 - uTime * 1.2);
    float surge = exp(-pow(r - uBurstAge * 3.2, 2.0) * 0.8) * exp(-uBurstAge * 0.9);
    if (variant == 1) {
      float sweep = flash(atan(curTree.z, curTree.x + 1e-5) - uTime * 0.28, 4.0);
      return CHAMPAGNE * (0.36 + 0.86 * sweep + 0.52 * glint + 0.72 * surge);
    }
    if (variant >= 2) {
      float ang = atan(curTree.z, curTree.x + 1e-5);
      float sweep = flash(-ang - uTime * 0.2, 4.0);
      return mix(AURORA, ROSE, 0.5 + 0.5 * sin(ang * 2.0 + uTime * 0.3)) * (0.30 + 0.76 * sweep + 0.48 * glint + 0.6 * surge);
    }
    return mix(CHAMPAGNE, mix(AURORA, ROSE, 0.45), smoothstep(1.4, 5.8, r)) *
      ((0.5 + 0.25 * wave) * exp(-r * 0.4) + 0.1 * exp(-r * 0.15) + 1.0 * glint + 0.78 * surge);
  }

  if (kind == SNOW) {
    return vec3(0.92, 0.95, 1.0) * (0.5 + 0.4 * seed);
  }

  // FLARE: warm ivory-champagne 8-point starburst (unified star on Tree, twin candle flames on Cake!)
  float flareBoost = mix(0.88, 1.15, morphP);
  return mix(CHAMPAGNE, IVORY, 0.62) * 1.38 * flareBoost;
}

vec3 computeSpark(float seed, out vec3 position) {
  float t = uBurstAge;
  float life = aCake.y;
  if (t > life || t < 0.0) {
    position = TREE_TOP;
    return vec3(0.0);
  }
  float curl = t * (0.8 + seed * 1.2);
  vec3 vel = spinY(aTree, curl);
  vec3 originCake = aCake.x < 0.5 ? spinY(CAKE_L, uCakeYaw) : spinY(CAKE_R, uCakeYaw);
  vec3 origin = mix(TREE_TOP, originCake, uMorph);
  position = origin + vel * (1.0 - exp(-2.0 * t)) / 2.0 - vec3(0.0, 0.24 * t * t, 0.0);
  float fade = exp(-0.68 * t) * (1.0 - smoothstep(life * 0.5, life, t));
  float flicker = t > life * 0.35 ? 0.35 + 0.65 * step(0.28, hash(seed * 7.0 + floor(t * 14.0))) : 1.0;
  vec3 tintSpark = seed > 0.78 ? mix(AURORA, ROSE, fract(seed * 7.3)) : mix(GOLD, IVORY, aCake.z);
  return tintSpark * 2.4 * fade * flicker + IVORY * 1.4 * exp(-8.5 * t);
}

vec3 computeDust(float phase, float seed, out vec3 position) {
  float h = fract(phase + uTime * aTree.y);
  float angle = aTree.x + h * TAU * 1.6;
  float treeR = RADIUS * (1.0 - h) * 1.08 + aTree.z;
  float cakeR = mix(3.75, 1.85, h) + aTree.z * 0.85;
  float radius = mix(treeR, cakeR, uMorph);
  float y = BASE + h * HEIGHT;
  position = spinY(vec3(cos(angle) * radius, y, sin(angle) * radius), mix(uYaw, uCakeYaw, uMorph * 0.5));
  float shimmer = 0.65 + 0.35 * sin(uTime * (0.7 + seed * 1.4) + phase * TAU);
  vec3 hue = int(phase) >= 1 ? mix(AURORA, ROSE, seed) : mix(CHAMPAGNE, IVORY, seed);
  return hue * 1.12 * sin(h * PI) * shimmer;
}

void main() {
  int kind = int(aData.w + 0.5);
  float phase = aData.x;
  float seed = hash(fract(phase) * 13.7 + aData.z * 101.0 + aTree.x);
  vec3 position;
  vec3 color;
  float burstArc = 0.0;
  vVariant = int(phase);

  if (kind == SPARK) {
    color = computeSpark(seed, position);
  } else if (kind == DUST) {
    color = computeDust(phase, seed, position);
  } else if (kind == SNOW) {
    float dir = mix(1.0, -0.45, uMorph); // gentle falling snow on tree, softly rising stardust on cake!
    float y = mod(aTree.y - uTime * (0.45 + seed * 0.52) * dir + 10.0, 20.0) - 10.0;
    position = vec3(
      aTree.x + sin(uTime * 0.5 + phase * TAU) * 0.5 + sin(uTime * 0.17 + seed * 9.0) * 0.4,
      y,
      aTree.z + cos(uTime * 0.14 + phase * TAU) * 0.5
    );
    color = tintColor(kind, phase, seed, uMorph, aTree, aCake) * smoothstep(10.0, 6.8, abs(position.y));
  } else {
    // Staggered per-particle morph curve between Christmas Tree (uMorph=0) and 10th Anniversary Cake (uMorph=1)
    float q = clamp((uMorph - aData.y * 0.24) / 0.76, 0.0, 1.0);
    float smoothP = q * q * (3.0 - 2.0 * q);
    burstArc = sin(smoothP * PI);

    vec3 treePos = spinY(aTree, uYaw);
    // Gentle proud showcase sway on Cake so "10" candles remain gloriously legible from the front!
    vec3 cakeLocal = aCake;
    if (kind == STAR && aCakeMeta > 0.75) {
      cakeLocal.x += sin(uTime * 11.0 + phase * TAU) * 0.055 * smoothP;
    }
    vec3 cakePos = kind == GROUND ? spinY(cakeLocal, uYaw) : spinY(cakeLocal, uCakeYaw);
    vec3 burstPos = spinY(aBurst, uYaw * 0.75 + burstArc * 0.8);

    // Ballistic morph: particles swirl slightly outward into a glowing stardust cloud mid-flight, then lock cleanly!
    vec3 linearPos = mix(treePos, cakePos, smoothP);
    float arcWeight = (kind == GROUND || kind == FLARE) ? 0.0 : 0.36 * burstArc;
    position = mix(linearPos, burstPos, arcWeight);

    color = tintColor(kind, phase, seed, smoothP, aTree, aCake);

    // 3D front-vs-back volume shading so both Tree and Cake read as luminous 3D sculptures!
    if (kind == FOLIAGE || kind == GARLAND || kind == PEARL || kind == GLINT) {
      float facing = position.z / max(length(position.xz), 0.22);
      color *= mix(mix(0.36, 1.14, smoothstep(-0.9, 0.75, facing)), 1.0, burstArc);
    }

    // Mid-morph champagne-aurora firework shimmer
    if (kind != ORNAMENT && kind != GROUND && burstArc > 0.02) {
      vec3 midHue = mix(CHAMPAGNE, mix(BLUSH, AURORA, seed), 0.45);
      color = mix(color, midHue * 1.35, 0.38 * burstArc);
    }
  }

  // Size normalization so larger beads stay rich & velvety instead of blowing out to flat white
  if (kind == FOLIAGE || kind == TRUNK || kind == GROUND) {
    color *= min(1.0, 0.074 / max(aData.z, 0.03));
  }
  if (kind == DUST || kind == STAR) {
    color *= min(1.0, sqrt(0.098 / max(aData.z, 0.04)));
  }

  // Obsidian Mirror Floor Reflection Pass
  if (uReflect > 0.5) {
    float height = position.y - FLOOR;
    bool mirrored = kind == FOLIAGE || kind == GARLAND || kind == PEARL || kind == GLINT || kind == TRUNK || kind == DUST;
    color *= (mirrored && height >= 0.0 && height < 5.4)
      ? 0.32 * exp(-height * 0.46) * (1.0 - 0.6 * burstArc)
      : 0.0;
    position.y = FLOOR - height;
  }

  vKind = kind;
  vScale = 1.0;

  if (dot(color, color) < 1e-6) {
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    vColor = vec3(0.0);
    vSharp = 1.0;
    return;
  }

  vec4 view = uView * vec4(position, 1.0);
  vec4 clip = uProj * view;
  float depth = max(-view.z, 0.05);
  float swell = 1.0;

  // Interactive pointer / camera hand stardust swirl wake
  if (kind != ORNAMENT && kind != FLARE && uPointer.z > 0.01 && clip.w > 0.1) {
    vec2 ndc = clip.xy / clip.w;
    float aspect = uProj[1][1] / max(uProj[0][0], 1e-4);
    vec2 dp = (ndc - uPointer.xy) * vec2(aspect, 1.0);
    float wake = exp(-dot(dp, dp) / 0.055) * uPointer.z;
    if (wake > 0.002) {
      vec2 swirlDir = normalize(vec2(-dp.y, dp.x) + dp * 0.35 + 1e-5);
      view.xy += swirlDir * wake * (0.12 + 0.24 * uPointer.w) * clamp(depth * 0.08, 0.25, 1.5);
      clip = uProj * view;
      color *= 1.0 + wake * (0.35 + 0.55 * uPointer.w);
      color += mix(CHAMPAGNE, mix(AURORA, ROSE, 0.5), 0.55) * wake * 0.12 * (0.4 + uPointer.w);
      swell = 1.0 + wake * (0.28 + 0.25 * uPointer.w);
    }
  }

  gl_Position = clip;
  float px = aData.z * swell * (1.0 + 0.18 * burstArc) * uPixelScale / depth;

  if (kind == ORNAMENT) {
    gl_PointSize = min(px, uMaxPoint);
    vSharp = 1.0;
    vColor = color;
    return;
  }

  if (kind == FLARE) {
    // Slightly tighter flare size for twin cake candle flames so both shine crisply without merging
    float flareScale = mix(1.0, 0.72, uMorph);
    gl_PointSize = min(px * flareScale, uMaxPoint);
    vSharp = 1.0;
    vColor = max(color, 0.0);
    return;
  }

  // Real optical Circle-of-Confusion bokeh DoF
  float sharp = max(px, 1.0);
  float blur = min(uAperture * uPixelScale * abs(1.0 / uFocus - 1.0 / depth), uMaxBlur);
  float size = sqrt(sharp * sharp + blur * blur);
  float coverage = min(px, 1.0);
  vSharp = sharp / size;
  vColor = max(color, 0.0) * coverage * coverage * vSharp * vSharp;

  float sprite = (kind == GLINT && vSharp > 0.5) ? min(size * SPIKES, uMaxPoint) : size;
  vScale = sprite / size;
  gl_PointSize = sprite;
}
`;

/**
 * Luxury Fragment Shader:
 * - Crisp optical bokeh spots
 * - Slender 8-ray diamond crown starburst (FLARE)
 * - Soft velvet snow (SNOW)
 * - Ray-traced 3D metallic gold spheres, luminous pearls, rose glass orbs & blush hearts with gold caps (ORNAMENT)
 * - Delicate 8-spike diamond glints (GLINT)
 */
export const PARTICLE_FRAG = /* glsl */ `#version 300 es
precision highp float;
precision highp int;

in vec3 vColor;
in float vSharp;
in float vScale;
flat in int vKind;
flat in int vVariant;

out vec4 outColor;

${GLSL_CONSTANTS}
${GLSL_PALETTE}

float spot(float d2) {
  float core = 1.0 - smoothstep(0.17, 0.30, d2);
  float halo = pow(max(1.0 - d2, 0.0), 3.0);
  float sharpGlow = 0.95 * core + 0.05 * halo;
  float softMist = pow(max(1.0 - d2, 0.0), 3.0) * 0.48;
  return mix(softMist, sharpGlow, smoothstep(0.25, 0.85, vSharp));
}

float ray(vec2 c, float angle, float reach) {
  vec2 dir = vec2(cos(angle), sin(angle));
  float t = max(1.0 - abs(dot(c, dir)) / reach, 0.0);
  float across = abs(dot(c, vec2(-dir.y, dir.x))) / (0.2 + 0.8 * t);
  return t * t * t * (exp(-across * 160.0) + 0.14 * exp(-across * 28.0));
}

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(c, c);

  if (vKind == FLARE) {
    float r = sqrt(d2);
    float light = 1.45 * exp(-r * 68.0) + 0.32 * exp(-r * 15.0) + 0.065 * exp(-r * 3.8);
    light += 1.05 * ray(c, 0.5 * PI, 1.0) + 0.86 * ray(c, 0.0, 0.76);
    light += 0.48 * (ray(c, 0.25 * PI, 0.4) + ray(c, 0.75 * PI, 0.4));
    outColor = vec4(vColor * light, 1.0);
    return;
  }

  if (vKind == SNOW) {
    outColor = vec4(vColor * exp(-d2 * 4.5) * (1.0 - smoothstep(0.7, 1.0, d2)), 1.0);
    return;
  }

  if (vKind == ORNAMENT) {
    vec2 p = vec2(c.x, -c.y);
    vec2 b;
    float alpha;
    if (vVariant == 3) {
      vec2 q = vec2(p.x, p.y + 0.1) * 1.3;
      float a = dot(q, q) - 1.0;
      float f = a * a * a - q.x * q.x * q.y * q.y * q.y;
      if (f > 0.0) discard;
      b = q * 0.72;
      alpha = 1.0 - smoothstep(-0.06, 0.0, f);
    } else {
      b = (p - vec2(0.0, -0.08)) / 0.88;
      float cap = max(abs(p.x) - 0.12, abs(p.y - 0.84) - 0.08);
      if (dot(b, b) > 1.0 && cap > 0.0) discard;
      if (dot(b, b) > 0.92 && cap < 0.0) {
        outColor = vec4(GOLD * vColor * (0.3 + 0.9 * (1.0 - abs(p.x) / 0.12)), 1.0);
        return;
      }
      alpha = 1.0 - smoothstep(0.88, 1.0, dot(b, b));
    }

    float r2 = min(dot(b, b), 1.0);
    vec3 n = vec3(b, sqrt(1.0 - r2));
    float key = max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0);
    float fresnel = pow(max(1.0 - n.z, 0.0), 3.0);
    vec2 soft = (b - vec2(-0.34, 0.36)) * vec2(1.0, 0.7);
    vec2 point = b - vec2(-0.3, 0.42);
    vec2 bounce = b - vec2(0.4, -0.5);
    float sheen = exp(-dot(soft, soft) * 18.0);
    float spark = exp(-dot(point, point) * 500.0);
    float warm = exp(-dot(bounce, bounce) * 14.0);
    vec3 skyRim = mix(AURORA, ROSE, 0.38);

    vec3 color;
    if (vVariant == 0) {
      // Champagne gold metallic bauble
      color = GOLD * (0.12 + 0.30 * key + 1.4 * sheen + 1.1 * warm + 0.5 * fresnel) + skyRim * 0.28 * fresnel + IVORY * 2.2 * spark;
    } else if (vVariant == 1) {
      // Luminous ivory pearl
      color = IVORY * (0.16 + 0.55 * key + 0.45 * sheen + 1.1 * spark) + CHAMPAGNE * 0.3 * warm + mix(PLATINUM, skyRim, 0.4) * 0.28 * fresnel;
    } else if (vVariant == 2) {
      // Translucent rose-glass bauble
      color = BAUBLE * (0.18 + 0.42 * key + 0.5 * sheen) + BAUBLE_SOFT * (0.6 * fresnel + 0.7 * warm) + skyRim * 0.3 * fresnel + IVORY * (0.35 * sheen + 2.4 * spark);
    } else {
      // Blush pearlescent lacquer heart
      color = BAUBLE_SOFT * (0.24 + 0.6 * key + 0.7 * sheen + 0.5 * warm) + IVORY * (0.3 * fresnel + 2.0 * spark);
    }
    outColor = vec4(color * vColor, alpha);
    return;
  }

  if (vScale > 1.0) {
    vec2 a = abs(c);
    vec2 reach = pow(max(1.0 - a, 0.0), vec2(2.0));
    float spikes = exp(-a.x * 42.0) * reach.y + exp(-a.y * 42.0) * reach.x;
    vec2 diag = abs(vec2(c.x + c.y, c.x - c.y)) * 0.7071;
    vec2 dReach = pow(max(1.0 - diag * 1.4, 0.0), vec2(2.0));
    float crossDiag = exp(-diag.x * 46.0) * dReach.y + exp(-diag.y * 46.0) * dReach.x;
    float q2 = d2 * vScale * vScale;
    float body = q2 < 1.0 ? spot(q2) : 0.0;
    outColor = vec4(vColor * (body + (0.52 * spikes + 0.24 * crossDiag) * smoothstep(0.5, 0.88, vSharp)), 1.0);
    return;
  }

  if (d2 > 1.0) discard;
  outColor = vec4(vColor * spot(d2), 1.0);
}
`;

export const BLOOM_DOWN_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uHalf;
out vec4 outColor;
void main() {
  vec2 h = uHalf;
  vec3 c = texture(uSource, vUv).rgb * 4.0;
  c += texture(uSource, vUv + vec2(-h.x, -h.y)).rgb;
  c += texture(uSource, vUv + vec2(h.x, -h.y)).rgb;
  c += texture(uSource, vUv + vec2(-h.x, h.y)).rgb;
  c += texture(uSource, vUv + vec2(h.x, h.y)).rgb;
  outColor = vec4(c * 0.125, 1.0);
}
`;

export const BLOOM_UP_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uSource;
uniform vec2 uHalf;
out vec4 outColor;
void main() {
  vec2 h = uHalf;
  vec3 c = texture(uSource, vUv + vec2(-h.x * 2.0, 0.0)).rgb;
  c += texture(uSource, vUv + vec2(-h.x, h.y)).rgb * 2.0;
  c += texture(uSource, vUv + vec2(0.0, h.y * 2.0)).rgb;
  c += texture(uSource, vUv + vec2(h.x, h.y)).rgb * 2.0;
  c += texture(uSource, vUv + vec2(h.x * 2.0, 0.0)).rgb;
  c += texture(uSource, vUv + vec2(h.x, -h.y)).rgb * 2.0;
  c += texture(uSource, vUv + vec2(0.0, -h.y * 2.0)).rgb;
  c += texture(uSource, vUv + vec2(-h.x, -h.y)).rgb * 2.0;
  outColor = vec4(c / 12.0, 1.0);
}
`;

/**
 * Final HDR Filmic Composite:
 * Subtle chromatic bloom fringe, anamorphic horizontal lens flare on Tree apex star
 * or Twin Cake candle flames, shadow/highlight color grading, radial vignette,
 * contrast lift, smooth filmic shoulder compression, gamma & dithering.
 */
export const COMPOSITE_FRAG = /* glsl */ `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2 uResolution;
uniform float uBloomStrength;
uniform vec2 uCrownL;
uniform vec2 uCrownR;
uniform float uMorph;
uniform float uBurst;
out vec4 outColor;
${GLSL_PALETTE}

const float SHOULDER = 0.8;

vec3 crownFlare(vec2 uv, vec2 pos, float aspect, float weight) {
  vec2 s = (uv - pos) * vec2(aspect, 1.0);
  float flareCore = exp(-length(s) * 7.2) * 0.068;
  float anamorphic = exp(-abs(s.y) * 260.0) * exp(-abs(s.x) * 4.4) * 0.115;
  return (IVORY * flareCore + mix(CHAMPAGNE, PLATINUM, 0.35) * anamorphic) * weight;
}

void main() {
  vec2 d = vUv - 0.5;
  vec2 shift = d * dot(d, d) * 0.004;
  vec3 bloom = vec3(
    texture(uBloom, vUv + shift).r,
    texture(uBloom, vUv).g,
    texture(uBloom, vUv - shift).b
  );
  vec3 color = texture(uScene, vUv).rgb + bloom * uBloomStrength;

  float aspect = uResolution.x / max(uResolution.y, 1.0);
  float pulse = 1.0 + 0.45 * exp(-uBurst * 2.2);
  // 1 full flare on Tree (when uCrownL == uCrownR), splitting gracefully into 2 balanced flares on Cake!
  float eachWeight = mix(0.5, 0.62, uMorph);
  color += (crownFlare(vUv, uCrownL, aspect, eachWeight) + crownFlare(vUv, uCrownR, aspect, eachWeight)) * pulse;

  float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color *= mix(GRADE_LOW, GRADE_HIGH, smoothstep(0.01, 0.5, luma));

  float edge = length(d * vec2(aspect, 1.0)) / length(vec2(aspect, 1.0) * 0.5);
  color *= 1.0 - 0.72 * smoothstep(0.28, 1.0, edge);

  color = pow(max(color, 0.0), vec3(1.20)) * 1.18;
  float peak = max(color.r, max(color.g, color.b));
  if (peak > SHOULDER) {
    float compressed = SHOULDER + (1.0 - SHOULDER) * (1.0 - exp(-(peak - SHOULDER) / (1.0 - SHOULDER)));
    color *= compressed / peak;
    color = mix(color, vec3(compressed), smoothstep(1.8, 6.0, peak) * 0.28);
  }

  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  outColor = vec4(pow(max(color, 0.0), vec3(1.0 / 2.2)) + dither / 255.0, 1.0);
}
`;
