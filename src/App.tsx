import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GAME_CATALOG,
  type GameId,
  type GamePhase,
  type LeaderboardEntry,
  type RunResult,
  type VisionMode,
  type VisionSensitivity,
} from './game/types';
import { generateRobotCallsigns } from './game/scoring';
import {
  addLeaderboardEntry,
  clearLeaderboard,
  getBestScoreForGame,
  loadLeaderboard,
} from './utils/leaderboard';
import { soundEngine } from './utils/sound';
import { visionTracker } from './vision/cameraTracker';
import { useDwellController } from './vision/useDwellButtons';
import { SnowTechCanvas } from './components/SnowTechCanvas';
import { CameraCursorOverlay } from './components/CameraCursorOverlay';
import { LobbyScreen } from './components/LobbyScreen';
import { WhackABotGame } from './components/WhackABotGame';
import { KlotskiPuzzleGame } from './components/KlotskiPuzzleGame';
import { NeonCodeSlashGame } from './components/NeonCodeSlashGame';
import { PauseModal, ResultModal } from './components/GameModals';
import { LeaderboardModal } from './components/LeaderboardModal';
import { ParticleChristmasTree } from './components/ParticleChristmasTree';
import { isIdleTimedOut } from './game/treeParticles';
import {
  GAMEOVER_IDLE_SCREENSAVER_MS,
  getIdleRemainingSec,
  getIdleTimeoutMs,
} from './game/idlePolicy';
import { resolveBgmState } from './utils/bgmData';

export default function App() {
  const [phase, setPhase] = useState<GamePhase>('title');
  const [activeGame, setActiveGame] = useState<GameId>('whack');
  const [runKey, setRunKey] = useState(1);
  const [runResult, setRunResult] = useState<RunResult | null>(null);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [selectedCallsign, setSelectedCallsign] = useState('酷创驯鹿#10');
  const [selectedColor, setSelectedColor] = useState('#00A8E8');

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() => loadLeaderboard());
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [leaderboardFilter, setLeaderboardFilter] = useState<GameId | 'all'>('all');

  const [visionMode, setVisionMode] = useState<VisionMode>('pointer');
  const [sensitivity, setSensitivity] = useState<VisionSensitivity>('medium');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [handEngineStatus, setHandEngineStatus] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');
  const [pointerDwellSim, setPointerDwellSim] = useState(false);
  const [muted, setMuted] = useState(false);
  const [isScreensaver, setIsScreensaver] = useState(false);
  const [idleCountdownSec, setIdleCountdownSec] = useState<number | null>(null);
  const lastInteractionRef = useRef<number>(Date.now());
  const gameoverTimeoutOverrideRef = useRef<number | null>(null);

  // Sync game state machine to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = isScreensaver ? 'screensaver' : phase;
  }, [phase, isScreensaver]);

  // Sync scene-adaptive offline festive BGM (Screensaver Music Box / Lobby Jingle / Game Arcade Pulse)
  useEffect(() => {
    const { scene, ducked } = resolveBgmState({ phase, isScreensaver });
    soundEngine.setBgmScene(scene, ducked);
  }, [phase, isScreensaver]);

  // Unlock browser Web Audio seamlessly on the first user gesture
  useEffect(() => {
    const unlockAudio = () => {
      soundEngine.unlock();
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('touchstart', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);
    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('touchstart', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
  }, []);

  // Boot local webcam vision tracker once
  useEffect(() => {
    visionTracker.start();
    const sync = () => {
      const snap = visionTracker.getSnapshot();
      setVisionMode(snap.mode);
      setSensitivity(snap.sensitivity);
      setCameraReady(snap.cameraReady);
      setCameraError(snap.cameraError);
      setHandEngineStatus(snap.handEngineStatus);
    };
    sync();
    const unsub = visionTracker.subscribe(sync);
    return () => {
      unsub();
      visionTracker.stop();
    };
  }, []);

  // Global zero-reflow camera gesture dwell controller (paused while Particle Tree screensaver is shown)
  const dwellFeedbackRef = useDwellController(!isScreensaver, pointerDwellSim);

  // Reset idle clock whenever entering a new screen or modal state
  useEffect(() => {
    lastInteractionRef.current = Date.now();
    const timeoutMs = getIdleTimeoutMs({
      phase,
      showLeaderboard,
      isScreensaver,
      gameoverTimeoutOverrideMs: gameoverTimeoutOverrideRef.current,
    });
    if (phase === 'gameover' && !showLeaderboard && !isScreensaver && timeoutMs !== null) {
      setIdleCountdownSec(Math.ceil(timeoutMs / 1000));
    } else {
      setIdleCountdownSec(null);
    }
  }, [phase, showLeaderboard, isScreensaver]);

  // Track user/camera inactivity across Lobby (45s), Settlement (20s), and Modals (30s) -> auto-return to Screensaver
  useEffect(() => {
    const touchActivity = () => {
      lastInteractionRef.current = Date.now();
    };
    window.addEventListener('pointerdown', touchActivity, { passive: true });
    window.addEventListener('pointermove', touchActivity, { passive: true });
    window.addEventListener('keydown', touchActivity);

    const idleTimer = window.setInterval(() => {
      const timeoutMs = getIdleTimeoutMs({
        phase,
        showLeaderboard,
        isScreensaver,
        gameoverTimeoutOverrideMs: gameoverTimeoutOverrideRef.current,
      });
      if (timeoutMs === null) {
        setIdleCountdownSec(null);
        return;
      }

      const now = Date.now();
      const snap = visionTracker.getSnapshot();
      if (snap.mode === 'camera' && snap.cameraReady && snap.handDetected) {
        lastInteractionRef.current = now;
      }

      if (phase === 'gameover' && !showLeaderboard) {
        setIdleCountdownSec(getIdleRemainingSec(lastInteractionRef.current, now, timeoutMs));
      } else {
        setIdleCountdownSec(null);
      }

      if (isIdleTimedOut(lastInteractionRef.current, now, timeoutMs)) {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        setShowLeaderboard(false);
        setRunResult(null);
        setPhase('title');
        setIdleCountdownSec(null);
        setIsScreensaver(true);
      }
    }, 500);

    return () => {
      window.removeEventListener('pointerdown', touchActivity);
      window.removeEventListener('pointermove', touchActivity);
      window.removeEventListener('keydown', touchActivity);
      window.clearInterval(idleTimer);
    };
  }, [phase, showLeaderboard, isScreensaver]);

  const handleOpenScreensaver = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setShowLeaderboard(false);
    setIsScreensaver(true);
  }, []);

  const handleWakeScreensaver = useCallback(() => {
    lastInteractionRef.current = Date.now();
    setIsScreensaver(false);
  }, []);

  const startGame = useCallback((gameId: GameId) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    lastInteractionRef.current = Date.now();
    setIsScreensaver(false);
    setActiveGame(gameId);
    setRunResult(null);
    setActiveEntryId(null);
    setShowLeaderboard(false);
    setRunKey((k) => k + 1);
    document.body.dataset.state = 'playing';
    setPhase('playing');
  }, []);

  // Support ?autostart=1 (& optional ?game=whack|klotski|slash), ?screensaver=1, and optional ?gameoverIdleMs=
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const idleOverride = Number(params.get('gameoverIdleMs'));
    if (Number.isFinite(idleOverride) && idleOverride >= 1000) {
      gameoverTimeoutOverrideRef.current = idleOverride;
    }
    if (params.get('screensaver') === '1') {
      setIsScreensaver(true);
      return;
    }
    if (params.get('demoResult') === '1') {
      const qGame = params.get('game');
      const target: GameId =
        qGame === 'klotski' || qGame === 'slash' || qGame === 'whack' ? qGame : 'whack';
      setActiveGame(target);
      setRunResult({
        gameId: target,
        score: 2680,
        victory: true,
        stars: 3,
        primaryMetricLabel: '最高连击',
        primaryMetricValue: '14 连击',
        secondaryMetricLabel: '拍打命中率',
        secondaryMetricValue: '92%',
        elapsedSeconds: 45,
        selfieDataUrl: null,
      });
      lastInteractionRef.current = Date.now();
      document.body.dataset.state = 'gameover';
      setPhase('gameover');
      return;
    }
    if (params.get('autostart') === '1') {
      const qGame = params.get('game');
      const target: GameId =
        qGame === 'klotski' || qGame === 'slash' || qGame === 'whack' ? qGame : 'whack';
      startGame(target);
    }
  }, [startGame]);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setMuted(next);
  }, []);

  const handlePause = useCallback(() => {
    setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleRestart = useCallback(() => {
    startGame(activeGame);
  }, [activeGame, startGame]);

  const handleHome = useCallback(() => {
    setRunResult(null);
    setShowLeaderboard(false);
    document.body.dataset.state = 'title';
    setPhase('title');
  }, []);

  // Global keyboard shortcuts (Enter/Space on Title, P/Esc Pause, M Mute, R Restart)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }

      if (e.key === 'm' || e.key === 'M') {
        handleToggleMute();
        return;
      }

      if (isScreensaver) return;

      if (showLeaderboard && e.key === 'Escape') {
        setShowLeaderboard(false);
        return;
      }

      if (phase === 'title' && !showLeaderboard) {
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          startGame(activeGame);
        }
      } else if (phase === 'playing') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          setPhase('paused');
        } else if (e.key === 'r' || e.key === 'R') {
          e.preventDefault();
          handleRestart();
        }
      } else if (phase === 'paused') {
        if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
          e.preventDefault();
          setPhase('playing');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, activeGame, showLeaderboard, isScreensaver, startGame, handleRestart, handleToggleMute]);

  const handleGameComplete = useCallback((result: RunResult) => {
    const gameMeta = GAME_CATALOG.find((g) => g.id === result.gameId)!;
    const [defaultCallsign] = generateRobotCallsigns(1, Date.now());
    const entryId = `run-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

    const entry: LeaderboardEntry = {
      id: entryId,
      playerName: defaultCallsign.name,
      gameId: result.gameId,
      ageTier: gameMeta.ageTier,
      score: result.score,
      stars: result.stars,
      detailText: `${result.primaryMetricValue} · ${result.secondaryMetricValue}`,
      timestamp: Date.now(),
      avatarDataUrl: result.selfieDataUrl,
      avatarColor: defaultCallsign.color,
    };

    const updated = addLeaderboardEntry(entry);
    setLeaderboard(updated);
    setActiveEntryId(entryId);
    setSelectedCallsign(defaultCallsign.name);
    setSelectedColor(defaultCallsign.color);
    setRunResult(result);
    lastInteractionRef.current = Date.now();
    document.body.dataset.state = 'gameover';
    setPhase('gameover');
  }, []);

  const handleChangeCallsign = useCallback(
    (name: string, color: string) => {
      lastInteractionRef.current = Date.now();
      setSelectedCallsign(name);
      setSelectedColor(color);
      if (!activeEntryId) return;
      const existing = leaderboard.find((e) => e.id === activeEntryId);
      if (!existing) return;
      const updated = addLeaderboardEntry({
        ...existing,
        playerName: name,
        avatarColor: color,
      });
      setLeaderboard(updated);
    },
    [activeEntryId, leaderboard]
  );

  const handleOpenLeaderboard = useCallback((filter: GameId | 'all' = 'all') => {
    setLeaderboardFilter(filter);
    setShowLeaderboard(true);
  }, []);

  const handleClearLeaderboard = useCallback(() => {
    setLeaderboard(clearLeaderboard());
    setActiveEntryId(null);
  }, []);

  const bestScore = getBestScoreForGame(leaderboard, activeGame);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060E1E] text-slate-100">
      {/* Pause ambient snow canvas during active gameplay, full-bleed poster lobby, or particle tree screensaver */}
      <SnowTechCanvas paused={phase === 'playing' || phase === 'title' || isScreensaver} />

      {phase === 'title' && !isScreensaver && (
        <LobbyScreen
          leaderboard={leaderboard}
          visionMode={visionMode}
          sensitivity={sensitivity}
          cameraReady={cameraReady}
          cameraError={cameraError}
          handEngineStatus={handEngineStatus}
          pointerDwellSim={pointerDwellSim}
          muted={muted}
          onSelectGame={startGame}
          onOpenLeaderboard={() => handleOpenLeaderboard('all')}
          onOpenScreensaver={handleOpenScreensaver}
          onToggleVisionMode={() => visionTracker.toggleMode()}
          onCycleSensitivity={() => visionTracker.cycleSensitivity()}
          onTogglePointerDwellSim={() => setPointerDwellSim((v) => !v)}
          onToggleMute={handleToggleMute}
        />
      )}

      {phase !== 'title' && activeGame === 'whack' && (
        <WhackABotGame
          phase={phase}
          runKey={runKey}
          leaderboard={leaderboard}
          cameraReady={cameraReady}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleRestart}
          onHome={handleHome}
          onComplete={handleGameComplete}
        />
      )}

      {phase !== 'title' && activeGame === 'klotski' && (
        <KlotskiPuzzleGame
          phase={phase}
          runKey={runKey}
          leaderboard={leaderboard}
          cameraReady={cameraReady}
          pointerDwellSim={pointerDwellSim}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleRestart}
          onHome={handleHome}
          onComplete={handleGameComplete}
        />
      )}

      {phase !== 'title' && activeGame === 'slash' && (
        <NeonCodeSlashGame
          phase={phase}
          runKey={runKey}
          leaderboard={leaderboard}
          cameraReady={cameraReady}
          muted={muted}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
          onRestart={handleRestart}
          onHome={handleHome}
          onComplete={handleGameComplete}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          gameId={activeGame}
          onResume={() => setPhase('playing')}
          onRestart={handleRestart}
          onHome={handleHome}
        />
      )}

      {phase === 'gameover' && runResult && !showLeaderboard && (
        <ResultModal
          result={runResult}
          bestScore={bestScore}
          selectedCallsign={selectedCallsign}
          selectedColor={selectedColor}
          autoReturnSec={idleCountdownSec}
          autoReturnTotalSec={Math.ceil(
            (gameoverTimeoutOverrideRef.current ?? GAMEOVER_IDLE_SCREENSAVER_MS) / 1000
          )}
          onChangeCallsign={handleChangeCallsign}
          onPlayAgain={handleRestart}
          onOpenLeaderboard={() => handleOpenLeaderboard(runResult.gameId)}
          onHome={handleHome}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          entries={leaderboard}
          initialFilter={leaderboardFilter}
          highlightEntryId={activeEntryId}
          onClose={() => setShowLeaderboard(false)}
          onClearLeaderboard={handleClearLeaderboard}
        />
      )}

      {isScreensaver && <ParticleChristmasTree onWake={handleWakeScreensaver} />}

      {!isScreensaver && <CameraCursorOverlay feedbackRef={dwellFeedbackRef} />}
    </div>
  );
}
