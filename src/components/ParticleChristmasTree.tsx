import { useEffect, useRef, useState } from 'react';
import {
  buildLookAt,
  buildPerspective,
  generateLightSculptureData,
  LUXURY_PALETTE_COLORS,
  mulMat4,
  PARTICLE_STRIDE,
  projectPointToUv,
  SCULPTURE_METRICS,
} from '../game/lightSculptureData';
import {
  BLOOM_DOWN_FRAG,
  BLOOM_UP_FRAG,
  COMPOSITE_FRAG,
  FULLSCREEN_VERT,
  PARTICLE_FRAG,
  PARTICLE_VERT,
  SKY_FRAG,
} from '../game/lightSculptureShaders';
import {
  createScreensaverWaveState,
  easeInOutCubic,
  stepScreensaverWaveWake,
  type ScreensaverShape,
} from '../game/treeParticles';
import { visionTracker } from '../vision/cameraTracker';

interface ParticleChristmasTreeProps {
  onWake: () => void;
}

const AUTO_HOLD_MS = 9200;
const MORPH_DURATION_SEC = 2.35;
const WAKE_GRACE_MS = 2200;

interface FramebufferTarget {
  fbo: WebGLFramebuffer;
  tex: WebGLTexture;
  depth?: WebGLRenderbuffer;
  w: number;
  h: number;
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to create WebGL2 shader');
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) || 'Unknown shader compile error';
    gl.deleteShader(shader);
    throw new Error(info);
  }
  return shader;
}

function createProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
  const prog = gl.createProgram();
  if (!prog) throw new Error('Failed to create WebGL2 program');
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const info = gl.getProgramInfoLog(prog) || 'Unknown program link error';
    gl.deleteProgram(prog);
    throw new Error(info);
  }
  return prog;
}

function createTarget(
  gl: WebGL2RenderingContext,
  w: number,
  h: number,
  useHalfFloat: boolean,
  withDepth: boolean
): FramebufferTarget {
  const tex = gl.createTexture()!;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    useHalfFloat ? gl.RGBA16F : gl.RGBA8,
    w,
    h,
    0,
    gl.RGBA,
    useHalfFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    null
  );

  const fbo = gl.createFramebuffer()!;
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

  let depth: WebGLRenderbuffer | undefined;
  if (withDepth) {
    depth = gl.createRenderbuffer()!;
    gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fbo, tex, depth, w, h };
}

function deleteTarget(gl: WebGL2RenderingContext, target: FramebufferTarget | null) {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.tex);
  if (target.depth) gl.deleteRenderbuffer(target.depth);
}

function bindParticleVao(gl: WebGL2RenderingContext, data: Float32Array): {
  vao: WebGLVertexArrayObject;
  vbo: WebGLBuffer;
} {
  const vao = gl.createVertexArray()!;
  const vbo = gl.createBuffer()!;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);

  const strideBytes = PARTICLE_STRIDE * 4;
  // location 0: aTree (vec3)
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, strideBytes, 0);
  // location 1: aCake (vec3)
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, strideBytes, 12);
  // location 2: aBurst (vec3)
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 3, gl.FLOAT, false, strideBytes, 24);
  // location 3: aData (vec4)
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, strideBytes, 36);
  // location 4: aCakeMeta (float)
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 1, gl.FLOAT, false, strideBytes, 52);

  gl.bindVertexArray(null);
  return { vao, vbo };
}

function spinPointY(pt: readonly [number, number, number], a: number): [number, number, number] {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [c * pt[0] + s * pt[2], pt[1], -s * pt[0] + c * pt[2]];
}

function detectSoftwareGl(gl: WebGL2RenderingContext): boolean {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const renderer = String(
    ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || ''
  );
  return /swiftshader|llvmpipe|software|mesa/i.test(renderer);
}

/**
 * Full-Screen Luxury WebGL2 Particle Light-Sculpture Screensaver:
 * Inspired by Octy-10/xmas — featuring HDR Dual-Kawase bloom, midnight blue/rose aurora sky,
 * real optical bokeh DoF, dark obsidian mirror floor reflections, ray-traced metallic/pearl/glass
 * 3D ornaments, and seamless ballistic morphing between a 6-tier Christmas Tree and a matching-style
 * 3-tier 10th Anniversary Cake crowned with sculptural glowing "10" candles and twin starburst flames.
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

  const attemptWake = () => {
    if (wokenRef.current) return;
    if (performance.now() - mountedAtRef.current < WAKE_GRACE_MS) return;
    wokenRef.current = true;
    onWakeRef.current();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: true,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const isSoftwareGl = detectSoftwareGl(gl);
    const hasFloatExt = Boolean(gl.getExtension('EXT_color_buffer_float'));

    // Verify RGBA16F framebuffer completeness (graceful RGBA8 fallback if needed)
    let useHalfFloat = hasFloatExt;
    if (useHalfFloat) {
      const probe = createTarget(gl, 4, 4, true, false);
      gl.bindFramebuffer(gl.FRAMEBUFFER, probe.fbo);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
        useHalfFloat = false;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      deleteTarget(gl, probe);
    }

    const mountedAt = performance.now();
    mountedAtRef.current = mountedAt;
    wokenRef.current = false;
    lastSwitchTsRef.current = mountedAt;
    const initialMorph = targetShapeRef.current === 'cake' ? 1 : 0;
    morphFromRef.current = initialMorph;
    morphValueRef.current = initialMorph;
    morphStartTsRef.current = mountedAt;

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

    // Interactive pointer stardust wake state (NDC [-1..1], intensity, speed)
    const pointer = { x: 0, y: 0, energy: 0, speed: 0, lastX: 0, lastY: 0, active: false };
    const handlePointerMove = (e: PointerEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = 1 - (e.clientY / Math.max(1, window.innerHeight)) * 2;
      const d = pointer.active ? Math.hypot(nx - pointer.lastX, ny - pointer.lastY) : 0;
      pointer.x = nx;
      pointer.y = ny;
      pointer.lastX = nx;
      pointer.lastY = ny;
      pointer.active = true;
      pointer.energy = 1;
      pointer.speed = Math.min(1, pointer.speed * 0.65 + d * 10);
    };
    window.addEventListener('pointermove', handlePointerMove, { passive: true });

    // Compile shader programs once
    const skyProg = createProgram(gl, FULLSCREEN_VERT, SKY_FRAG);
    const partProg = createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
    const downProg = createProgram(gl, FULLSCREEN_VERT, BLOOM_DOWN_FRAG);
    const upProg = createProgram(gl, FULLSCREEN_VERT, BLOOM_UP_FRAG);
    const compProg = createProgram(gl, FULLSCREEN_VERT, COMPOSITE_FRAG);

    const emptyVao = gl.createVertexArray()!;
    const paletteFlat = new Float32Array(LUXURY_PALETTE_COLORS.length * 3);
    LUXURY_PALETTE_COLORS.forEach((rgb, i) => {
      paletteFlat[i * 3] = rgb[0];
      paletteFlat[i * 3 + 1] = rgb[1];
      paletteFlat[i * 3 + 2] = rgb[2];
    });

    // Upload static palette once per program
    for (const prog of [skyProg, partProg, compProg]) {
      gl.useProgram(prog);
      const palLoc = gl.getUniformLocation(prog, 'uPalette[0]');
      if (palLoc) gl.uniform3fv(palLoc, paletteFlat);
    }

    // Build GPU particle buffers (full ~22k density on GPU, sleek ~13k density on software WebGL)
    const density = isSoftwareGl ? 0.58 : 1.0;
    const geometry = generateLightSculptureData(density, 1225);
    const additiveGpu = bindParticleVao(gl, geometry.additiveData);
    const ornamentGpu = bindParticleVao(gl, geometry.ornamentData);

    // Cache uniform locations
    const skyLoc = {
      uAspect: gl.getUniformLocation(skyProg, 'uAspect'),
      uTime: gl.getUniformLocation(skyProg, 'uTime'),
      uYaw: gl.getUniformLocation(skyProg, 'uYaw'),
      uMorph: gl.getUniformLocation(skyProg, 'uMorph'),
      uBurst: gl.getUniformLocation(skyProg, 'uBurst'),
      uBase: gl.getUniformLocation(skyProg, 'uBase'),
      uCrownL: gl.getUniformLocation(skyProg, 'uCrownL'),
      uCrownR: gl.getUniformLocation(skyProg, 'uCrownR'),
      uPointer: gl.getUniformLocation(skyProg, 'uPointer'),
    };
    const partLoc = {
      uView: gl.getUniformLocation(partProg, 'uView'),
      uProj: gl.getUniformLocation(partProg, 'uProj'),
      uTime: gl.getUniformLocation(partProg, 'uTime'),
      uMorph: gl.getUniformLocation(partProg, 'uMorph'),
      uYaw: gl.getUniformLocation(partProg, 'uYaw'),
      uCakeYaw: gl.getUniformLocation(partProg, 'uCakeYaw'),
      uPixelScale: gl.getUniformLocation(partProg, 'uPixelScale'),
      uFocus: gl.getUniformLocation(partProg, 'uFocus'),
      uAperture: gl.getUniformLocation(partProg, 'uAperture'),
      uMaxBlur: gl.getUniformLocation(partProg, 'uMaxBlur'),
      uMaxPoint: gl.getUniformLocation(partProg, 'uMaxPoint'),
      uBurstAge: gl.getUniformLocation(partProg, 'uBurstAge'),
      uPointer: gl.getUniformLocation(partProg, 'uPointer'),
      uReflect: gl.getUniformLocation(partProg, 'uReflect'),
    };
    const downLoc = {
      uSource: gl.getUniformLocation(downProg, 'uSource'),
      uHalf: gl.getUniformLocation(downProg, 'uHalf'),
    };
    const upLoc = {
      uSource: gl.getUniformLocation(upProg, 'uSource'),
      uHalf: gl.getUniformLocation(upProg, 'uHalf'),
    };
    const compLoc = {
      uScene: gl.getUniformLocation(compProg, 'uScene'),
      uBloom: gl.getUniformLocation(compProg, 'uBloom'),
      uResolution: gl.getUniformLocation(compProg, 'uResolution'),
      uBloomStrength: gl.getUniformLocation(compProg, 'uBloomStrength'),
      uCrownL: gl.getUniformLocation(compProg, 'uCrownL'),
      uCrownR: gl.getUniformLocation(compProg, 'uCrownR'),
      uMorph: gl.getUniformLocation(compProg, 'uMorph'),
      uBurst: gl.getUniformLocation(compProg, 'uBurst'),
    };

    // Framebuffers: HDR Scene + Dual-Kawase Bloom pyramid
    const bloomLevels = isSoftwareGl ? 3 : 4;
    let sceneTarget: FramebufferTarget | null = null;
    let bloomTargets: FramebufferTarget[] = [];
    let drawWidth = 1;
    let drawHeight = 1;
    let dpr = 1;

    const rebuildTargets = () => {
      dpr = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      const cssW = Math.max(1, window.innerWidth);
      const cssH = Math.max(1, window.innerHeight);
      drawWidth = Math.max(2, Math.round(cssW * dpr));
      drawHeight = Math.max(2, Math.round(cssH * dpr));
      canvas.width = drawWidth;
      canvas.height = drawHeight;
      canvas.style.width = `${cssW}px`;
      canvas.style.height = `${cssH}px`;

      deleteTarget(gl, sceneTarget);
      bloomTargets.forEach((t) => deleteTarget(gl, t));
      bloomTargets = [];

      sceneTarget = createTarget(gl, drawWidth, drawHeight, useHalfFloat, true);
      let bw = drawWidth;
      let bh = drawHeight;
      for (let i = 0; i < bloomLevels; i++) {
        bw = Math.max(2, bw >> 1);
        bh = Math.max(2, bh >> 1);
        bloomTargets.push(createTarget(gl, bw, bh, useHalfFloat, false));
      }
    };

    rebuildTargets();
    window.addEventListener('resize', rebuildTargets);

    // Pre-allocated scratch matrices (zero per-frame allocations)
    const projMat = new Float32Array(16);
    const viewMat = new Float32Array(16);
    const viewProjMat = new Float32Array(16);
    const fovRad = (38 * Math.PI) / 180;
    const eyePos: [number, number, number] = [0, 0.55, 24.4];
    const lookTarget: [number, number, number] = [0, 0.05, 0];
    const upVec: [number, number, number] = [0, 1, 0];
    buildLookAt(viewMat, eyePos, lookTarget, upVec);

    let waveState = createScreensaverWaveState();
    let burstStartSec = performance.now() / 1000 - 0.15;
    let lastMorphDone = true;
    let lastTs = performance.now();
    let rafId = 0;
    let paceTimerId = 0;
    let disposed = false;

    const renderFrame = (now: number) => {
      if (disposed || !sceneTarget) return;
      const dtSec = Math.min(0.12, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      const timeSec = (now - mountedAt) / 1000;

      // Low-sensitivity camera wave wake + hand stardust wake
      const snap = visionTracker.getSnapshot();
      const hasCameraHand = snap.mode === 'camera' && snap.cameraReady && snap.handDetected;
      if (hasCameraHand) {
        const hx = snap.cursorX * 2 - 1;
        const hy = 1 - snap.cursorY * 2;
        const hd = Math.hypot(hx - pointer.x, hy - pointer.y);
        pointer.x += (hx - pointer.x) * 0.25;
        pointer.y += (hy - pointer.y) * 0.25;
        pointer.energy = 1;
        pointer.speed = Math.min(1, pointer.speed * 0.7 + hd * 6);
      } else {
        pointer.energy = Math.max(0, pointer.energy - dtSec * 1.4);
        pointer.speed = Math.max(0, pointer.speed - dtSec * 2.2);
      }

      if (now - mountedAt >= WAKE_GRACE_MS && !wokenRef.current) {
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

      // Automatic Tree <-> 10th Anniversary Cake showcase cycling
      if (now - lastSwitchTsRef.current >= AUTO_HOLD_MS) {
        const next: ScreensaverShape = targetShapeRef.current === 'tree' ? 'cake' : 'tree';
        morphFromRef.current = morphValueRef.current;
        morphStartTsRef.current = now;
        targetShapeRef.current = next;
        lastSwitchTsRef.current = now;
        lastMorphDone = false;
        setTargetShape(next);
      }

      const goal = targetShapeRef.current === 'cake' ? 1 : 0;
      const elapsedMorph = Math.max(0, (now - morphStartTsRef.current) / 1000);
      const frac = Math.min(1, elapsedMorph / MORPH_DURATION_SEC);
      const morphRaw = morphFromRef.current + (goal - morphFromRef.current) * frac;
      morphValueRef.current = morphRaw;
      const easedMorph = easeInOutCubic(morphRaw);

      if (!lastMorphDone && frac >= 0.99) {
        lastMorphDone = true;
        burstStartSec = now / 1000;
      }

      const burstAge = Math.max(0, now / 1000 - burstStartSec);
      const aspect = drawWidth / Math.max(1, drawHeight);
      buildPerspective(projMat, fovRad, aspect, 0.5, 90);
      mulMat4(viewProjMat, projMat, viewMat);

      const yaw = timeSec * 0.24;
      const cakeYaw = Math.sin(timeSec * 0.48) * 0.28;

      // Project world crown & base anchors to screen UV for Tyndall rays & anamorphic lens flare
      const baseUv = projectPointToUv(viewProjMat, [0, SCULPTURE_METRICS.FLOOR_Y, 0]);
      const cakeLeftWorld = spinPointY(SCULPTURE_METRICS.CAKE_FLAME_LEFT, cakeYaw);
      const cakeRightWorld = spinPointY(SCULPTURE_METRICS.CAKE_FLAME_RIGHT, cakeYaw);
      const crownLWorld: [number, number, number] = [
        SCULPTURE_METRICS.TREE_TOP[0] + (cakeLeftWorld[0] - SCULPTURE_METRICS.TREE_TOP[0]) * easedMorph,
        SCULPTURE_METRICS.TREE_TOP[1] + (cakeLeftWorld[1] - SCULPTURE_METRICS.TREE_TOP[1]) * easedMorph,
        SCULPTURE_METRICS.TREE_TOP[2] + (cakeLeftWorld[2] - SCULPTURE_METRICS.TREE_TOP[2]) * easedMorph,
      ];
      const crownRWorld: [number, number, number] = [
        SCULPTURE_METRICS.TREE_TOP[0] + (cakeRightWorld[0] - SCULPTURE_METRICS.TREE_TOP[0]) * easedMorph,
        SCULPTURE_METRICS.TREE_TOP[1] + (cakeRightWorld[1] - SCULPTURE_METRICS.TREE_TOP[1]) * easedMorph,
        SCULPTURE_METRICS.TREE_TOP[2] + (cakeRightWorld[2] - SCULPTURE_METRICS.TREE_TOP[2]) * easedMorph,
      ];
      const crownLUv = projectPointToUv(viewProjMat, crownLWorld);
      const crownRUv = projectPointToUv(viewProjMat, crownRWorld);

      // --- PASS 1: Midnight Aurora Sky, Starfield, Shooting Stars & Tyndall Beams ---
      gl.bindFramebuffer(gl.FRAMEBUFFER, sceneTarget.fbo);
      gl.viewport(0, 0, drawWidth, drawHeight);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);

      gl.useProgram(skyProg);
      gl.uniform1f(skyLoc.uAspect, aspect);
      gl.uniform1f(skyLoc.uTime, timeSec);
      gl.uniform1f(skyLoc.uYaw, yaw);
      gl.uniform1f(skyLoc.uMorph, easedMorph);
      gl.uniform1f(skyLoc.uBurst, burstAge);
      gl.uniform2f(skyLoc.uBase, baseUv[0], baseUv[1]);
      gl.uniform2f(skyLoc.uCrownL, crownLUv[0], crownLUv[1]);
      gl.uniform2f(skyLoc.uCrownR, crownRUv[0], crownRUv[1]);
      gl.uniform4f(skyLoc.uPointer, pointer.x, pointer.y, pointer.energy, pointer.speed);
      gl.bindVertexArray(emptyVao);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // --- Shared Particle Uniforms ---
      const pixelScale = drawHeight / (2 * Math.tan(fovRad / 2));
      gl.useProgram(partProg);
      gl.uniformMatrix4fv(partLoc.uView, false, viewMat);
      gl.uniformMatrix4fv(partLoc.uProj, false, projMat);
      gl.uniform1f(partLoc.uTime, timeSec);
      gl.uniform1f(partLoc.uMorph, easedMorph);
      gl.uniform1f(partLoc.uYaw, yaw);
      gl.uniform1f(partLoc.uCakeYaw, cakeYaw);
      gl.uniform1f(partLoc.uPixelScale, pixelScale);
      gl.uniform1f(partLoc.uFocus, eyePos[2]);
      gl.uniform1f(partLoc.uAperture, 0.24);
      gl.uniform1f(partLoc.uMaxBlur, 44 * dpr);
      gl.uniform1f(partLoc.uMaxPoint, 118 * dpr);
      gl.uniform1f(partLoc.uBurstAge, burstAge);
      gl.uniform4f(partLoc.uPointer, pointer.x, pointer.y, pointer.energy, pointer.speed);

      // --- PASS 2: Obsidian Mirror Floor Reflection (Additive) ---
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.depthMask(false);
      gl.uniform1f(partLoc.uReflect, 1.0);
      gl.bindVertexArray(additiveGpu.vao);
      gl.drawArrays(gl.POINTS, 0, geometry.additiveCount);

      // --- PASS 3: Main Light-Sculpture Particles (Additive Bokeh & Crown Flares) ---
      gl.uniform1f(partLoc.uReflect, 0.0);
      gl.drawArrays(gl.POINTS, 0, geometry.additiveCount);

      // --- PASS 4: Depth-Sorted Solid Ray-Traced 3D Ornaments (Gold, Pearl, Rose Glass, Heart) ---
      gl.enable(gl.DEPTH_TEST);
      gl.depthMask(true);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindVertexArray(ornamentGpu.vao);
      gl.drawArrays(gl.POINTS, 0, geometry.ornamentCount);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);

      // --- PASS 5: Dual-Kawase HDR Bloom Downsample & Upsample ---
      gl.disable(gl.BLEND);
      gl.bindVertexArray(emptyVao);
      gl.useProgram(downProg);
      gl.uniform1i(downLoc.uSource, 0);
      let srcTex = sceneTarget.tex;
      let srcW = sceneTarget.w;
      let srcH = sceneTarget.h;
      for (let i = 0; i < bloomTargets.length; i++) {
        const dst = bloomTargets[i];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        gl.uniform2f(downLoc.uHalf, 0.5 / srcW, 0.5 / srcH);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        srcTex = dst.tex;
        srcW = dst.w;
        srcH = dst.h;
      }

      gl.useProgram(upProg);
      gl.uniform1i(upLoc.uSource, 0);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      for (let i = bloomTargets.length - 1; i > 0; i--) {
        const src = bloomTargets[i];
        const dst = bloomTargets[i - 1];
        gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
        gl.viewport(0, 0, dst.w, dst.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, src.tex);
        gl.uniform2f(upLoc.uHalf, 0.5 / src.w, 0.5 / src.h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }

      // --- PASS 6: Final Filmic HDR Composite to Screen ---
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, drawWidth, drawHeight);
      gl.disable(gl.BLEND);
      gl.useProgram(compProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, sceneTarget.tex);
      gl.uniform1i(compLoc.uScene, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, bloomTargets[0].tex);
      gl.uniform1i(compLoc.uBloom, 1);
      gl.uniform2f(compLoc.uResolution, drawWidth, drawHeight);
      gl.uniform1f(compLoc.uBloomStrength, isSoftwareGl ? 0.36 : 0.42);
      gl.uniform2f(compLoc.uCrownL, crownLUv[0], crownLUv[1]);
      gl.uniform2f(compLoc.uCrownR, crownRUv[0], crownRUv[1]);
      gl.uniform1f(compLoc.uMorph, easedMorph);
      gl.uniform1f(compLoc.uBurst, burstAge);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      // Schedule next frame cleanly (pace software WebGL so compositor/screenshots stay responsive)
      if (isSoftwareGl) {
        paceTimerId = window.setTimeout(() => {
          if (!disposed) rafId = requestAnimationFrame(renderFrame);
        }, 42);
      } else {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.clearTimeout(paceTimerId);
      window.removeEventListener('resize', rebuildTargets);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('pointermove', handlePointerMove);

      deleteTarget(gl, sceneTarget);
      bloomTargets.forEach((t) => deleteTarget(gl, t));
      gl.deleteVertexArray(additiveGpu.vao);
      gl.deleteBuffer(additiveGpu.vbo);
      gl.deleteVertexArray(ornamentGpu.vao);
      gl.deleteBuffer(ornamentGpu.vbo);
      gl.deleteVertexArray(emptyVao);
      gl.deleteProgram(skyProg);
      gl.deleteProgram(partProg);
      gl.deleteProgram(downProg);
      gl.deleteProgram(upProg);
      gl.deleteProgram(compProg);
    };
  }, []);

  return (
    <div
      data-testid="particle-tree-screensaver"
      data-shape={targetShape}
      className="fixed inset-0 z-40 overflow-hidden bg-[#020208] select-none cursor-pointer"
      onClick={attemptWake}
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Editorial Corner Title Header matching Octy-10/xmas — zero overlap with crown star or twin candle flames */}
      <div className="pointer-events-none fixed top-7 left-7 sm:left-9 flex flex-col items-start text-left">
        <div className="text-[11px] sm:text-xs font-bold tracking-[0.26em] text-amber-200/75">
          玛酷机器人编程中心 · 10周年圣诞特别企划
        </div>
        <h1
          key={targetShape}
          className="text-xl sm:text-3xl font-black text-amber-50/95 tracking-tight mt-1 drop-shadow-[0_4px_20px_rgba(251,191,36,0.32)]"
        >
          {targetShape === 'tree' ? '星辰光雕圣诞树 · 酷创未来' : '10年匠心 · 周年星光庆典'}
        </h1>
      </div>
    </div>
  );
}
