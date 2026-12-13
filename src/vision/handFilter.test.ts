import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HAND_FILTER_PRESETS,
  OneEuroFilter2D,
  detectPinchGesture,
  extractStableHandAnchor,
  findMagneticTarget,
  stepDwellLock,
  type Landmark3D,
} from './handFilter';

function makeOpenHandLandmarks(cx = 0.5, cy = 0.5, pinchDist = 0.14): Landmark3D[] {
  const lms: Landmark3D[] = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  lms[0] = { x: cx, y: cy + 0.12, z: 0 }; // wrist
  lms[5] = { x: cx - 0.04, y: cy, z: 0 }; // index MCP
  lms[9] = { x: cx, y: cy - 0.02, z: 0 }; // middle MCP (palm scale = 0.14)
  lms[13] = { x: cx + 0.03, y: cy, z: 0 }; // ring MCP
  lms[17] = { x: cx + 0.06, y: cy + 0.02, z: 0 }; // pinky MCP
  lms[8] = { x: cx - 0.03, y: cy - 0.12, z: 0 }; // index tip
  lms[4] = { x: lms[8].x - pinchDist, y: lms[8].y, z: 0 }; // thumb tip
  return lms;
}

test('OneEuroFilter2D suppresses high-frequency hand tremor while remaining responsive to sweeps', () => {
  const filter = new OneEuroFilter2D(HAND_FILTER_PRESETS.medium);
  let t = 0;
  filter.filter(0.5, 0.5, t);

  // Feed 30 frames of ±1.2% random-like tremor around (0.5, 0.5)
  let maxDrift = 0;
  for (let i = 1; i <= 30; i++) {
    t += 1 / 30;
    const jitterX = (i % 2 === 0 ? 1 : -1) * 0.012;
    const jitterY = (i % 3 === 0 ? 1 : -1) * 0.012;
    const out = filter.filter(0.5 + jitterX, 0.5 + jitterY, t);
    maxDrift = Math.max(maxDrift, Math.hypot(out.x - 0.5, out.y - 0.5));
  }
  assert.ok(maxDrift < 0.004, `Expected suppressed tremor < 0.004, got ${maxDrift}`);

  // Deliberate fast sweep to (0.85, 0.25) should converge swiftly within ~0.35s
  let out = { x: 0.5, y: 0.5 };
  for (let i = 0; i < 12; i++) {
    t += 1 / 30;
    out = filter.filter(0.85, 0.25, t);
  }
  assert.ok(out.x > 0.78 && out.y < 0.32, `Expected fast sweep convergence, got (${out.x}, ${out.y})`);
});

test('extractStableHandAnchor mirrors X and stays stable even if index finger bends', () => {
  const handOpen = makeOpenHandLandmarks(0.3, 0.5, 0.14);
  const handBent = makeOpenHandLandmarks(0.3, 0.5, 0.02);
  handBent[8] = { x: 0.3, y: 0.54, z: 0 }; // bend index tip down sharply

  const pOpen = extractStableHandAnchor(handOpen);
  const pBent = extractStableHandAnchor(handBent);

  // Raw x = 0.3 mirrors to right side (> 0.65)
  assert.ok(pOpen.x > 0.65, `Expected mirrored X > 0.65, got ${pOpen.x}`);
  // Rigid palm core limits shift when curling finger
  const shift = Math.hypot(pOpen.x - pBent.x, pOpen.y - pBent.y);
  assert.ok(shift < 0.045, `Expected small shift < 0.045 on finger bend, got ${shift}`);
});

test('detectPinchGesture uses Schmitt hysteresis to avoid flutter', () => {
  const openHand = makeOpenHandLandmarks(0.5, 0.5, 0.11); // ratio ~0.78
  const pinchedHand = makeOpenHandLandmarks(0.5, 0.5, 0.035); // ratio ~0.25
  const midHand = makeOpenHandLandmarks(0.5, 0.5, 0.056); // ratio ~0.40 (inside hysteresis band)

  assert.equal(detectPinchGesture(openHand, false), false);
  assert.equal(detectPinchGesture(pinchedHand, false), true);
  // While already pinching, mid-distance stays pinched; while open, mid-distance stays open
  assert.equal(detectPinchGesture(midHand, true), true);
  assert.equal(detectPinchGesture(midHand, false), false);
});

test('findMagneticTarget preserves lock within magnetic padding around a Klotski tile', () => {
  const tiles = [
    { id: 'tile-0', left: 100, right: 240, top: 100, bottom: 240 },
    { id: 'tile-1', left: 248, right: 388, top: 100, bottom: 240 },
  ];

  // Cursor jitters 12px past tile-0's right edge into the gap/border -> stays locked on tile-0!
  const kept = findMagneticTarget(tiles, 252, 160, 'tile-0', 22);
  assert.equal(kept?.id, 'tile-0');

  // Cursor moves intentionally deep into tile-1 (> 22px past tile-0 edge) -> switches cleanly to tile-1!
  const switched = findMagneticTarget(tiles, 280, 160, 'tile-0', 22);
  assert.equal(switched?.id, 'tile-1');
});

test('stepDwellLock uses grace decay on 1-frame slip and supports instant pinch confirm', () => {
  let state = { targetId: 'tile-4' as string | null, progress: 0.7 };

  // 1-frame slip (40ms) must NOT wipe progress to 0!
  const afterSlip = stepDwellLock(state, null, 0.04, 0.65, false, 1.5);
  assert.equal(afterSlip.next.targetId, 'tile-4');
  assert.ok(afterSlip.next.progress > 0.6, `Expected grace decay > 0.6, got ${afterSlip.next.progress}`);

  // Returning to tile-4 continues filling cleanly
  const afterReturn = stepDwellLock(afterSlip.next, 'tile-4', 0.25, 0.65, false, 1.5);
  assert.equal(afterReturn.triggeredId, 'tile-4');

  // Pinch while hovering triggers immediately
  const pinchTrigger = stepDwellLock(
    { targetId: 'tile-2', progress: 0.15 },
    'tile-2',
    0.04,
    0.65,
    true
  );
  assert.equal(pinchTrigger.triggeredId, 'tile-2');
});
