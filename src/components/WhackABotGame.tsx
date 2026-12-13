import { useEffect, useRef, useState } from 'react';
import type { GamePhase, LeaderboardEntry, RunResult } from '../game/types';
import {
  calculateWhackPoints,
  computeStarRating,
  getWhackDifficultyParams,
  type WhackTargetType,
} from '../game/scoring';
import { visionTracker } from '../vision/cameraTracker';
import { soundEngine } from '../utils/sound';
import { GameHud } from './GameHud';
import { CameraVideoBackdrop } from './CameraVideoBackdrop';
import { InGameLeaderboard } from './InGameLeaderboard';

interface PodState {
  id: number;
  state: 'idle' | 'rising' | 'up' | 'hit' | 'leaving';
  type: WhackTargetType;
  progress: number; // 0..1 emergence
  stayTimer: number;
  maxStay: number;
  hitTimer: number;
  flashTimer: number;
  energyCharge: number; // 0..1 camera motion energy
  cooldown: number;
}

interface Particle {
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

interface FloatingPopup {
  active: boolean;
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const ROUND_DURATION = 45;
const PARTICLE_POOL = 110;
const POPUP_POOL = 20;

interface WhackABotGameProps {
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

export function WhackABotGame({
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
}: WhackABotGameProps) {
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
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Reset simulation state for this runKey
    let score = 0;
    let combo = 0;
    let maxCombo = 0;
    let hits = 0;
    let spawnedFriendly = 0;
    let shields = 3;
    let elapsed = 0;
    let spawnAccum = 0.12;
    let hitstop = 0;
    let trauma = 0;
    let finished = false;
    let hudSyncAccum = 0;

    setHud({ score: 0, combo: 0, timeLeft: ROUND_DURATION, shields: 3 });

    const pods: PodState[] = Array.from({ length: 9 }, (_, i) => ({
      id: i,
      state: 'idle',
      type: 'santaBot',
      progress: 0,
      stayTimer: 0,
      maxStay: 2.0,
      hitTimer: 0,
      flashTimer: 0,
      energyCharge: 0,
      cooldown: 0,
    }));

    const particles: Particle[] = Array.from({ length: PARTICLE_POOL }, () => ({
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

    const popups: FloatingPopup[] = Array.from({ length: POPUP_POOL }, () => ({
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
        const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const spd = 90 + Math.random() * 240;
        p.active = true;
        p.x = x;
        p.y = y;
        p.vx = Math.cos(ang) * spd;
        p.vy = Math.sin(ang) * spd - 60;
        p.life = 0.45 + Math.random() * 0.35;
        p.maxLife = p.life;
        p.size = 3.5 + Math.random() * 4.5;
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

    const getPodRect = (idx: number) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const topPad = Math.max(96, height * 0.14);
      const bottomPad = Math.max(44, height * 0.065);
      const rightReserve = width >= 1024 ? 296 : 0;
      const playW = width - rightReserve;
      const usableH = height - topPad - bottomPad;
      const usableW = Math.min(playW - 56, usableH * 1.45);
      const startX = (playW - usableW) / 2;
      const cellW = usableW / 3;
      const cellH = usableH / 3;
      const cx = startX + col * cellW + cellW / 2;
      const cy = topPad + row * cellH + cellH / 2;
      const radius = Math.min(cellW, cellH) * 0.36;
      return { cx, cy, radius, cellW, cellH };
    };

    const finishGame = (victory: boolean) => {
      if (finished) return;
      finished = true;
      const accuracy =
        spawnedFriendly > 0 ? Math.min(100, Math.round((hits / spawnedFriendly) * 100)) : 100;
      const selfie = visionTracker.captureVictorySelfie();
      if (victory) {
        soundEngine.playVictoryFanfare();
      } else {
        soundEngine.playBomb();
      }
      onCompleteRef.current({
        gameId: 'whack',
        score: Math.max(0, Math.round(score)),
        victory,
        stars: computeStarRating('whack', score),
        primaryMetricLabel: '最高连击',
        primaryMetricValue: `${maxCombo} 连击`,
        secondaryMetricLabel: '拍打命中率',
        secondaryMetricValue: `${accuracy}%`,
        elapsedSeconds: Math.round(elapsed),
        selfieDataUrl: selfie,
      });
    };

    const triggerHitPod = (pod: PodState) => {
      if (pod.state !== 'rising' && pod.state !== 'up') return;
      const { cx, cy } = getPodRect(pod.id);
      pod.state = 'hit';
      pod.hitTimer = 0.32;
      pod.flashTimer = 0.08;
      pod.energyCharge = 0;

      if (pod.type === 'glitchBomb') {
        combo = 0;
        shields = Math.max(0, shields - 1);
        score = Math.max(0, score + calculateWhackPoints('glitchBomb', 0));
        hitstop = 0.065;
        trauma = Math.min(1, trauma + 0.65);
        soundEngine.playBomb();
        spawnBurst(cx, cy - 18, '#EF3E4A', 22);
        spawnPopup(cx, cy - 35, '警报! 护盾 -1', '#FB7185');
        setHud({
          score: Math.round(score),
          combo,
          timeLeft: Math.max(0, Math.ceil(ROUND_DURATION - elapsed)),
          shields,
        });
        if (shields <= 0) {
          setTimeout(() => finishGame(false), 450);
        }
      } else {
        combo++;
        if (combo > maxCombo) maxCombo = combo;
        hits++;
        const pts = calculateWhackPoints(pod.type, combo);
        score += pts;
        const isBonus = pod.type === 'goldGift';
        hitstop = isBonus ? 0.045 : 0.02;
        trauma = Math.min(1, trauma + (isBonus ? 0.3 : 0.14));
        soundEngine.playPop(combo, isBonus);
        const burstColor =
          pod.type === 'goldGift'
            ? '#FBBF24'
            : pod.type === 'snowBot'
            ? '#7DD3FC'
            : '#00A8E8';
        spawnBurst(cx, cy - 20, burstColor, isBonus ? 24 : 14);
        const tag =
          pod.type === 'goldGift'
            ? `+${pts} 十周年礼盒!`
            : combo >= 4
            ? `+${pts} ${combo}连击!`
            : `+${pts}`;
        spawnPopup(cx, cy - 36, tag, isBonus ? '#FDE047' : '#7DD3FC');
        setHud({
          score: Math.round(score),
          combo,
          timeLeft: Math.max(0, Math.ceil(ROUND_DURATION - elapsed)),
          shields,
        });
      }
    };

    const handleCanvasPointer = (e: PointerEvent) => {
      if (phaseRef.current !== 'playing' || finished) return;
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      for (const pod of pods) {
        const { cx, cy, radius } = getPodRect(pod.id);
        if (Math.hypot(x - cx, y - cy) <= radius * 1.15) {
          triggerHitPod(pod);
          break;
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (phaseRef.current !== 'playing' || finished) return;
      if (e.key >= '1' && e.key <= '9') {
        const idx = Number(e.key) - 1;
        if (pods[idx]) triggerHitPod(pods[idx]);
      }
    };

    canvas.addEventListener('pointerdown', handleCanvasPointer);
    window.addEventListener('keydown', handleKeyDown);

    const spawnOnePod = () => {
      const params = getWhackDifficultyParams(elapsed, ROUND_DURATION);
      const activeCount = pods.filter((p) => p.state !== 'idle').length;
      if (activeCount >= params.maxActive) return;

      const available = pods.filter((p) => p.state === 'idle' && p.cooldown <= 0);
      if (available.length === 0) return;

      const chosen = available[Math.floor(Math.random() * available.length)];
      const roll = Math.random();
      let type: WhackTargetType = 'santaBot';
      if (roll < params.bombChance) {
        type = 'glitchBomb';
      } else if (roll < params.bombChance + 0.2) {
        type = 'goldGift';
      } else if (roll < params.bombChance + 0.45) {
        type = 'snowBot';
      }

      if (type !== 'glitchBomb') spawnedFriendly++;

      chosen.state = 'rising';
      chosen.type = type;
      chosen.progress = 0;
      chosen.maxStay =
        type === 'snowBot'
          ? params.stayDurationSec * 0.78
          : type === 'goldGift'
          ? params.stayDurationSec * 0.88
          : params.stayDurationSec;
      chosen.stayTimer = chosen.maxStay;
      chosen.energyCharge = 0;
      chosen.flashTimer = 0;
    };

    const drawPodCharacter = (
      cx: number,
      cy: number,
      r: number,
      pod: PodState,
      nowSec: number
    ) => {
      const popOffset = (1 - pod.progress) * r * 1.05;
      const bounce = pod.state === 'hit' ? Math.sin(pod.hitTimer * 28) * 6 : 0;
      const scaleX = pod.state === 'hit' ? 1.24 : 1;
      const scaleY = pod.state === 'hit' ? 0.72 : 1;

      ctx.save();
      // Clip to top opening of the cyber chimney pod
      ctx.beginPath();
      ctx.rect(cx - r * 1.25, cy - r * 1.45, r * 2.5, r * 1.6);
      ctx.clip();

      ctx.translate(cx, cy - r * 0.05 + popOffset + bounce);
      ctx.scale(scaleX, scaleY);

      if (pod.type === 'santaBot') {
        // Cute Makcoo white/cyan bot wearing a Santa hat
        ctx.fillStyle = '#F8FAFC';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-r * 0.56, -r * 0.55, r * 1.12, r * 0.96, r * 0.28);
        ctx.fill();
        ctx.stroke();

        // Visor screen
        ctx.fillStyle = '#081832';
        ctx.beginPath();
        ctx.roundRect(-r * 0.42, -r * 0.36, r * 0.84, r * 0.44, r * 0.14);
        ctx.fill();

        // Happy glowing eyes
        ctx.fillStyle = '#38BDF8';
        ctx.beginPath();
        ctx.arc(-r * 0.18, -r * 0.15, r * 0.09, 0, Math.PI * 2);
        ctx.arc(r * 0.18, -r * 0.15, r * 0.09, 0, Math.PI * 2);
        ctx.fill();

        // Smile
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, -r * 0.08, r * 0.11, 0.2, Math.PI - 0.2);
        ctx.stroke();

        // Festive Santa Hat
        ctx.fillStyle = '#EF3E4A';
        ctx.beginPath();
        ctx.moveTo(-r * 0.52, -r * 0.52);
        ctx.quadraticCurveTo(0, -r * 1.28, r * 0.62, -r * 0.62);
        ctx.lineTo(r * 0.52, -r * 0.52);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // White hat trim & pom-pom
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(-r * 0.58, -r * 0.62, r * 1.16, r * 0.2, r * 0.1);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(r * 0.62, -r * 0.62, r * 0.14, 0, Math.PI * 2);
        ctx.fill();
      } else if (pod.type === 'goldGift') {
        // 10th Anniversary Golden Gift Box
        ctx.fillStyle = '#F59E0B';
        ctx.strokeStyle = '#78350F';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-r * 0.55, -r * 0.55, r * 1.1, r * 0.95, r * 0.16);
        ctx.fill();
        ctx.stroke();

        // Crimson holiday ribbons
        ctx.fillStyle = '#EF3E4A';
        ctx.fillRect(-r * 0.12, -r * 0.55, r * 0.24, r * 0.95);
        ctx.fillRect(-r * 0.55, -r * 0.18, r * 1.1, r * 0.22);

        // Golden "10" badge
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.arc(0, -r * 0.08, r * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#B91C1C';
        ctx.font = `900 ${Math.round(r * 0.34)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('10', 0, -r * 0.06);

        // Ribbon bow on top
        ctx.strokeStyle = '#EF3E4A';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, -r * 0.68, r * 0.22, r * 0.13, -0.3, 0, Math.PI * 2);
        ctx.ellipse(r * 0.2, -r * 0.68, r * 0.22, r * 0.13, 0.3, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pod.type === 'snowBot') {
        // Speedy Frost Snow-Bot
        ctx.fillStyle = '#E0F2FE';
        ctx.strokeStyle = '#0369A1';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, -r * 0.16, r * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Cyan headphones + visor
        ctx.fillStyle = '#00A8E8';
        ctx.beginPath();
        ctx.roundRect(-r * 0.62, -r * 0.32, r * 0.16, r * 0.32, 6);
        ctx.roundRect(r * 0.46, -r * 0.32, r * 0.16, r * 0.32, 6);
        ctx.fill();

        // Bright eyes + carrot cyber-nose
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(-r * 0.16, -r * 0.24, r * 0.075, 0, Math.PI * 2);
        ctx.arc(r * 0.16, -r * 0.24, r * 0.075, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.14);
        ctx.lineTo(r * 0.22, -r * 0.08);
        ctx.lineTo(0, -r * 0.02);
        ctx.closePath();
        ctx.fill();
      } else {
        // Glitch Frost Bomb (telegraphed red hazard!)
        const pulse = 1 + Math.sin(nowSec * 16) * 0.07;
        ctx.scale(pulse, pulse);

        ctx.fillStyle = '#3B0A16';
        ctx.strokeStyle = '#EF3E4A';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, -r * 0.14, r * 0.48, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Warning spikes
        for (let s = 0; s < 8; s++) {
          const ang = (s * Math.PI) / 4 + nowSec * 1.8;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r * 0.46, -r * 0.14 + Math.sin(ang) * r * 0.46);
          ctx.lineTo(Math.cos(ang) * r * 0.62, -r * 0.14 + Math.sin(ang) * r * 0.62);
          ctx.stroke();
        }

        // Exclamation mark warning
        ctx.fillStyle = '#FDA4AF';
        ctx.font = `900 ${Math.round(r * 0.5)}px Outfit, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('!', 0, -r * 0.12);
      }

      if (pod.flashTimer > 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath();
        ctx.arc(0, -r * 0.16, r * 0.62, 0, Math.PI * 2);
        ctx.fill();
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
      let simDt = isPlaying ? rawDt : 0;

      if (hitstop > 0) {
        hitstop = Math.max(0, hitstop - rawDt);
        simDt = 0;
      }
      trauma = Math.max(0, trauma - rawDt * 2.1);

      if (simDt > 0) {
        elapsed += simDt;
        if (elapsed >= ROUND_DURATION) {
          finishGame(true);
        } else {
          const diff = getWhackDifficultyParams(elapsed, ROUND_DURATION);
          spawnAccum -= simDt;
          if (spawnAccum <= 0) {
            spawnOnePod();
            spawnAccum = diff.spawnIntervalSec * (0.85 + Math.random() * 0.3);
          }

          const snap = visionTracker.getSnapshot();
          for (const pod of pods) {
            pod.cooldown = Math.max(0, pod.cooldown - simDt);
            pod.flashTimer = Math.max(0, pod.flashTimer - rawDt);

            if (pod.state === 'rising') {
              pod.progress = Math.min(1, pod.progress + simDt * 5.2);
              if (pod.progress >= 1) pod.state = 'up';
            } else if (pod.state === 'up') {
              pod.stayTimer -= simDt;
              if (pod.stayTimer <= 0) {
                pod.state = 'leaving';
                if (pod.type !== 'glitchBomb') combo = 0;
              }
            } else if (pod.state === 'leaving') {
              pod.progress = Math.max(0, pod.progress - simDt * 4.5);
              if (pod.progress <= 0) {
                pod.state = 'idle';
                pod.cooldown = 0.4;
              }
            } else if (pod.state === 'hit') {
              pod.hitTimer -= rawDt;
              pod.progress = Math.max(0, pod.progress - rawDt * 2.2);
              if (pod.hitTimer <= 0) {
                pod.state = 'idle';
                pod.cooldown = 0.45;
              }
            }

            // AI Hand-landmark direct touch + motion energy detection (ignores head completely!)
            if (pod.state === 'rising' || pod.state === 'up') {
              const { cx, cy, radius } = getPodRect(pod.id);
              let directHandHit = false;
              if (snap.mode === 'camera' && snap.cameraReady && snap.handEngineStatus === 'ready') {
                for (const h of snap.hands) {
                  const hx = h.x * width;
                  const hy = h.y * height;
                  if (Math.hypot(hx - cx, hy - cy) <= radius * 1.18) {
                    directHandHit = true;
                    break;
                  }
                }
              }

              if (directHandHit) {
                pod.energyCharge = Math.min(1, pod.energyCharge + simDt * 12);
                if (pod.energyCharge >= 0.35) {
                  triggerHitPod(pod);
                }
              } else {
                const nx = Math.max(0, (cx - radius) / width);
                const ny = Math.max(0, (cy - radius) / height);
                const nw = Math.min(1 - nx, (radius * 2) / width);
                const nh = Math.min(1 - ny, (radius * 2) / height);

                const regionEnergy = visionTracker.getRegionEnergy(nx, ny, nw, nh);
                const threshold = snap.mode === 'camera' ? 0.28 : 0.42;
                if (regionEnergy >= threshold) {
                  pod.energyCharge = Math.min(1, pod.energyCharge + simDt * 6.5);
                  if (pod.energyCharge >= 0.45) {
                    triggerHitPod(pod);
                  }
                } else {
                  pod.energyCharge = Math.max(0, pod.energyCharge - simDt * 3.5);
                }
              }
            } else {
              pod.energyCharge = 0;
            }
          }

          hudSyncAccum += simDt;
          if (hudSyncAccum >= 0.2) {
            hudSyncAccum = 0;
            setHud({
              score: Math.round(score),
              combo,
              timeLeft: Math.max(0, Math.ceil(ROUND_DURATION - elapsed)),
              shields,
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
        p.vy += 420 * rawDt;
      }

      for (let i = 0; i < POPUP_POOL; i++) {
        const pop = popups[i];
        if (!pop.active) continue;
        pop.life -= rawDt;
        if (pop.life <= 0) {
          pop.active = false;
          continue;
        }
        pop.y -= 58 * rawDt;
      }

      // Render stage (GPU CameraVideoBackdrop sits smoothly behind this transparent canvas)
      ctx.clearRect(0, 0, width, height);

      // Apply decaying trauma screen shake
      const shakeAmt = trauma * trauma * 12;
      ctx.save();
      if (shakeAmt > 0.2) {
        ctx.translate(
          (Math.random() - 0.5) * 2 * shakeAmt,
          (Math.random() - 0.5) * 2 * shakeAmt
        );
      }

      // Render 9 cyber-chimney pods with 3D glowing pedestals
      for (const pod of pods) {
        const { cx, cy, radius } = getPodRect(pod.id);

        const isDanger = pod.type === 'glitchBomb' && pod.state !== 'idle';
        const isGold = pod.type === 'goldGift' && pod.state !== 'idle';
        const ringColor = isDanger
          ? 'rgba(239, 62, 74, 0.9)'
          : isGold || pod.energyCharge > 0.08
          ? 'rgba(251, 191, 36, 0.95)'
          : 'rgba(0, 168, 232, 0.72)';

        // 3D pedestal base skirt for stronger spatial presence
        ctx.fillStyle = 'rgba(8, 20, 44, 0.94)';
        ctx.beginPath();
        ctx.moveTo(cx - radius * 1.0, cy + radius * 0.24);
        ctx.lineTo(cx - radius * 0.9, cy + radius * 0.56);
        ctx.ellipse(cx, cy + radius * 0.56, radius * 0.9, radius * 0.32, 0, Math.PI, 0, true);
        ctx.lineTo(cx + radius * 1.0, cy + radius * 0.24);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Outer cyber platform ellipse
        ctx.fillStyle = 'rgba(12, 26, 54, 0.95)';
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = pod.energyCharge > 0.08 || isGold ? 4 : 2.5;
        ctx.beginPath();
        ctx.ellipse(cx, cy + radius * 0.24, radius * 1.02, radius * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Dark pod interior socket
        ctx.fillStyle = '#030814';
        ctx.beginPath();
        ctx.ellipse(cx, cy + radius * 0.16, radius * 0.78, radius * 0.28, 0, 0, Math.PI * 2);
        ctx.fill();

        // Festive snow accents on the left/right edges of the pod rim
        ctx.fillStyle = 'rgba(224, 242, 254, 0.65)';
        ctx.beginPath();
        ctx.ellipse(cx - radius * 0.84, cy + radius * 0.22, radius * 0.14, radius * 0.06, -0.3, 0, Math.PI * 2);
        ctx.ellipse(cx + radius * 0.84, cy + radius * 0.22, radius * 0.14, radius * 0.06, 0.3, 0, Math.PI * 2);
        ctx.fill();

        // Draw character emerging from pod
        if (pod.state !== 'idle' && pod.progress > 0.01) {
          drawPodCharacter(cx, cy, radius, pod, nowSec);
        }

        // Front lip of chimney rim for 3D depth
        ctx.strokeStyle = isDanger ? '#FB7185' : isGold ? '#FDE047' : '#38BDF8';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(cx, cy + radius * 0.22, radius * 0.82, radius * 0.29, 0, 0.08, Math.PI - 0.08);
        ctx.stroke();

        // Pod number cleanly positioned below pedestal base (zero rim overlap)
        ctx.fillStyle = 'rgba(148, 163, 184, 0.8)';
        ctx.font = '700 12px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`0${pod.id + 1}`, cx, cy + radius * 0.77);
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

      // Draw floating score popups
      for (let i = 0; i < POPUP_POOL; i++) {
        const pop = popups[i];
        if (!pop.active) continue;
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life * 1.6);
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
      canvas.removeEventListener('pointerdown', handleCanvasPointer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [runKey]);

  return (
    <div className="relative w-full h-full overflow-hidden" data-testid="whack-game-arena">
      <CameraVideoBackdrop visible={cameraReady} opacity={0.35} />

      <GameHud
        gameTitle="圣诞机甲打地鼠"
        ageTier="幼儿启蒙 · 3-6岁"
        score={hud.score}
        secondaryLabel="COMBO"
        secondaryValue={`${hud.combo}×`}
        timerText={`${hud.timeLeft}s`}
        shields={hud.shields}
        maxShields={3}
        muted={muted}
        onToggleMute={onToggleMute}
        onPause={onPause}
        onRestart={onRestart}
        onHome={onHome}
      />

      <canvas
        ref={canvasRef}
        data-testid="whack-canvas"
        className="block w-full h-full cursor-crosshair"
      />

      {/* Right-Side Live Game Leaderboard */}
      <div className="fixed right-5 top-22 bottom-12 w-[268px] z-20 hidden lg:flex flex-col pointer-events-auto">
        <InGameLeaderboard
          gameId="whack"
          entries={leaderboard}
          currentScore={hud.score}
          maxRows={6}
          className="h-full"
        />
      </div>

      <div className="fixed bottom-3 left-0 right-0 lg:right-[296px] pointer-events-none flex justify-center z-20">
        <p className="text-xs sm:text-sm font-medium text-slate-300/90 px-4 py-1 rounded-full bg-[#060E1E]/75">
          挥手或点击能量舱拍打圣诞机器人与十周年礼盒 · 避开红色警报炸弹 · 数字键 1–9 可快速拍打
        </p>
      </div>
    </div>
  );
}
