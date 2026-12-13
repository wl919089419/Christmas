import { useEffect, useRef, useState } from 'react';
import type { GamePhase, LeaderboardEntry, RunResult } from '../game/types';
import {
  calculateSlashPoints,
  computeStarRating,
  getSlashDifficultyParams,
  type SlashOrbType,
} from '../game/scoring';
import { visionTracker } from '../vision/cameraTracker';
import { soundEngine } from '../utils/sound';
import { GameHud } from './GameHud';
import { CameraVideoBackdrop } from './CameraVideoBackdrop';
import { InGameLeaderboard } from './InGameLeaderboard';

interface FlyingOrb {
  id: number;
  type: SlashOrbType;
  label: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  rot: number;
  vrot: number;
  age: number;
  sliced: boolean;
  sliceTimer: number;
  hoverPhase: number;
}

interface SlashParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface SlashPopup {
  active: boolean;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const CODE_LABELS = ['LOOP', 'IF', 'AI', 'BOT', '10TH', 'CODE'];
const ROUND_DURATION = 55;
const PARTICLE_POOL = 140;
const POPUP_POOL = 24;

interface NeonCodeSlashGameProps {
  phase: GamePhase;
  runKey: number;
  leaderboard: LeaderboardEntry[];
  cameraReady: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onHome: () => void;
  onComplete: (result: RunResult) => void;
}

/**
 * Upper Elementary (9-12岁) High-Tech AR Game: Neon Code Slash (极客光刃·代码风暴)
 * Features 4 distinct entity movement archetypes, real-time hand laser ribbon,
 * hitstop, trauma screen shake, and 10th Anniversary Overdrive slow-mo gold storm.
 */
export function NeonCodeSlashGame({
  phase,
  runKey,
  leaderboard,
  cameraReady,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onHome,
  onComplete,
}: NeonCodeSlashGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const [hud, setHud] = useState({
    score: 0,
    combo: 0,
    timeLeft: ROUND_DURATION,
    shields: 3,
    overdrivePercent: 0,
    overdriveActive: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let comboTimer = 0;
    let shields = 3;
    let elapsed = 0;
    let spawnAccum = 0.45;
    let overdriveMeter = 0;
    let overdriveTimer = 0;
    let overdriveCount = 0;
    let hitstop = 0;
    let trauma = 0;
    let finished = false;
    let nextOrbId = 1;
    let hudSyncAccum = 0;

    setHud({
      score: 0,
      combo: 0,
      timeLeft: ROUND_DURATION,
      shields: 3,
      overdrivePercent: 0,
      overdriveActive: false,
    });

    const orbs: FlyingOrb[] = [];

    const particles: SlashParticle[] = Array.from({ length: PARTICLE_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 0.5,
      size: 4,
      color: '#00A8E8',
    }));
    let pCursor = 0;

    const popups: SlashPopup[] = Array.from({ length: POPUP_POOL }, () => ({
      active: false,
      x: 0,
      y: 0,
      text: '',
      color: '#FFFFFF',
      life: 0,
    }));
    let popCursor = 0;

    const spawnBurst = (x: number, y: number, color: string, count: number) => {
      for (let i = 0; i < count; i++) {
        const p = particles[pCursor];
        pCursor = (pCursor + 1) % PARTICLE_POOL;
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
        const spd = 110 + Math.random() * 280;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd;
        p.life = 0.4 + Math.random() * 0.35;
        p.maxLife = p.life;
        p.size = 3 + Math.random() * 4.5;
        p.color = color;
      }
    };

    const spawnPopup = (x: number, y: number, text: string, color: string) => {
      const pop = popups[popCursor];
      popCursor = (popCursor + 1) % POPUP_POOL;
      pop.active = true;
      pop.x = x;
      pop.y = y;
      pop.text = text;
      pop.color = color;
      pop.life = 0.85;
    };

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 1.25);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const finishGame = (victory: boolean) => {
      if (finished) return;
      finished = true;
      const selfie = visionTracker.captureVictorySelfie();
      if (victory) {
        soundEngine.playVictoryFanfare();
      } else {
        soundEngine.playBomb();
      }
      onCompleteRef.current({
        gameId: 'slash',
        score: Math.max(0, Math.round(score)),
        victory,
        stars: computeStarRating('slash', score),
        primaryMetricLabel: '最高连切',
        primaryMetricValue: `${maxCombo} 连切`,
        secondaryMetricLabel: '超频狂潮',
        secondaryMetricValue: `${overdriveCount} 次`,
        elapsedSeconds: Math.round(elapsed),
        selfieDataUrl: selfie,
      });
    };

    const spawnWave = () => {
      const diff = getSlashDifficultyParams(elapsed);
      const count = overdriveTimer > 0 ? diff.waveCount + 1 : diff.waveCount;
      let bombsInWave = 0;

      for (let i = 0; i < count; i++) {
        const roll = Math.random();
        let type: SlashOrbType = 'codeChip';
        if (overdriveTimer <= 0 && roll < diff.bombChance && bombsInWave < 1) {
          type = 'virusBomb';
          bombsInWave++;
        } else if (roll < diff.bombChance + 0.22 || overdriveTimer > 0) {
          type = Math.random() < 0.45 ? 'xmasStar' : 'codeChip';
        } else if (roll < diff.bombChance + 0.45) {
          type = 'giftDrone';
        }

        const playW = width >= 1024 ? width - 296 : width;
        const speedScale = diff.speedMultiplier;
        if (type === 'xmasStar') {
          // Archetype 2: Fast horizontal sine-wave cruiser
          const fromLeft = Math.random() < 0.5;
          orbs.push({
            id: nextOrbId++,
            type,
            label: '10TH',
            x: fromLeft ? -48 : playW + 48,
            y: height * (0.24 + Math.random() * 0.4),
            vx: (fromLeft ? 1 : -1) * (250 + Math.random() * 110) * speedScale,
            vy: 0,
            radius: 38,
            rot: 0,
            vrot: 2.6,
            age: 0,
            sliced: false,
            sliceTimer: 0,
            hoverPhase: Math.random() * Math.PI * 2,
          });
        } else if (type === 'giftDrone') {
          // Archetype 3: Launch -> Mid-air hover -> Diagonal dash
          const startX = playW * (0.16 + Math.random() * 0.68);
          orbs.push({
            id: nextOrbId++,
            type,
            label: 'GIFT',
            x: startX,
            y: height + 44,
            vx: (playW * 0.5 - startX) * 0.45,
            vy: -(height * 0.78 + Math.random() * 110) * speedScale,
            radius: 40,
            rot: 0,
            vrot: 1.4,
            age: 0,
            sliced: false,
            sliceTimer: 0,
            hoverPhase: 0,
          });
        } else {
          // Archetype 1 (codeChip) & Archetype 4 (virusBomb): Parabolic gravity arc
          const startX = playW * (0.14 + Math.random() * 0.72);
          const dirToCenter = startX < playW * 0.5 ? 1 : -1;
          orbs.push({
            id: nextOrbId++,
            type,
            label:
              type === 'virusBomb'
                ? 'BUG'
                : CODE_LABELS[Math.floor(Math.random() * CODE_LABELS.length)],
            x: startX,
            y: height + 48,
            vx: dirToCenter * (60 + Math.random() * 145) * speedScale,
            vy: -(height * 0.92 + Math.random() * 140) * speedScale,
            radius: type === 'virusBomb' ? 37 : 40,
            rot: Math.random() * Math.PI,
            vrot: (Math.random() - 0.5) * 3.5,
            age: 0,
            sliced: false,
            sliceTimer: 0,
            hoverPhase: 0,
          });
        }
      }
    };

    const sliceOrb = (orb: FlyingOrb) => {
      if (orb.sliced) return;
      orb.sliced = true;
      orb.sliceTimer = 0.28;

      if (orb.type === 'virusBomb') {
        combo = 0;
        comboTimer = 0;
        shields = Math.max(0, shields - 1);
        score = Math.max(0, score + calculateSlashPoints('virusBomb', 0, false));
        hitstop = 0.075;
        trauma = Math.min(1, trauma + 0.72);
        soundEngine.playBomb();
        spawnBurst(orb.x, orb.y, '#EF3E4A', 28);
        spawnPopup(orb.x, orb.y - 20, '病毒警报! 护盾 -1', '#FB7185');
        setHud({
          score: Math.round(score),
          combo,
          timeLeft: Math.max(0, Math.ceil(ROUND_DURATION - elapsed)),
          shields,
          overdrivePercent: Math.round(overdriveMeter),
          overdriveActive: overdriveTimer > 0,
        });
        if (shields <= 0) {
          setTimeout(() => finishGame(false), 450);
        }
      } else {
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        comboTimer = 1.6;
        const activeOverdrive = overdriveTimer > 0;
        const pts = calculateSlashPoints(orb.type, combo, activeOverdrive);
        score += pts;

        if (!activeOverdrive) {
          const charge = orb.type === 'xmasStar' ? 28 : orb.type === 'giftDrone' ? 16 : 11;
          overdriveMeter = Math.min(100, overdriveMeter + charge);
          if (overdriveMeter >= 100) {
            overdriveTimer = 6.0;
            overdriveCount++;
            soundEngine.playOverdrive();
            spawnPopup(width * 0.5, height * 0.34, '10周年超频狂潮 2×!', '#FDE047');
          }
        }

        const isStar = orb.type === 'xmasStar';
        hitstop = isStar ? 0.04 : 0.018;
        trauma = Math.min(1, trauma + (isStar ? 0.28 : 0.12));
        soundEngine.playSlash(combo, activeOverdrive);

        const burstColor =
          orb.type === 'xmasStar'
            ? '#FBBF24'
            : orb.type === 'giftDrone'
            ? '#10B981'
            : '#00A8E8';
        spawnBurst(orb.x, orb.y, burstColor, isStar ? 24 : 16);
        spawnPopup(
          orb.x,
          orb.y - 18,
          combo >= 3 ? `+${pts} ${combo}连切!` : `+${pts}`,
          activeOverdrive || isStar ? '#FDE047' : '#7DD3FC'
        );
      }
    };

    // Keyboard Space shockwave pulse for accessibility (slices nearby safe chips)
    const handleKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing' || finished) return;
      if (e.code === 'Space') {
        e.preventDefault();
        for (const orb of orbs) {
          if (!orb.sliced && orb.type !== 'virusBomb' && orb.y > 80 && orb.y < height - 40) {
            sliceOrb(orb);
            break;
          }
        }
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing' || finished) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      for (const orb of orbs) {
        if (!orb.sliced && Math.hypot(px - orb.x, py - orb.y) <= orb.radius * 1.35) {
          sliceOrb(orb);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    canvas.addEventListener('pointerdown', handlePointerDown);

    const drawOrb = (orb: FlyingOrb, nowSec: number) => {
      ctx.save();
      ctx.translate(orb.x, orb.y);
      ctx.rotate(orb.rot);
      if (orb.sliced) {
        const s = 1 + (0.28 - orb.sliceTimer) * 1.5;
        ctx.scale(s, s);
        ctx.globalAlpha = Math.max(0, orb.sliceTimer / 0.28);
      }

      const r = orb.radius;
      if (orb.type === 'codeChip') {
        // Glowing octagonal cyan robotics code chip
        ctx.fillStyle = '#082040';
        ctx.strokeStyle = '#00A8E8';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const ang = (i * Math.PI) / 3;
          const px = Math.cos(ang) * r;
          const py = Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.rotate(-orb.rot);
        ctx.fillStyle = '#E0F2FE';
        ctx.font = '800 16px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(orb.label, 0, 1);
      } else if (orb.type === 'xmasStar') {
        // Golden 10th Anniversary Christmas Star
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const rad = i % 2 === 0 ? r * 1.12 : r * 0.52;
          const ang = (i * Math.PI) / 5 - Math.PI / 2;
          const px = Math.cos(ang) * rad;
          const py = Math.sin(ang) * rad;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.rotate(-orb.rot);
        ctx.fillStyle = '#78350F';
        ctx.font = '900 14px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('10★', 0, 1);
      } else if (orb.type === 'giftDrone') {
        // Emerald & Crimson Holiday Gift Drone
        ctx.fillStyle = '#059669';
        ctx.strokeStyle = '#6EE7B7';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-r * 0.78, -r * 0.78, r * 1.56, r * 1.56, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#EF3E4A';
        ctx.fillRect(-r * 0.16, -r * 0.78, r * 0.32, r * 1.56);
        ctx.fillRect(-r * 0.78, -r * 0.16, r * 1.56, r * 0.32);

        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 12, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Crimson Virus Firewall Bomb (clear danger telegraph)
        const pulse = 1 + Math.sin(nowSec * 18) * 0.08;
        ctx.scale(pulse, pulse);

        // Outer dashed danger ring
        ctx.strokeStyle = 'rgba(239, 62, 74, 0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#3B0814';
        ctx.strokeStyle = '#EF3E4A';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.rotate(-orb.rot);
        ctx.fillStyle = '#FDA4AF';
        ctx.font = '900 18px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('BUG!', 0, 1);
      }

      ctx.restore();
    };

    let rafId = 0;
    let lastTs = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      const nowSec = now / 1000;

      const isPlaying = phaseRef.current === 'playing' && !finished;
      let timeScale = overdriveTimer > 0 ? 0.68 : 1;
      if (hitstop > 0) {
        hitstop = Math.max(0, hitstop - rawDt);
        timeScale = 0;
      }
      const simDt = isPlaying ? rawDt * timeScale : 0;
      trauma = Math.max(0, trauma - rawDt * 2.2);

      if (isPlaying && timeScale > 0) {
        elapsed += rawDt;
        if (elapsed >= ROUND_DURATION) {
          finishGame(true);
        } else {
          if (overdriveTimer > 0) {
            overdriveTimer = Math.max(0, overdriveTimer - rawDt);
            overdriveMeter = (overdriveTimer / 6.0) * 100;
          }

          if (comboTimer > 0) {
            comboTimer = Math.max(0, comboTimer - rawDt);
            if (comboTimer === 0) combo = 0;
          }

          const diff = getSlashDifficultyParams(elapsed);
          spawnAccum -= simDt;
          if (spawnAccum <= 0) {
            spawnWave();
            spawnAccum = overdriveTimer > 0 ? 0.62 : diff.spawnIntervalSec;
          }

          // Update orb physics per archetype
          const gravity = height * 0.86;
          for (let i = orbs.length - 1; i >= 0; i--) {
            const orb = orbs[i];
            orb.age += simDt;
            orb.rot += orb.vrot * simDt;

            if (orb.sliced) {
              orb.sliceTimer -= rawDt;
              if (orb.sliceTimer <= 0) orbs.splice(i, 1);
              continue;
            }

            if (orb.type === 'xmasStar') {
              orb.x += orb.vx * simDt;
              orb.y += Math.sin(orb.age * 5 + orb.hoverPhase) * 140 * simDt;
            } else if (orb.type === 'giftDrone') {
              if (orb.age < 0.75) {
                orb.x += orb.vx * simDt;
                orb.y += orb.vy * simDt;
                orb.vy += gravity * 0.75 * simDt;
              } else if (orb.age < 1.35) {
                // Brief hover lock in mid-air
                orb.x += Math.sin(orb.age * 10) * 28 * simDt;
              } else {
                orb.x += (orb.vx >= 0 ? 1 : -1) * 320 * simDt;
                orb.y += 280 * simDt;
              }
            } else {
              orb.x += orb.vx * simDt;
              orb.y += orb.vy * simDt;
              orb.vy += gravity * simDt;
            }

            if (orb.y > height + 110 || orb.x < -140 || orb.x > width + 140) {
              orbs.splice(i, 1);
            }
          }

          // Blade collision detection against hand/pointer trail AND camera motion energy
          const snap = visionTracker.getSnapshot();
          const trail = snap.trail;
          const isFastSlash = snap.speed > 0.08 || snap.mode === 'camera';

          for (const orb of orbs) {
            if (orb.sliced) continue;
            let hit = false;

            // Check segment distance along recent blade trail
            if (isFastSlash && trail.length >= 2) {
              const last = trail[trail.length - 1];
              const prev = trail[trail.length - 2];
              const ax = prev.x * width;
              const ay = prev.y * height;
              const bx = last.x * width;
              const by = last.y * height;
              const abx = bx - ax;
              const aby = by - ay;
              const lenSq = abx * abx + aby * aby;
              if (lenSq > 9) {
                const t = Math.max(
                  0,
                  Math.min(1, ((orb.x - ax) * abx + (orb.y - ay) * aby) / lenSq)
                );
                const cx = ax + abx * t;
                const cy = ay + aby * t;
                if (Math.hypot(orb.x - cx, orb.y - cy) <= orb.radius + 18) {
                  hit = true;
                }
              }
            }

            // Direct dual-hand AI landmark slash check (zero head interference!)
            if (!hit && snap.mode === 'camera' && snap.cameraReady && snap.handEngineStatus === 'ready') {
              for (const h of snap.hands) {
                const hx = h.x * width;
                const hy = h.y * height;
                if (Math.hypot(orb.x - hx, orb.y - hy) <= orb.radius + 26) {
                  hit = true;
                  break;
                }
              }
            }

            // Fallback motion energy check when running without AI landmarks
            if (!hit && snap.mode === 'camera' && snap.cameraReady && snap.handEngineStatus !== 'ready') {
              const nx = Math.max(0, (orb.x - orb.radius) / width);
              const ny = Math.max(0, (orb.y - orb.radius) / height);
              const nw = Math.min(1 - nx, (orb.radius * 2) / width);
              const nh = Math.min(1 - ny, (orb.radius * 2) / height);
              if (visionTracker.getRegionEnergy(nx, ny, nw, nh) > 0.34) {
                hit = true;
              }
            }

            if (hit) sliceOrb(orb);
          }

          hudSyncAccum += rawDt;
          if (hudSyncAccum >= 0.16) {
            hudSyncAccum = 0;
            setHud({
              score: Math.round(score),
              combo,
              timeLeft: Math.max(0, Math.ceil(ROUND_DURATION - elapsed)),
              shields,
              overdrivePercent: Math.round(overdriveMeter),
              overdriveActive: overdriveTimer > 0,
            });
          }
        }
      }

      // Update pooled particles & popups
      for (let i = 0; i < PARTICLE_POOL; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life -= rawDt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        p.x += p.vx * rawDt;
        p.y += p.vy * rawDt;
        p.vy += 320 * rawDt;
      }

      for (let i = 0; i < POPUP_POOL; i++) {
        const pop = popups[i];
        if (!pop.active) continue;
        pop.life -= rawDt;
        if (pop.life <= 0) {
          pop.active = false;
          continue;
        }
        pop.y -= 62 * rawDt;
      }

      // Render arena (GPU CameraVideoBackdrop renders behind this transparent canvas)
      ctx.clearRect(0, 0, width, height);

      // Overdrive golden screen rim vignette
      if (overdriveTimer > 0) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, width - 10, height - 10);
      }

      const shakeAmt = trauma * trauma * 13;
      ctx.save();
      if (shakeAmt > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * 2 * shakeAmt,
          (Math.random() - 0.5) * 2 * shakeAmt
        );
      }

      // Draw all orbs
      for (const orb of orbs) {
        drawOrb(orb, nowSec);
      }

      // Draw Neon Laser Blade Trail
      const trail = visionTracker.getSnapshot().trail;
      if (trail.length >= 2) {
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trail.length; i++) {
          const frac = i / trail.length;
          const p0 = trail[i - 1];
          const p1 = trail[i];
          ctx.strokeStyle =
            overdriveTimer > 0
              ? `rgba(251, 191, 36, ${frac * 0.95})`
              : `rgba(0, 168, 232, ${frac * 0.95})`;
          ctx.lineWidth = 3 + frac * 11;
          ctx.beginPath();
          ctx.moveTo(p0.x * width, p0.y * height);
          ctx.lineTo(p1.x * width, p1.y * height);
          ctx.stroke();

          // White core highlight
          ctx.strokeStyle = `rgba(255, 255, 255, ${frac * 0.8})`;
          ctx.lineWidth = 1.5 + frac * 3.5;
          ctx.stroke();
        }
      }

      // Draw pooled particles
      for (let i = 0; i < PARTICLE_POOL; i++) {
        const p = particles[i];
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Draw popups
      for (let i = 0; i < POPUP_POOL; i++) {
        const pop = popups[i];
        if (!pop.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life * 1.5);
        ctx.font = '900 22px "Noto Sans SC", Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.lineWidth = 5;
        ctx.strokeStyle = 'rgba(6, 14, 30, 0.92)';
        ctx.strokeText(pop.text, pop.x, pop.y);
        ctx.fillStyle = pop.color;
        ctx.fillText(pop.text, pop.x, pop.y);
        ctx.restore();
      }

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', handleKeyDown);
      canvas.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [runKey]);

  return (
    <div className="relative w-full h-full overflow-hidden" data-testid="slash-game-arena">
      <CameraVideoBackdrop visible={cameraReady} opacity={0.35} />

      <GameHud
        gameTitle="极客光刃代码风暴"
        ageTier="小学高龄 · 9-12岁"
        score={hud.score}
        secondaryLabel="连切"
        secondaryValue={`${hud.combo}×`}
        timerText={`${hud.timeLeft}s`}
        shields={hud.shields}
        maxShields={3}
        overdrivePercent={hud.overdrivePercent}
        overdriveActive={hud.overdriveActive}
        muted={muted}
        onToggleMute={onToggleMute}
        onPause={onPause}
        onRestart={onRestart}
        onHome={onHome}
      />

      <canvas
        ref={canvasRef}
        data-testid="slash-canvas"
        className="block w-full h-full cursor-crosshair"
      />

      {/* Right-Side Live Game Leaderboard */}
      <div className="fixed right-5 top-22 bottom-12 w-[268px] z-20 hidden lg:flex flex-col pointer-events-auto">
        <InGameLeaderboard
          gameId="slash"
          entries={leaderboard}
          currentScore={hud.score}
          maxRows={6}
          className="h-full"
        />
      </div>

      <div className="fixed bottom-3 left-0 right-0 lg:right-[296px] pointer-events-none flex justify-center z-20">
        <p className="text-xs sm:text-sm font-medium text-slate-300/90 px-4 py-1 rounded-full bg-[#060E1E]/75">
          快速挥手或划动屏幕切碎代码芯片与十周年金星 · 蓄满能量触发 2× 超频狂潮 · 躲避红色 BUG 病毒
        </p>
      </div>
    </div>
  );
}
