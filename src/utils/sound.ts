/**
 * Zero-dependency Web Audio API procedural sound & festive BGM synthesizer.
 * 100% offline-localized: generates warm celesta/music-box, marimba-bell, pad chords,
 * sleigh bells, and arcade feedback chimes with zero external audio assets.
 */

import { BGM_TRACKS, midiToFreq, type BgmScene, type BgmTrackSpec } from './bgmData';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // BGM routing nodes
  private bgmBus: GainNode | null = null;
  private bgmMaster: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  // BGM scheduler state
  private currentScene: BgmScene = 'lobby';
  private ducked = false;
  private fanfareDuckUntil = 0;
  private schedulerId: number | null = null;
  private nextStepTime = 0;
  private currentStep = 0;
  private bgmStarted = false;

  private initContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.setupBgmGraph(this.ctx);
    }
    return this.ctx;
  }

  private setupBgmGraph(ctx: AudioContext): void {
    const bus = ctx.createGain();
    bus.gain.value = 1.0;

    // Gentle warmth filter keeps synthesized melodies silky on kiosk TV speakers
    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'lowpass';
    warmFilter.frequency.value = 4400;
    warmFilter.Q.value = 0.55;

    // Subtle concert-hall / snow-globe shimmer echo
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.29;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 2500;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.24;

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    // Dry path
    bus.connect(warmFilter);
    warmFilter.connect(master);

    // Shimmer echo send path
    bus.connect(delay);
    delay.connect(delayFilter);
    delayFilter.connect(feedback);
    feedback.connect(delay);
    delayFilter.connect(wetGain);
    wetGain.connect(master);

    master.connect(ctx.destination);

    this.bgmBus = bus;
    this.bgmMaster = master;

    // Pre-generate short white-noise buffer once for sleigh bells
    const sampleCount = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuffer = buffer;
  }

  private ensureCtx(): AudioContext | null {
    if (this.muted) return null;
    const ctx = this.initContext();
    if (!ctx) return null;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  private getTargetBgmGain(now: number): number {
    if (this.muted) return 0;
    const track = BGM_TRACKS[this.currentScene];
    let g = track.masterGain;
    if (this.ducked) g *= 0.34;
    if (now < this.fanfareDuckUntil) g *= 0.28;
    return g;
  }

  private applyBgmGain(smoothSec = 0.22): void {
    if (!this.ctx || !this.bgmMaster) return;
    const now = this.ctx.currentTime;
    const target = this.getTargetBgmGain(now);
    this.bgmMaster.gain.cancelScheduledValues(now);
    this.bgmMaster.gain.setTargetAtTime(Math.max(0.0001, target), now, smoothSec);
  }

  /**
   * Unlocks Web Audio on first user gesture and starts scene BGM if not muted.
   */
  public unlock(): void {
    if (this.muted) return;
    const ctx = this.initContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx
        .resume()
        .then(() => {
          if (!this.muted && this.bgmStarted) {
            this.ensureScheduler();
            this.applyBgmGain(0.35);
          }
        })
        .catch(() => {});
    } else if (this.bgmStarted) {
      this.ensureScheduler();
      this.applyBgmGain(0.25);
    }
  }

  /**
   * Switches active background music theme & optional pause ducking smoothly.
   */
  public setBgmScene(scene: BgmScene, ducked = false): void {
    const sceneChanged = this.currentScene !== scene || !this.bgmStarted;
    this.currentScene = scene;
    this.ducked = ducked;
    this.bgmStarted = true;

    if (this.muted) return;

    // Defer AudioContext creation until after first user gesture to avoid browser autoplay warnings
    const userActivated =
      typeof navigator !== 'undefined' &&
      Boolean(
        (navigator as Navigator & { userActivation?: { hasBeenActive?: boolean } })
          .userActivation?.hasBeenActive
      );
    if (!this.ctx && !userActivated) {
      return;
    }

    const ctx = this.initContext();
    if (!ctx) return;

    if (sceneChanged) {
      this.currentStep = 0;
      this.nextStepTime = ctx.currentTime + 0.08;
      if (this.bgmMaster) {
        const now = ctx.currentTime;
        this.bgmMaster.gain.cancelScheduledValues(now);
        this.bgmMaster.gain.setTargetAtTime(0.0001, now, 0.06);
        this.bgmMaster.gain.setTargetAtTime(
          Math.max(0.0001, this.getTargetBgmGain(now + 0.12)),
          now + 0.12,
          0.32
        );
      }
    } else {
      this.applyBgmGain(0.22);
    }

    if (ctx.state === 'running') {
      this.ensureScheduler();
    } else {
      ctx
        .resume()
        .then(() => {
          if (!this.muted) {
            this.ensureScheduler();
            this.applyBgmGain(0.35);
          }
        })
        .catch(() => {});
    }
  }

  public stopBgm(): void {
    if (this.schedulerId !== null) {
      window.clearInterval(this.schedulerId);
      this.schedulerId = null;
    }
    if (this.ctx && this.bgmMaster) {
      const now = this.ctx.currentTime;
      this.bgmMaster.gain.cancelScheduledValues(now);
      this.bgmMaster.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  private ensureScheduler(): void {
    if (this.schedulerId !== null || typeof window === 'undefined') return;
    if (!this.ctx) return;
    if (this.nextStepTime < this.ctx.currentTime) {
      this.nextStepTime = this.ctx.currentTime + 0.06;
    }
    this.schedulerId = window.setInterval(() => this.scheduleTick(), 75);
  }

  private scheduleTick(): void {
    if (this.muted || !this.ctx || !this.bgmBus || !this.bgmStarted) return;
    if (typeof document !== 'undefined' && document.hidden) {
      this.nextStepTime = this.ctx.currentTime + 0.1;
      return;
    }
    if (this.ctx.state !== 'running') return;

    const now = this.ctx.currentTime;
    // Restore gain smoothly after a victory fanfare duck window finishes
    if (this.fanfareDuckUntil > 0 && now >= this.fanfareDuckUntil) {
      this.fanfareDuckUntil = 0;
      this.applyBgmGain(0.3);
    }

    const track = BGM_TRACKS[this.currentScene];
    const stepDurSec = 60 / track.bpm / track.stepsPerBeat;

    // Recover gracefully if timer drifted far behind (e.g. after background tab)
    if (this.nextStepTime < now - 0.35) {
      this.nextStepTime = now + 0.06;
    }

    const lookaheadSec = 0.24;
    while (this.nextStepTime < now + lookaheadSec) {
      this.scheduleStep(track, this.currentStep, this.nextStepTime, stepDurSec);
      this.nextStepTime += stepDurSec;
      this.currentStep = (this.currentStep + 1) % track.totalSteps;
    }
  }

  private scheduleStep(
    track: BgmTrackSpec,
    step: number,
    time: number,
    stepDur: number
  ): void {
    const ctx = this.ctx;
    const bus = this.bgmBus;
    if (!ctx || !bus) return;

    // 1. Melody lead
    for (const ev of track.melody) {
      if (ev.step === step) {
        this.triggerLeadVoice(
          ctx,
          bus,
          track.leadTimbre,
          midiToFreq(ev.midi),
          time,
          ev.len * stepDur,
          ev.vel ?? 0.8
        );
      }
    }

    // 2. Sparkle counter-melody / harp chime
    for (const ev of track.counterMelody) {
      if (ev.step === step) {
        this.triggerLeadVoice(
          ctx,
          bus,
          'celesta',
          midiToFreq(ev.midi),
          time,
          ev.len * stepDur,
          (ev.vel ?? 0.45) * 0.82
        );
      }
    }

    // 3. Warm harmonic pad chords
    for (const ch of track.chords) {
      if (ch.step === step) {
        this.triggerPadChord(ctx, bus, ch.midis, time, ch.len * stepDur, ch.vel ?? 0.44);
      }
    }

    // 4. Warm plucked bass
    for (const b of track.bass) {
      if (b.step === step) {
        this.triggerBassVoice(ctx, bus, midiToFreq(b.midi), time, b.len * stepDur, b.vel ?? 0.62);
      }
    }

    // 5. Delicate festive sleigh bells (on beats & off-beat accents)
    if (track.sleighBells && step % 2 === 0) {
      const isDownbeat = step % 8 === 0;
      this.triggerSleighBell(ctx, bus, time, isDownbeat ? 0.14 : 0.08);
    }

    // 6. Soft upbeat arcade pulse for gameplay BGM
    if (track.arcadePulse) {
      const barPos = step % 8;
      if (barPos === 0 || barPos === 4) {
        this.triggerSoftKick(ctx, bus, time, barPos === 0 ? 0.16 : 0.12);
      } else if (barPos === 2 || barPos === 6) {
        this.triggerSleighBell(ctx, bus, time, 0.11);
      }
    }
  }

  private triggerLeadVoice(
    ctx: AudioContext,
    dest: AudioNode,
    timbre: BgmTrackSpec['leadTimbre'],
    freq: number,
    time: number,
    dur: number,
    vel: number
  ): void {
    const release = timbre === 'celesta' ? 0.55 : 0.28;
    const endTime = time + dur + release;

    // Fundamental voice
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = timbre === 'celesta' ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const peak = (timbre === 'celesta' ? 0.28 : 0.23) * vel;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.012);
    gain.gain.exponentialRampToValueAtTime(peak * 0.42, time + Math.max(0.06, dur * 0.65));
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(endTime + 0.02);

    // Shimmering bell overtone (2× harmonic for music-box / glockenspiel sparkle)
    const over = ctx.createOscillator();
    const overGain = ctx.createGain();
    over.type = 'sine';
    over.frequency.setValueAtTime(freq * 2, time);
    const overPeak = peak * (timbre === 'celesta' ? 0.22 : timbre === 'synthBell' ? 0.28 : 0.18);
    const overEnd = time + Math.min(dur + 0.22, 0.45);
    overGain.gain.setValueAtTime(0.0001, time);
    overGain.gain.linearRampToValueAtTime(overPeak, time + 0.008);
    overGain.gain.exponentialRampToValueAtTime(0.0001, overEnd);

    over.connect(overGain);
    overGain.connect(dest);
    over.start(time);
    over.stop(overEnd + 0.02);

    // Subtle crystalline 3rd harmonic sparkle on celesta
    if (timbre === 'celesta') {
      const glint = ctx.createOscillator();
      const glintGain = ctx.createGain();
      glint.type = 'sine';
      glint.frequency.setValueAtTime(freq * 3, time);
      glintGain.gain.setValueAtTime(0.0001, time);
      glintGain.gain.linearRampToValueAtTime(peak * 0.075, time + 0.006);
      glintGain.gain.exponentialRampToValueAtTime(0.0001, time + 0.22);
      glint.connect(glintGain);
      glintGain.connect(dest);
      glint.start(time);
      glint.stop(time + 0.24);
    }
  }

  private triggerPadChord(
    ctx: AudioContext,
    dest: AudioNode,
    midis: readonly number[],
    time: number,
    dur: number,
    vel: number
  ): void {
    const padFilter = ctx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.setValueAtTime(1150, time);
    padFilter.Q.value = 0.5;

    const padGain = ctx.createGain();
    const perNotePeak = (0.11 * vel) / Math.max(1, Math.sqrt(midis.length));
    const attack = Math.min(0.24, dur * 0.3);
    const endTime = time + dur + 0.32;

    padGain.gain.setValueAtTime(0.0001, time);
    padGain.gain.linearRampToValueAtTime(perNotePeak, time + attack);
    padGain.gain.setValueAtTime(perNotePeak * 0.88, time + dur);
    padGain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    padFilter.connect(padGain);
    padGain.connect(dest);

    for (let i = 0; i < midis.length; i++) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(midiToFreq(midis[i]), time);
      // Slight chorus detune for warm orchestral strings feel
      osc.detune.setValueAtTime(i % 2 === 0 ? -4.5 : 4.5, time);
      osc.connect(padFilter);
      osc.start(time);
      osc.stop(endTime + 0.03);
    }
  }

  private triggerBassVoice(
    ctx: AudioContext,
    dest: AudioNode,
    freq: number,
    time: number,
    dur: number,
    vel: number
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);

    const peak = 0.22 * vel;
    const endTime = time + dur + 0.14;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(peak, time + 0.015);
    gain.gain.exponentialRampToValueAtTime(peak * 0.35, time + dur);
    gain.gain.exponentialRampToValueAtTime(0.0001, endTime);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(endTime + 0.02);
  }

  private triggerSleighBell(ctx: AudioContext, dest: AudioNode, time: number, vel: number): void {
    if (!this.noiseBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(6800, time);
    bp.Q.value = 4.2;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vel, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.068);

    src.connect(bp);
    bp.connect(gain);
    gain.connect(dest);
    src.start(time);
    src.stop(time + 0.075);
  }

  private triggerSoftKick(ctx: AudioContext, dest: AudioNode, time: number, vel: number): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(118, time);
    osc.frequency.exponentialRampToValueAtTime(46, time + 0.09);

    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(vel, time + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);

    osc.connect(gain);
    gain.connect(dest);
    osc.start(time);
    osc.stop(time + 0.13);
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getCurrentScene(): BgmScene {
    return this.currentScene;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute) {
      this.stopBgm();
    } else {
      const ctx = this.initContext();
      if (ctx) {
        ctx
          .resume()
          .then(() => {
            if (!this.muted && this.bgmStarted) {
              this.ensureScheduler();
              this.applyBgmGain(0.28);
            }
          })
          .catch(() => {});
      }
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public playDwellConfirm(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(1046, now + 0.11);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playPop(combo = 1, isBonus = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchBoost = Math.min(1.6, 1 + combo * 0.04);
    const jitter = 0.96 + Math.random() * 0.08;
    const baseFreq = (isBonus ? 580 : 380) * pitchBoost * jitter;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isBonus ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.85, now + 0.09);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);

    if (isBonus) {
      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(baseFreq * 1.5, now + 0.05);
      osc2.frequency.exponentialRampToValueAtTime(baseFreq * 2.2, now + 0.18);
      gain2.gain.setValueAtTime(0.16, now + 0.05);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.05);
      osc2.stop(now + 0.23);
    }
  }

  public playSlide(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.06);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playSlash(combo = 1, overdrive = false): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const mult = Math.min(1.8, 1 + combo * 0.05) * (overdrive ? 1.15 : 1);
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(920 * mult, now);
    osc.frequency.exponentialRampToValueAtTime(280 * mult, now + 0.11);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playBomb(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.28);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  public playOverdrive(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.24);
    });
  }

  public playVictoryFanfare(): void {
    const ctx = this.ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Duck BGM briefly so the celebratory chime fanfare sparkles cleanly
    this.fanfareDuckUntil = now + 1.45;
    this.applyBgmGain(0.08);

    const melody = [
      { f: 659.25, d: 0.12, t: 0 },
      { f: 659.25, d: 0.12, t: 0.14 },
      { f: 659.25, d: 0.22, t: 0.28 },
      { f: 523.25, d: 0.12, t: 0.52 },
      { f: 783.99, d: 0.16, t: 0.66 },
      { f: 1046.5, d: 0.42, t: 0.84 },
    ];
    for (const note of melody) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const start = now + note.t;
      osc.frequency.setValueAtTime(note.f, start);
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + note.d);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + note.d + 0.02);
    }
  }
}

export const soundEngine = new SoundEngine();
