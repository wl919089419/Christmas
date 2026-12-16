import type { GamePhase } from '../game/types';

export type BgmScene = 'screensaver' | 'lobby' | 'game';

export interface BgmNoteEvent {
  /** Zero-based step index (eighth-note resolution) within the loop */
  step: number;
  /** MIDI note number (60 = C4, 69 = A4 = 440Hz) */
  midi: number;
  /** Duration in steps */
  len: number;
  /** Relative velocity [0.1 .. 1.0] */
  vel?: number;
}

export interface BgmChordEvent {
  step: number;
  midis: readonly number[];
  len: number;
  vel?: number;
}

export interface BgmTrackSpec {
  id: BgmScene;
  title: string;
  bpm: number;
  /** Steps per beat (2 = eighth notes) */
  stepsPerBeat: number;
  totalSteps: number;
  /** Master gain scaling for this scene */
  masterGain: number;
  /** Lead timbre preset */
  leadTimbre: 'celesta' | 'marimbaBell' | 'synthBell';
  /** Whether soft sleigh-bell / groove percussion plays */
  sleighBells: boolean;
  /** Whether energetic arcade pulse plays */
  arcadePulse: boolean;
  melody: readonly BgmNoteEvent[];
  counterMelody: readonly BgmNoteEvent[];
  bass: readonly BgmNoteEvent[];
  chords: readonly BgmChordEvent[];
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Maps current app phase & screensaver status to the active BGM scene and ducking factor.
 */
export function resolveBgmState(ctx: {
  phase: GamePhase;
  isScreensaver: boolean;
}): { scene: BgmScene; ducked: boolean } {
  if (ctx.isScreensaver) {
    return { scene: 'screensaver', ducked: false };
  }
  if (ctx.phase === 'playing') {
    return { scene: 'game', ducked: false };
  }
  if (ctx.phase === 'paused') {
    return { scene: 'game', ducked: true };
  }
  // Both lobby ('title') and settlement ('gameover') use the warm festive celebration BGM
  return { scene: 'lobby', ducked: false };
}

/**
 * 1. Screensaver — "星光圣诞八音盒" (Starlight Holiday Music Box, 3/4 Waltz in F Major, 92 BPM)
 * Dreamy celesta + glass bell chimes + lush warm pads matching the WebGL2 Christmas Tree & 10th Cake.
 */
const SCREENSAVER_TRACK: BgmTrackSpec = {
  id: 'screensaver',
  title: '星光圣诞八音盒',
  bpm: 92,
  stepsPerBeat: 2,
  totalSteps: 48, // 8 bars of 3/4 (6 eighth-note steps per bar)
  masterGain: 0.22,
  leadTimbre: 'celesta',
  sleighBells: false,
  arcadePulse: false,
  melody: [
    // Bar 1 (Fmaj7): C5 -> F5 F5 G5 F5 E5
    { step: 0, midi: 72, len: 2, vel: 0.72 },
    { step: 2, midi: 77, len: 1.8, vel: 0.86 },
    { step: 4, midi: 77, len: 1, vel: 0.74 },
    { step: 5, midi: 79, len: 1, vel: 0.8 },
    // Bar 2 (Dm7): F5 E5 D5 -> D5
    { step: 6, midi: 77, len: 1, vel: 0.78 },
    { step: 7, midi: 76, len: 1, vel: 0.74 },
    { step: 8, midi: 74, len: 2.4, vel: 0.85 },
    { step: 11, midi: 74, len: 1, vel: 0.7 },
    // Bar 3 (Gm7): G5 G5 A5 G5 F5
    { step: 12, midi: 79, len: 1.8, vel: 0.88 },
    { step: 14, midi: 79, len: 1, vel: 0.75 },
    { step: 15, midi: 81, len: 1, vel: 0.84 },
    { step: 16, midi: 79, len: 1, vel: 0.78 },
    { step: 17, midi: 77, len: 1, vel: 0.74 },
    // Bar 4 (C7 -> Fmaj7): E5 -> C5 C5
    { step: 18, midi: 76, len: 2.5, vel: 0.82 },
    { step: 21, midi: 72, len: 1.5, vel: 0.7 },
    { step: 23, midi: 72, len: 1, vel: 0.72 },
    // Bar 5 (Bbmaj7): A5 A5 Bb5 A5 G5
    { step: 24, midi: 81, len: 1.8, vel: 0.9 },
    { step: 26, midi: 81, len: 1, vel: 0.78 },
    { step: 27, midi: 82, len: 1, vel: 0.86 },
    { step: 28, midi: 81, len: 1, vel: 0.8 },
    { step: 29, midi: 79, len: 1, vel: 0.76 },
    // Bar 6 (Am7 -> Dm7): F5 -> D5 C5 C5
    { step: 30, midi: 77, len: 2.5, vel: 0.85 },
    { step: 33, midi: 74, len: 1.5, vel: 0.76 },
    { step: 35, midi: 72, len: 1, vel: 0.72 },
    // Bar 7 (Gm7 -> C9): D5 -> G5 E5
    { step: 36, midi: 74, len: 2, vel: 0.82 },
    { step: 38, midi: 79, len: 2, vel: 0.88 },
    { step: 40, midi: 76, len: 2, vel: 0.82 },
    // Bar 8 (Fmaj7): F5 (sustained) + crystal high sparkle
    { step: 42, midi: 77, len: 4.5, vel: 0.92 },
    { step: 45, midi: 84, len: 2.5, vel: 0.52 },
  ],
  counterMelody: [
    // Delicate music-box harp arpeggio twinkles
    { step: 2, midi: 81, len: 2, vel: 0.36 },
    { step: 8, midi: 81, len: 2, vel: 0.34 },
    { step: 14, midi: 82, len: 2, vel: 0.36 },
    { step: 20, midi: 79, len: 2, vel: 0.34 },
    { step: 26, midi: 86, len: 2, vel: 0.38 },
    { step: 32, midi: 81, len: 2, vel: 0.34 },
    { step: 38, midi: 82, len: 2, vel: 0.34 },
    { step: 44, midi: 89, len: 3, vel: 0.42 },
  ],
  bass: [
    { step: 0, midi: 53, len: 5, vel: 0.65 }, // F3
    { step: 6, midi: 50, len: 5, vel: 0.62 }, // D3
    { step: 12, midi: 55, len: 5, vel: 0.64 }, // G3
    { step: 18, midi: 48, len: 5, vel: 0.62 }, // C3
    { step: 24, midi: 58, len: 5, vel: 0.65 }, // Bb3
    { step: 30, midi: 57, len: 2.5, vel: 0.6 }, // A3
    { step: 33, midi: 50, len: 2.5, vel: 0.6 }, // D3
    { step: 36, midi: 55, len: 2.8, vel: 0.62 }, // G3
    { step: 39, midi: 48, len: 2.8, vel: 0.62 }, // C3
    { step: 42, midi: 53, len: 5.5, vel: 0.68 }, // F3
  ],
  chords: [
    { step: 0, midis: [65, 69, 72], len: 5.8, vel: 0.48 }, // Fmaj
    { step: 6, midis: [62, 65, 69], len: 5.8, vel: 0.46 }, // Dm
    { step: 12, midis: [62, 67, 70], len: 5.8, vel: 0.46 }, // Gm
    { step: 18, midis: [64, 67, 70], len: 5.8, vel: 0.44 }, // C7
    { step: 24, midis: [65, 70, 74], len: 5.8, vel: 0.48 }, // Bbmaj
    { step: 30, midis: [64, 69, 72], len: 5.8, vel: 0.46 }, // Am
    { step: 36, midis: [62, 67, 70], len: 2.9, vel: 0.46 }, // Gm
    { step: 39, midis: [64, 67, 70], len: 2.9, vel: 0.46 }, // C7
    { step: 42, midis: [65, 69, 72], len: 5.8, vel: 0.5 }, // Fmaj
  ],
};

/**
 * 2. Lobby & Settlement — "玛酷10周年圣诞欢庆" (Joyful Jingle Bells Celebration, 4/4 in C Major, 114 BPM)
 * Bright bell-marimba lead + soft sleigh-bell shimmer + cheerful holiday harmony.
 */
const LOBBY_TRACK: BgmTrackSpec = {
  id: 'lobby',
  title: '玛酷10周年圣诞欢庆',
  bpm: 114,
  stepsPerBeat: 2,
  totalSteps: 64, // 8 bars of 4/4 (8 eighth-note steps per bar)
  masterGain: 0.2,
  leadTimbre: 'marimbaBell',
  sleighBells: true,
  arcadePulse: false,
  melody: [
    // Bar 1 (C): E5 E5 E5-
    { step: 0, midi: 76, len: 1.6, vel: 0.85 },
    { step: 2, midi: 76, len: 1.6, vel: 0.82 },
    { step: 4, midi: 76, len: 3.4, vel: 0.9 },
    // Bar 2 (C): E5 E5 E5-
    { step: 8, midi: 76, len: 1.6, vel: 0.85 },
    { step: 10, midi: 76, len: 1.6, vel: 0.82 },
    { step: 12, midi: 76, len: 3.4, vel: 0.9 },
    // Bar 3 (C): E5 G5 C5. D5
    { step: 16, midi: 76, len: 1.6, vel: 0.86 },
    { step: 18, midi: 79, len: 1.6, vel: 0.92 },
    { step: 20, midi: 72, len: 2.6, vel: 0.86 },
    { step: 23, midi: 74, len: 1, vel: 0.8 },
    // Bar 4 (Cmaj7): E5----
    { step: 24, midi: 76, len: 6.5, vel: 0.92 },
    // Bar 5 (F): F5 F5 F5. F5
    { step: 32, midi: 77, len: 1.6, vel: 0.86 },
    { step: 34, midi: 77, len: 1.6, vel: 0.84 },
    { step: 36, midi: 77, len: 2.6, vel: 0.9 },
    { step: 39, midi: 77, len: 1, vel: 0.8 },
    // Bar 6 (C): F5 E5 E5 E5 E5
    { step: 40, midi: 77, len: 1.6, vel: 0.84 },
    { step: 42, midi: 76, len: 1.6, vel: 0.84 },
    { step: 44, midi: 76, len: 1.6, vel: 0.82 },
    { step: 46, midi: 76, len: 1, vel: 0.78 },
    { step: 47, midi: 76, len: 1, vel: 0.78 },
    // Bar 7 (G7): G5 G5 F5 D5
    { step: 48, midi: 79, len: 1.6, vel: 0.92 },
    { step: 50, midi: 79, len: 1.6, vel: 0.88 },
    { step: 52, midi: 77, len: 1.6, vel: 0.84 },
    { step: 54, midi: 74, len: 1.6, vel: 0.82 },
    // Bar 8 (C): C5---- + festive rising chime
    { step: 56, midi: 72, len: 5.5, vel: 0.92 },
  ],
  counterMelody: [
    // Sparkling upper bell fills during melody rests
    { step: 6, midi: 84, len: 1.5, vel: 0.42 },
    { step: 14, midi: 86, len: 1.5, vel: 0.42 },
    { step: 28, midi: 79, len: 1.5, vel: 0.46 },
    { step: 30, midi: 84, len: 1.5, vel: 0.5 },
    { step: 60, midi: 76, len: 1.2, vel: 0.48 },
    { step: 61, midi: 79, len: 1.2, vel: 0.52 },
    { step: 62, midi: 84, len: 1.8, vel: 0.56 },
  ],
  bass: [
    { step: 0, midi: 48, len: 3.5, vel: 0.68 }, // C3
    { step: 4, midi: 55, len: 3.5, vel: 0.58 }, // G3
    { step: 8, midi: 48, len: 3.5, vel: 0.68 }, // C3
    { step: 12, midi: 55, len: 3.5, vel: 0.58 }, // G3
    { step: 16, midi: 48, len: 3.5, vel: 0.68 }, // C3
    { step: 20, midi: 52, len: 3.5, vel: 0.6 }, // E3
    { step: 24, midi: 48, len: 3.5, vel: 0.68 }, // C3
    { step: 28, midi: 55, len: 3.5, vel: 0.6 }, // G3
    { step: 32, midi: 53, len: 3.5, vel: 0.68 }, // F3
    { step: 36, midi: 57, len: 3.5, vel: 0.6 }, // A3
    { step: 40, midi: 48, len: 3.5, vel: 0.68 }, // C3
    { step: 44, midi: 55, len: 3.5, vel: 0.58 }, // G3
    { step: 48, midi: 55, len: 3.5, vel: 0.68 }, // G3
    { step: 52, midi: 50, len: 3.5, vel: 0.6 }, // D3
    { step: 56, midi: 48, len: 7, vel: 0.72 }, // C3
  ],
  chords: [
    { step: 0, midis: [60, 64, 67], len: 7.5, vel: 0.46 }, // C
    { step: 8, midis: [60, 64, 67], len: 7.5, vel: 0.44 }, // C
    { step: 16, midis: [60, 64, 67], len: 7.5, vel: 0.46 }, // C
    { step: 24, midis: [60, 64, 67, 71], len: 7.5, vel: 0.48 }, // Cmaj7
    { step: 32, midis: [60, 65, 69], len: 7.5, vel: 0.48 }, // F
    { step: 40, midis: [60, 64, 67], len: 7.5, vel: 0.46 }, // C
    { step: 48, midis: [59, 62, 65, 67], len: 7.5, vel: 0.48 }, // G7
    { step: 56, midis: [60, 64, 67], len: 7.5, vel: 0.5 }, // C
  ],
};

/**
 * 3. Gameplay — "酷创极速圣诞挑战" (Upbeat Deck-the-Halls Holiday Arcade Pulse, 4/4 in G Major, 130 BPM)
 * Energetic, bouncy, light & non-fatiguing so game SFX remain super punchy on top.
 */
const GAME_TRACK: BgmTrackSpec = {
  id: 'game',
  title: '酷创极速圣诞挑战',
  bpm: 130,
  stepsPerBeat: 2,
  totalSteps: 64, // 8 bars of 4/4
  masterGain: 0.16,
  leadTimbre: 'synthBell',
  sleighBells: true,
  arcadePulse: true,
  melody: [
    // Bar 1 (G): D5. C5 B4 A4
    { step: 0, midi: 74, len: 2.6, vel: 0.88 },
    { step: 3, midi: 72, len: 1, vel: 0.8 },
    { step: 4, midi: 71, len: 1.8, vel: 0.86 },
    { step: 6, midi: 69, len: 1.8, vel: 0.82 },
    // Bar 2 (G): G4 A4 B4 G4
    { step: 8, midi: 67, len: 1.8, vel: 0.86 },
    { step: 10, midi: 69, len: 1.8, vel: 0.82 },
    { step: 12, midi: 71, len: 1.8, vel: 0.88 },
    { step: 14, midi: 67, len: 1.8, vel: 0.82 },
    // Bar 3 (C -> D): A4 B4 C5 A4
    { step: 16, midi: 69, len: 1, vel: 0.84 },
    { step: 17, midi: 71, len: 1, vel: 0.86 },
    { step: 18, midi: 72, len: 1, vel: 0.88 },
    { step: 19, midi: 69, len: 1, vel: 0.84 },
    { step: 20, midi: 71, len: 2.6, vel: 0.9 },
    { step: 23, midi: 69, len: 1, vel: 0.8 },
    // Bar 4 (G): G4 F#4 G4 (sparkle)
    { step: 24, midi: 67, len: 1.8, vel: 0.85 },
    { step: 26, midi: 66, len: 1.8, vel: 0.8 },
    { step: 28, midi: 67, len: 3.4, vel: 0.92 },
    // Bar 5 (D7): A4. B4 C5 A4
    { step: 32, midi: 69, len: 2.6, vel: 0.86 },
    { step: 35, midi: 71, len: 1, vel: 0.82 },
    { step: 36, midi: 72, len: 1.8, vel: 0.88 },
    { step: 38, midi: 69, len: 1.8, vel: 0.84 },
    // Bar 6 (G -> D): B4. C5 D5 A4
    { step: 40, midi: 71, len: 2.6, vel: 0.88 },
    { step: 43, midi: 72, len: 1, vel: 0.84 },
    { step: 44, midi: 74, len: 1.8, vel: 0.92 },
    { step: 46, midi: 69, len: 1.8, vel: 0.84 },
    // Bar 7 (Em -> C -> D7): B4 C5 D5 E5 F#5 G5
    { step: 48, midi: 71, len: 1, vel: 0.84 },
    { step: 49, midi: 72, len: 1, vel: 0.86 },
    { step: 50, midi: 74, len: 1.8, vel: 0.9 },
    { step: 52, midi: 76, len: 1.8, vel: 0.92 },
    { step: 54, midi: 78, len: 1.8, vel: 0.92 },
    // Bar 8 (G): G5 F#5 E5 D5
    { step: 56, midi: 79, len: 3.4, vel: 0.96 },
    { step: 60, midi: 78, len: 1.4, vel: 0.84 },
    { step: 62, midi: 76, len: 1.4, vel: 0.86 },
  ],
  counterMelody: [
    // Sparkling upbeat cyber-holiday arpeggio accents
    { step: 2, midi: 79, len: 1, vel: 0.36 },
    { step: 10, midi: 74, len: 1, vel: 0.36 },
    { step: 14, midi: 79, len: 1, vel: 0.38 },
    { step: 30, midi: 79, len: 1.4, vel: 0.44 },
    { step: 34, midi: 78, len: 1, vel: 0.36 },
    { step: 42, midi: 79, len: 1, vel: 0.38 },
    { step: 58, midi: 83, len: 1.6, vel: 0.46 },
  ],
  bass: [
    { step: 0, midi: 43, len: 1.8, vel: 0.72 }, // G2
    { step: 2, midi: 50, len: 1.8, vel: 0.56 }, // D3
    { step: 4, midi: 43, len: 1.8, vel: 0.7 },
    { step: 6, midi: 50, len: 1.8, vel: 0.56 },
    { step: 8, midi: 43, len: 1.8, vel: 0.72 },
    { step: 10, midi: 50, len: 1.8, vel: 0.56 },
    { step: 12, midi: 47, len: 1.8, vel: 0.66 }, // B2
    { step: 14, midi: 43, len: 1.8, vel: 0.64 },
    { step: 16, midi: 48, len: 1.8, vel: 0.72 }, // C3
    { step: 18, midi: 55, len: 1.8, vel: 0.56 }, // G3
    { step: 20, midi: 50, len: 1.8, vel: 0.72 }, // D3
    { step: 22, midi: 57, len: 1.8, vel: 0.56 }, // A3
    { step: 24, midi: 43, len: 1.8, vel: 0.72 }, // G2
    { step: 26, midi: 50, len: 1.8, vel: 0.58 },
    { step: 28, midi: 43, len: 3.4, vel: 0.72 },
    { step: 32, midi: 50, len: 1.8, vel: 0.72 }, // D3
    { step: 34, midi: 57, len: 1.8, vel: 0.56 },
    { step: 36, midi: 50, len: 1.8, vel: 0.7 },
    { step: 38, midi: 54, len: 1.8, vel: 0.6 }, // F#3
    { step: 40, midi: 43, len: 1.8, vel: 0.72 }, // G2
    { step: 42, midi: 50, len: 1.8, vel: 0.56 },
    { step: 44, midi: 47, len: 1.8, vel: 0.68 }, // B2
    { step: 46, midi: 50, len: 1.8, vel: 0.62 },
    { step: 48, midi: 40, len: 1.8, vel: 0.7 }, // E2
    { step: 50, midi: 47, len: 1.8, vel: 0.58 },
    { step: 52, midi: 48, len: 1.8, vel: 0.72 }, // C3
    { step: 54, midi: 50, len: 1.8, vel: 0.72 }, // D3
    { step: 56, midi: 43, len: 3.6, vel: 0.76 }, // G2
    { step: 60, midi: 50, len: 3.4, vel: 0.66 }, // D3
  ],
  chords: [
    { step: 0, midis: [59, 62, 67], len: 7.5, vel: 0.36 }, // G
    { step: 8, midis: [59, 62, 67], len: 7.5, vel: 0.36 }, // G
    { step: 16, midis: [60, 64, 67], len: 3.8, vel: 0.38 }, // C
    { step: 20, midis: [57, 62, 66], len: 3.8, vel: 0.38 }, // D
    { step: 24, midis: [59, 62, 67], len: 7.5, vel: 0.38 }, // G
    { step: 32, midis: [57, 60, 66], len: 7.5, vel: 0.38 }, // D7
    { step: 40, midis: [59, 62, 67], len: 7.5, vel: 0.36 }, // G
    { step: 48, midis: [59, 64, 67], len: 3.8, vel: 0.38 }, // Em
    { step: 52, midis: [60, 64, 67], len: 1.9, vel: 0.38 }, // C
    { step: 54, midis: [57, 62, 66], len: 1.9, vel: 0.38 }, // D
    { step: 56, midis: [59, 62, 67], len: 7.5, vel: 0.4 }, // G
  ],
};

export const BGM_TRACKS: Record<BgmScene, BgmTrackSpec> = {
  screensaver: SCREENSAVER_TRACK,
  lobby: LOBBY_TRACK,
  game: GAME_TRACK,
};
