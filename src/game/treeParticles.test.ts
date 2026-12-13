import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createScreensaverWaveState,
  generateMorphParticles,
  isIdleTimedOut,
  projectMorphParticle,
  stepScreensaverWaveWake,
} from './treeParticles';

test('generateMorphParticles builds a dense 4,200-particle paired 3D cloud for Tree and 10th Cake', () => {
  const a = generateMorphParticles(20261225);
  const b = generateMorphParticles(20261225);
  assert.equal(a.length, b.length);
  assert.ok(a.length >= 4000, `Expected epic particle cloud >= 4000, got ${a.length}`);

  const roles = new Set(a.map((p) => p.role));
  assert.ok(roles.has('structure'));
  assert.ok(roles.has('ribbon'));
  assert.ok(roles.has('ornament'));
  assert.ok(roles.has('topper'));
  assert.ok(roles.has('floor'));
  assert.ok(roles.has('snow'));
});

test('projectMorphParticle smoothly projects tree (m=0), mid-vortex (m=0.5), and 10th cake (m=1)', () => {
  const particles = generateMorphParticles(10);
  for (const m of [0, 0.5, 1]) {
    for (let i = 0; i < particles.length; i += 67) {
      const proj = projectMorphParticle(particles[i], m, 3.6, 1440, 900);
      assert.ok(Number.isFinite(proj.sx) && Number.isFinite(proj.sy));
      assert.ok(proj.scale > 0);
      assert.ok(proj.sizePx > 0);
      assert.ok(proj.alpha >= 0 && proj.alpha <= 1);
    }
  }

  const topper = particles.find((p) => p.role === 'topper')!;
  const pTree = projectMorphParticle(topper, 0, 2.0, 1440, 900);
  const pCake = projectMorphParticle(topper, 1, 2.0, 1440, 900);
  assert.ok(Math.hypot(pTree.sx - pCake.sx, pTree.sy - pCake.sy) > 10);
});

test('isIdleTimedOut triggers only once idle duration reaches threshold', () => {
  assert.equal(isIdleTimedOut(1000, 45999, 45000), false);
  assert.equal(isIdleTimedOut(1000, 46000, 45000), true);
  assert.equal(isIdleTimedOut(1000, 50000, 45000), true);
});

test('stepScreensaverWaveWake ignores brief passersby and stationary hands, wakes on deliberate wave', () => {
  // 1. Stationary hand with tiny micro-jitter for 2 seconds should NOT wake
  let st = createScreensaverWaveState();
  for (let i = 0; i < 40; i++) {
    const jitter = i % 2 === 0 ? 0.004 : -0.004;
    st = stepScreensaverWaveWake(st, true, 0.5 + jitter, 0.5, 0.05);
    assert.equal(st.shouldWake, false);
  }

  // 2. Brief passerby (0.5s) even moving quickly should NOT wake
  st = createScreensaverWaveState();
  for (let i = 0; i < 10; i++) {
    st = stepScreensaverWaveWake(st, true, 0.2 + i * 0.08, 0.5, 0.05);
    assert.equal(st.shouldWake, false);
  }

  // 3. Hand disappearing decays progress back to zero
  for (let i = 0; i < 20; i++) {
    st = stepScreensaverWaveWake(st, false, 0.5, 0.5, 0.1);
  }
  assert.equal(st.activeSec, 0);
  assert.equal(st.waveTravel, 0);

  // 4. Deliberate wave back-and-forth for ~1.3 seconds SHOULD wake
  let woke = false;
  for (let i = 0; i < 30; i++) {
    const waveX = 0.5 + Math.sin(i * 0.7) * 0.22;
    st = stepScreensaverWaveWake(st, true, waveX, 0.45, 0.05);
    if (st.shouldWake) {
      woke = true;
      break;
    }
  }
  assert.equal(woke, true);
});
