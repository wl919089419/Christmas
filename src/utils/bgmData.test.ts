import test from 'node:test';
import assert from 'node:assert/strict';
import { BGM_TRACKS, midiToFreq, resolveBgmState, type BgmScene } from './bgmData';

test('midiToFreq computes accurate standard concert pitch frequencies', () => {
  assert.ok(Math.abs(midiToFreq(69) - 440) < 0.001);
  assert.ok(Math.abs(midiToFreq(60) - 261.6256) < 0.01);
  assert.ok(Math.abs(midiToFreq(72) - 523.2511) < 0.01);
});

test('all festive BGM tracks have valid loops, steps, and musical note ranges', () => {
  const scenes: BgmScene[] = ['screensaver', 'lobby', 'game'];
  for (const scene of scenes) {
    const track = BGM_TRACKS[scene];
    assert.ok(track.bpm >= 70 && track.bpm <= 160);
    assert.ok(track.totalSteps >= 32);
    assert.ok(track.melody.length >= 16);
    assert.ok(track.bass.length >= 8);
    assert.ok(track.chords.length >= 6);

    for (const n of [...track.melody, ...track.counterMelody, ...track.bass]) {
      assert.ok(n.step >= 0 && n.step < track.totalSteps, `Step out of range in ${scene}`);
      assert.ok(n.midi >= 36 && n.midi <= 96, `MIDI out of pleasant range in ${scene}`);
      assert.ok(n.len > 0);
    }
    for (const c of track.chords) {
      assert.ok(c.step >= 0 && c.step < track.totalSteps);
      assert.ok(c.midis.length >= 3);
      assert.ok(c.len > 0);
    }
  }
});

test('resolveBgmState maps kiosk phases cleanly to scene and ducking', () => {
  assert.deepEqual(resolveBgmState({ phase: 'title', isScreensaver: true }), {
    scene: 'screensaver',
    ducked: false,
  });
  assert.deepEqual(resolveBgmState({ phase: 'title', isScreensaver: false }), {
    scene: 'lobby',
    ducked: false,
  });
  assert.deepEqual(resolveBgmState({ phase: 'gameover', isScreensaver: false }), {
    scene: 'lobby',
    ducked: false,
  });
  assert.deepEqual(resolveBgmState({ phase: 'playing', isScreensaver: false }), {
    scene: 'game',
    ducked: false,
  });
  assert.deepEqual(resolveBgmState({ phase: 'paused', isScreensaver: false }), {
    scene: 'game',
    ducked: true,
  });
});
