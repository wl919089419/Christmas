import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Hand,
  Maximize2,
  Music,
  Play,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  VolumeX,
} from 'lucide-react';
import {
  GAME_CATALOG,
  MASCOT_AVATAR_ART,
  POSTER_IMAGE_PATH,
  type GameId,
  type LeaderboardEntry,
  type VisionMode,
  type VisionSensitivity,
} from '../game/types';
import { getBestScoreForGame } from '../utils/leaderboard';
import { useFullscreen } from '../utils/useFullscreen';
import { visionTracker } from '../vision/cameraTracker';
import { LobbyMotionCanvas } from './LobbyMotionCanvas';
import { PlayerAvatar } from './PlayerAvatar';

interface LobbyScreenProps {
  leaderboard: LeaderboardEntry[];
  visionMode: VisionMode;
  sensitivity: VisionSensitivity;
  cameraReady: boolean;
  cameraError: string | null;
  handEngineStatus: 'idle' | 'loading' | 'ready' | 'fallback';
  pointerDwellSim: boolean;
  muted: boolean;
  onSelectGame: (gameId: GameId) => void;
  onOpenLeaderboard: () => void;
  onOpenScreensaver: () => void;
  onToggleVisionMode: () => void;
  onCycleSensitivity: () => void;
  onTogglePointerDwellSim: () => void;
  onToggleMute: () => void;
}

const SENSITIVITY_LABEL: Record<VisionSensitivity, string> = {
  low: '低',
  medium: '中',
  high: '高',
};

function GameCardArtwork({ gameId }: { gameId: GameId }) {
  if (gameId === 'whack') {
    return (
      <svg viewBox="0 0 72 72" className="w-12 h-12 shrink-0" aria-hidden="true">
        <rect
          x="4"
          y="4"
          width="64"
          height="64"
          rx="16"
          fill="#0B2242"
          stroke="#00A8E8"
          strokeWidth="2"
        />
        <rect
          x="20"
          y="27"
          width="32"
          height="27"
          rx="8"
          fill="#F8FAFC"
          stroke="#0F172A"
          strokeWidth="2"
        />
        <rect x="25" y="33" width="22" height="12" rx="4" fill="#081832" />
        <circle cx="31" cy="39" r="2.6" fill="#38BDF8" />
        <circle cx="41" cy="39" r="2.6" fill="#38BDF8" />
        <path d="M22 27 Q36 8 54 22 L50 27 Z" fill="#EF3E4A" />
        <rect x="19" y="24" width="34" height="5" rx="2.5" fill="#FFFFFF" />
        <circle cx="54" cy="22" r="3.5" fill="#FFFFFF" />
        <ellipse cx="36" cy="56" rx="22" ry="5" fill="none" stroke="#38BDF8" strokeWidth="2" />
      </svg>
    );
  }
  if (gameId === 'klotski') {
    return (
      <div className="relative w-12 h-12 shrink-0 rounded-xl overflow-hidden border-2 border-amber-400/90 bg-[#0B2242]">
        <img
          src={MASCOT_AVATAR_ART}
          alt="COOL吉祥物拼图图标"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none"
        >
          {Array.from({ length: 9 }, (_, i) => (
            <div
              key={i}
              className={`border border-amber-300/40 ${i === 8 ? 'bg-[#060E1E]/85' : ''}`}
            />
          ))}
        </div>
      </div>
    );
  }
  return (
    <svg viewBox="0 0 72 72" className="w-12 h-12 shrink-0" aria-hidden="true">
      <rect
        x="4"
        y="4"
        width="64"
        height="64"
        rx="16"
        fill="#2A0D1C"
        stroke="#EF3E4A"
        strokeWidth="2"
      />
      <polygon
        points="36,14 52,24 52,44 36,54 20,44 20,24"
        fill="#0A1E3D"
        stroke="#00A8E8"
        strokeWidth="2.5"
      />
      <text
        x="36"
        y="38"
        textAnchor="middle"
        fill="#E0F2FE"
        fontFamily="JetBrains Mono, monospace"
        fontWeight="700"
        fontSize="12"
      >
        10TH
      </text>
      <path d="M12 56 L60 16" stroke="#FBBF24" strokeWidth="4" strokeLinecap="round" />
      <path d="M12 56 L60 16" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Slim Top-Left AI Hand-Tracking Monitor & Calibration Strip.
 */
function CompactCameraBar({
  visionMode,
  sensitivity,
  cameraReady,
  cameraError,
  handEngineStatus,
  pointerDwellSim,
  onToggleVisionMode,
  onCycleSensitivity,
  onTogglePointerDwellSim,
}: {
  visionMode: VisionMode;
  sensitivity: VisionSensitivity;
  cameraReady: boolean;
  cameraError: string | null;
  handEngineStatus: 'idle' | 'loading' | 'ready' | 'fallback';
  pointerDwellSim: boolean;
  onToggleVisionMode: () => void;
  onCycleSensitivity: () => void;
  onTogglePointerDwellSim: () => void;
}) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [userRequestedCamera, setUserRequestedCamera] = useState(false);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const render = () => {
      visionTracker.drawMotionMonitor(ctx, canvas.width, canvas.height);
    };
    render();
    const timerId = window.setInterval(render, 66);
    return () => window.clearInterval(timerId);
  }, []);

  const isLiveCam = visionMode === 'camera' && cameraReady;
  const statusHeading = isLiveCam
    ? handEngineStatus === 'ready'
      ? 'AI手部识别运行中'
      : handEngineStatus === 'loading'
      ? 'AI手部模型加载中...'
      : '摄像头手势运行中'
    : '手势模拟模式';

  const isInsecureHttp = typeof window !== 'undefined' && !window.isSecureContext;
  const showErrorBanner = !isLiveCam && Boolean(cameraError) && (userRequestedCamera || isInsecureHttp);

  return (
    <div className="flex flex-col items-start gap-1.5 max-w-full">
      <div className="px-2.5 py-1.5 rounded-2xl bg-[#061024]/92 border border-sky-400/45 shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center gap-2.5 max-w-full">
        <canvas
          ref={previewCanvasRef}
          width={256}
          height={144}
          className="w-[72px] h-[40px] rounded-lg border border-sky-400/50 shrink-0 bg-[#040B18]"
        />
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-extrabold text-white whitespace-nowrap">{statusHeading}</span>

          <button
            type="button"
            data-dwell-id="lobby-vision-toggle"
            data-dwell-ms="900"
            onClick={() => {
              if (!isLiveCam) setUserRequestedCamera(true);
              onToggleVisionMode();
            }}
            className="h-8 px-2.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 border border-sky-400/60 text-sky-100 text-xs font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Camera className="w-3.5 h-3.5" />
            {isLiveCam ? '切模拟' : '启用摄像头'}
          </button>

          <button
            type="button"
            data-dwell-id="lobby-sensitivity"
            data-dwell-ms="850"
            onClick={onCycleSensitivity}
            className="h-8 px-2.5 rounded-lg bg-[#0B1933] hover:bg-[#132952] border border-slate-600/80 text-slate-100 text-xs font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-300" />
            灵敏度：{SENSITIVITY_LABEL[sensitivity]}
          </button>

          {!isLiveCam && (
            <button
              type="button"
              data-dwell-id="lobby-dwell-sim"
              data-dwell-ms="850"
              onClick={onTogglePointerDwellSim}
              className={`h-8 px-2.5 rounded-lg border text-xs font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                pointerDwellSim
                  ? 'bg-amber-400/25 border-amber-400 text-amber-200'
                  : 'bg-[#0B1933] border-slate-600/80 text-slate-200 hover:border-sky-400'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              {pointerDwellSim ? '悬停模拟：开' : '悬停模拟：关'}
            </button>
          )}
        </div>
      </div>

      {showErrorBanner && (
        <div
          role="alert"
          data-testid="camera-error-hint"
          className="px-3 py-1 rounded-xl bg-rose-950/92 border border-rose-400/60 text-rose-100 text-xs font-semibold shadow-[0_6px_18px_rgba(0,0,0,0.45)]"
        >
          {cameraError}
        </div>
      )}
    </div>
  );
}

/**
 * Full-Bleed Anniversary Poster Lobby Screen:
 * - Removes the mismatched showcase box frame completely and renders the original 10th Anniversary
 *   poster seamlessly as the full-screen homepage backdrop in its native proportion.
 * - Matches the poster's split cyan/crimson backdrop edge-to-edge so nothing is distorted or clipped,
 *   keeping "10年匠心 · 酷创未来", the emblem, and the COOL mascot 100% unobstructed in the center.
 */
export function LobbyScreen({
  leaderboard,
  visionMode,
  sensitivity,
  cameraReady,
  cameraError,
  handEngineStatus,
  pointerDwellSim,
  muted,
  onSelectGame,
  onOpenLeaderboard,
  onOpenScreensaver,
  onToggleVisionMode,
  onCycleSensitivity,
  onTogglePointerDwellSim,
  onToggleMute,
}: LobbyScreenProps) {
  const topThree = leaderboard.slice(0, 3);
  const { isFullscreen, isSupported, enterFullscreen } = useFullscreen();

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Seamless Full-Screen Poster Background with Gradient Frosted-Glass Edge Transitions */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 overflow-hidden bg-[#061024]"
        style={{ contain: 'strict', transform: 'translateZ(0)' }}
      >
        {/* Layer 1: Full-bleed blurred ambient poster cached on its own GPU texture — matches every hue & diagonal ribbon */}
        <img
          src={POSTER_IMAGE_PATH}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-center scale-110"
          style={{
            filter: 'blur(34px) saturate(1.18) brightness(0.88)',
            transform: 'scale(1.12) translateZ(0)',
            willChange: 'transform',
          }}
        />

        {/* Layer 2: Crisp native-ratio anniversary poster with smooth 4-sided S-curve feathering mapped directly to image edges */}
        <div className="absolute inset-x-0 top-6 bottom-28 sm:bottom-32 flex items-center justify-center pointer-events-none">
          <img
            src={POSTER_IMAGE_PATH}
            alt="玛酷机器人编程中心10周年庆典海报背景"
            referrerPolicy="no-referrer"
            className="h-full w-auto max-w-full max-md:h-auto max-md:w-full max-md:max-h-full block"
            style={{
              WebkitMaskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.03) 3%, rgba(0,0,0,0.14) 7%, rgba(0,0,0,0.34) 12%, rgba(0,0,0,0.62) 17%, rgba(0,0,0,0.86) 22%, rgba(0,0,0,0.97) 26%, black 29%, black 71%, rgba(0,0,0,0.97) 74%, rgba(0,0,0,0.86) 78%, rgba(0,0,0,0.62) 83%, rgba(0,0,0,0.34) 88%, rgba(0,0,0,0.14) 93%, rgba(0,0,0,0.03) 97%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.12) 3%, rgba(0,0,0,0.44) 7%, rgba(0,0,0,0.80) 12%, black 16%, black 82%, rgba(0,0,0,0.80) 87%, rgba(0,0,0,0.40) 93%, rgba(0,0,0,0.08) 97%, transparent 100%)',
              WebkitMaskComposite: 'source-in',
              maskImage:
                'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.03) 3%, rgba(0,0,0,0.14) 7%, rgba(0,0,0,0.34) 12%, rgba(0,0,0,0.62) 17%, rgba(0,0,0,0.86) 22%, rgba(0,0,0,0.97) 26%, black 29%, black 71%, rgba(0,0,0,0.97) 74%, rgba(0,0,0,0.86) 78%, rgba(0,0,0,0.62) 83%, rgba(0,0,0,0.34) 88%, rgba(0,0,0,0.14) 93%, rgba(0,0,0,0.03) 97%, transparent 100%), linear-gradient(180deg, transparent 0%, rgba(0,0,0,0.12) 3%, rgba(0,0,0,0.44) 7%, rgba(0,0,0,0.80) 12%, black 16%, black 82%, rgba(0,0,0,0.80) 87%, rgba(0,0,0,0.40) 93%, rgba(0,0,0,0.08) 97%, transparent 100%)',
              maskComposite: 'intersect',
            }}
          />
        </div>

        {/* Layer 3: Soft Feathered Ambient Side Veils dissolving smoothly inward */}
        <div
          className="absolute inset-y-0 left-0 w-[34%] pointer-events-none"
          style={{
            background:
              'linear-gradient(90deg, rgba(6, 42, 82, 0.46) 0%, rgba(14, 90, 148, 0.22) 34%, rgba(224, 242, 254, 0.07) 66%, rgba(255, 255, 255, 0) 100%)',
          }}
        />
        <div
          className="absolute inset-y-0 right-0 w-[34%] pointer-events-none"
          style={{
            background:
              'linear-gradient(270deg, rgba(112, 16, 40, 0.46) 0%, rgba(159, 18, 57, 0.22) 34%, rgba(255, 241, 242, 0.07) 66%, rgba(255, 255, 255, 0) 100%)',
          }}
        />

        {/* Smooth top & bottom contrast scrims for razor-sharp UI readability */}
        <div className="absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#050C1B]/72 via-[#050C1B]/28 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-56 bg-gradient-to-t from-[#050C1B]/95 via-[#050C1B]/74 to-transparent" />
      </div>

      {/* Dynamic Cyber-Festive Lobby Ambient Motion Layer (Holographic Wings, Snowflakes, Embers, Stars) */}
      <LobbyMotionCanvas />

      {/* Foreground Interactive Lobby Layout */}
      <main className="relative z-10 w-full h-full flex flex-col justify-between px-5 sm:px-7 py-3.5 max-w-[1440px] mx-auto overflow-y-auto lg:overflow-hidden">
        {/* Slim Top Bar: Camera Hand Monitor (Left) + Screensaver / Leaderboard / Mute (Right) */}
        <header className="flex flex-wrap items-center justify-between gap-3 shrink-0">
          <CompactCameraBar
            visionMode={visionMode}
            sensitivity={sensitivity}
            cameraReady={cameraReady}
            cameraError={cameraError}
            handEngineStatus={handEngineStatus}
            pointerDwellSim={pointerDwellSim}
            onToggleVisionMode={onToggleVisionMode}
            onCycleSensitivity={onCycleSensitivity}
            onTogglePointerDwellSim={onTogglePointerDwellSim}
          />

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              data-dwell-id="lobby-screensaver"
              data-dwell-ms="850"
              onClick={onOpenScreensaver}
              className="h-10 px-3.5 rounded-xl bg-[#061024]/92 hover:bg-[#0D1E3D] border border-sky-400/55 text-sky-100 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              圣诞树屏保
            </button>

            <button
              type="button"
              data-dwell-id="lobby-leaderboard"
              data-dwell-ms="850"
              onClick={onOpenLeaderboard}
              className="h-10 px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 animate-gold-pulse transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              10周年荣耀排行榜
            </button>

            <button
              type="button"
              data-dwell-id="lobby-mute"
              data-dwell-ms="850"
              aria-label={muted ? '开启背景音乐与音效' : '静音背景音乐与音效'}
              title={muted ? '开启背景音乐与音效' : '关闭背景音乐与音效'}
              onClick={onToggleMute}
              className={`h-10 px-3 rounded-xl border font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                muted
                  ? 'bg-[#061024]/92 hover:bg-[#0D1E3D] border-rose-400/55 text-rose-300'
                  : 'bg-[#061024]/92 hover:bg-[#0D1E3D] border-amber-300/50 text-amber-100'
              }`}
            >
              {muted ? (
                <>
                  <VolumeX className="w-4 h-4 text-rose-400" />
                  已静音
                </>
              ) : (
                <>
                  <Music className="w-4 h-4 text-amber-300" />
                  音乐
                </>
              )}
            </button>

            {isSupported && !isFullscreen && (
              <button
                type="button"
                data-testid="fullscreen-btn"
                data-dwell-id="lobby-fullscreen"
                data-dwell-ms="850"
                aria-label="全屏显示"
                title="进入全屏模式"
                onClick={enterFullscreen}
                className="h-10 px-3 rounded-xl bg-[#061024]/92 hover:bg-[#0D1E3D] border border-sky-400/55 text-sky-100 font-bold text-xs sm:text-sm flex items-center gap-1.5 shadow-[0_8px_20px_rgba(0,0,0,0.4)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Maximize2 className="w-4 h-4 text-sky-300" />
                全屏
              </button>
            )}
          </div>
        </header>

        {/* Wide-Open Center Poster Showcase — Headline, Emblem, COOL Mascot & 10th Cake Unobstructed */}
        <div aria-hidden="true" className="flex-1 min-h-[260px] pointer-events-none" />

        {/* Compact Bottom Interactive Dock: 3 Age-Tiered Game Cards + Champions Bar */}
        <div className="flex flex-col gap-2.5 shrink-0">
          <section
            aria-label="分龄体感互动游戏选择"
            className="grid grid-cols-1 md:grid-cols-3 gap-3.5"
          >
            {GAME_CATALOG.map((game, index) => {
              const bestScore = getBestScoreForGame(leaderboard, game.id);
              const isPrimary = index === 0;
              return (
                <button
                  key={game.id}
                  type="button"
                  data-start={isPrimary ? 'true' : undefined}
                  data-dwell-id={`lobby-game-${game.id}`}
                  data-dwell-ms="850"
                  data-testid={`game-card-${game.id}`}
                  onClick={() => onSelectGame(game.id)}
                  style={{ borderColor: game.accentBorder }}
                  className="group relative overflow-hidden w-full text-left px-4 py-3 rounded-2xl bg-[#061024]/92 hover:bg-[#0D2144] border-2 transition-transform duration-150 flex flex-col justify-between gap-2.5 shadow-[0_12px_28px_rgba(0,0,0,0.55)] cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
                >
                  {/* Sweeping Holographic Light Sheen */}
                  <span
                    aria-hidden="true"
                    style={{ animationDelay: `${index * 1.65}s` }}
                    className="lobby-card-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                  />

                  <div className="relative z-10 flex items-center gap-3 min-w-0">
                    <div
                      className="animate-float-slow shrink-0"
                      style={{ animationDelay: `${index * 0.7}s` }}
                    >
                      <GameCardArtwork gameId={game.id} />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300 truncate">
                        <span style={{ color: game.accentColor }}>{game.ageTier}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-display tracking-wider text-slate-400 truncate">
                          {game.englishTitle}
                        </span>
                      </div>

                      <h2 className="text-lg font-black text-white tracking-tight truncate">
                        {game.title}
                      </h2>

                      <p className="text-xs text-slate-300 truncate">{game.shortDesc}</p>
                    </div>
                  </div>

                  <div className="relative z-10 flex items-center justify-between gap-2 pt-2 border-t border-white/10">
                    <span className="font-mono-num text-xs text-amber-300 font-bold whitespace-nowrap">
                      {bestScore > 0 ? `榜首 ${bestScore.toLocaleString()} 分` : '暂无纪录 · 等你首登'}
                    </span>

                    <span
                      className="shrink-0 h-8 px-3.5 rounded-xl font-black text-xs flex items-center gap-1.5 text-slate-950 transition-transform duration-150 group-hover:scale-105 whitespace-nowrap"
                      style={{ backgroundColor: game.accentColor }}
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      立即开玩
                    </span>
                  </div>
                </button>
              );
            })}
          </section>

          {/* Bottom Live Campus Champions Strip */}
          <footer className="flex flex-col sm:flex-row items-center justify-between gap-2 px-4 py-1.5 rounded-xl bg-[#050C1B]/92 border border-sky-400/25">
            <div className="flex items-center gap-3.5 overflow-x-auto max-w-full">
              <span className="text-xs font-extrabold text-amber-300 whitespace-nowrap shrink-0">
                实时总榜前三
              </span>
              {topThree.length === 0 ? (
                <span className="text-xs text-slate-300 whitespace-nowrap">
                  暂无上榜记录 · 挥手开玩抢占榜首！
                </span>
              ) : (
                topThree.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="flex items-center gap-1.5 text-xs text-slate-200 whitespace-nowrap shrink-0"
                  >
                    <span className="font-mono-num font-black text-amber-300">#{idx + 1}</span>
                    <PlayerAvatar
                      name={entry.playerName}
                      color={entry.avatarColor}
                      avatarDataUrl={entry.avatarDataUrl}
                      className="w-5 h-5"
                      radiusClassName="rounded-full"
                      borderClassName="border"
                    />
                    <span className="font-bold text-white">{entry.playerName}</span>
                    <span className="font-mono-num text-sky-300 font-bold">
                      {entry.score.toLocaleString()}
                    </span>
                    {idx < topThree.length - 1 && (
                      <span aria-hidden="true" className="text-slate-600 ml-1">
                        /
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>

            <p className="text-xs text-slate-300/90 whitespace-nowrap shrink-0">
              AI 仅识别手部悬停/捏合操控 · 45秒无交互自动播放粒子圣诞树与10周年蛋糕
            </p>
          </footer>
        </div>
      </main>
    </div>
  );
}
