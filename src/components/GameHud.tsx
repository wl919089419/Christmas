import { Home, Maximize2, Pause, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { useFullscreen } from '../utils/useFullscreen';

export interface GameHudProps {
  gameTitle: string;
  ageTier: string;
  score: number;
  secondaryLabel: string;
  secondaryValue: string;
  timerLabel?: string;
  timerText?: string;
  shields?: number;
  maxShields?: number;
  overdrivePercent?: number;
  overdriveActive?: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onHome: () => void;
}

/**
 * Compact world-matched Game Shell HUD.
 * Keeps >=85% of the playfield clear; uses rgba surfaces & stroke shadows (no backdrop-blur over canvas).
 */
export function GameHud({
  gameTitle,
  ageTier,
  score,
  secondaryLabel,
  secondaryValue,
  timerLabel = '倒计时',
  timerText,
  shields,
  maxShields = 3,
  overdrivePercent,
  overdriveActive,
  muted,
  onToggleMute,
  onPause,
  onRestart,
  onHome,
}: GameHudProps) {
  const { isFullscreen, isSupported, enterFullscreen } = useFullscreen();

  return (
    <div className="fixed inset-x-0 top-0 z-30 pointer-events-none px-4 sm:px-6 pt-3 sm:pt-4 flex items-start justify-between gap-4">
      {/* Left Perimeter Cluster: Title + Live Score & Primary State */}
      <div className="pointer-events-auto flex items-center gap-4 sm:gap-5 px-4 py-2.5 rounded-2xl bg-[#0A162D]/92 border border-sky-400/30 shadow-[0_10px_30px_rgba(0,0,0,0.55)]">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold tracking-wider text-sky-300 whitespace-nowrap">
            {ageTier}
          </div>
          <div className="text-base sm:text-lg font-extrabold text-white tracking-tight whitespace-nowrap">
            {gameTitle}
          </div>
        </div>

        <div className="h-8 w-px bg-sky-400/20" aria-hidden="true" />

        <div className="flex items-baseline gap-4">
          <div>
            <div className="text-[10px] font-bold tracking-widest text-amber-300 uppercase">
              SCORE
            </div>
            <div
              data-testid="hud-score"
              className="font-mono-num text-2xl sm:text-3xl font-extrabold text-amber-300 leading-none hud-text-stroke"
            >
              {Math.round(score)}
            </div>
          </div>

          <div>
            <div className="text-[10px] font-bold tracking-widest text-sky-300 uppercase">
              {secondaryLabel}
            </div>
            <div className="font-mono-num text-lg sm:text-xl font-bold text-white leading-none">
              {secondaryValue}
            </div>
          </div>
        </div>
      </div>

      {/* Center Compact Timer / Shields / Overdrive Strip */}
      <div className="pointer-events-none hidden md:flex items-center gap-4 px-4 py-2 rounded-2xl bg-[#0A162D]/90 border border-slate-700/70 shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
        {timerText && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-300">{timerLabel}</span>
            <span
              data-testid="hud-timer"
              className="font-mono-num text-2xl font-extrabold text-white leading-none"
            >
              {timerText}
            </span>
          </div>
        )}

        {typeof shields === 'number' && (
          <div className="flex items-center gap-2" aria-label={`护盾剩余 ${shields} / ${maxShields}`}>
            <span className="text-[11px] font-bold text-slate-300">护盾</span>
            <div className="flex items-center gap-1.5">
              {Array.from({ length: maxShields }, (_, i) => {
                const full = i < shields;
                return (
                  <svg
                    key={i}
                    viewBox="0 0 24 24"
                    className="w-6 h-6"
                    aria-hidden="true"
                  >
                    <path
                      d="M12 2L4 5.5v5.8c0 5.1 3.4 9.7 8 10.7 4.6-1 8-5.6 8-10.7V5.5L12 2z"
                      fill={full ? '#00A8E8' : 'rgba(15, 23, 42, 0.85)'}
                      stroke={full ? '#BAE6FD' : '#475569'}
                      strokeWidth="1.8"
                    />
                    {full ? (
                      <path
                        d="M12 4.5v14.8"
                        stroke="rgba(255,255,255,0.35)"
                        strokeWidth="1.4"
                      />
                    ) : (
                      <path
                        d="M9 8l6 8M15 8l-6 8"
                        stroke="#EF3E4A"
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                );
              })}
            </div>
          </div>
        )}

        {typeof overdrivePercent === 'number' && (
          <div className="flex items-center gap-2">
            <span
              className={`text-[11px] font-bold whitespace-nowrap ${
                overdriveActive ? 'text-amber-300' : 'text-sky-300'
              }`}
            >
              {overdriveActive ? '超频 2×' : '超频充能'}
            </span>
            <div className="w-24 h-3 rounded-full bg-slate-900 border border-sky-400/35 overflow-hidden">
              <div
                className="h-full transition-transform duration-150 origin-left"
                style={{
                  transform: `scaleX(${Math.max(0, Math.min(1, overdrivePercent / 100))})`,
                  backgroundColor: overdriveActive ? '#FBBF24' : '#00A8E8',
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Right Perimeter Utility Cluster (Camera-Dwell Enabled + Clickable) */}
      <div className="pointer-events-auto flex items-center gap-2">
        {isSupported && !isFullscreen && (
          <button
            type="button"
            tabIndex={-1}
            data-testid="hud-fullscreen-btn"
            data-dwell-id="hud-fullscreen"
            data-dwell-ms="950"
            aria-label="全屏显示"
            title="进入全屏"
            onClick={(e) => {
              e.currentTarget.blur();
              enterFullscreen();
            }}
            className="w-11 h-11 rounded-xl bg-[#0A162D]/90 border border-slate-600/80 hover:border-sky-400 text-sky-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
          >
            <Maximize2 className="w-5 h-5" />
          </button>
        )}

        <button
          type="button"
          tabIndex={-1}
          data-dwell-id="hud-mute"
          data-dwell-ms="950"
          aria-label={muted ? '开启音乐与音效' : '静音音乐与音效'}
          title={muted ? '开启音乐与音效 [M]' : '静音音乐与音效 [M]'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-11 h-11 rounded-xl bg-[#0A162D]/90 border border-slate-600/80 hover:border-sky-400 text-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          {muted ? <VolumeX className="w-5 h-5 text-rose-400" /> : <Volume2 className="w-5 h-5" />}
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-dwell-id="hud-restart"
          data-dwell-ms="1050"
          aria-label="重新开始"
          title="重新开始 [R]"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="w-11 h-11 rounded-xl bg-[#0A162D]/90 border border-slate-600/80 hover:border-amber-400 text-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <RotateCcw className="w-5 h-5" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-dwell-id="hud-pause"
          data-dwell-ms="950"
          aria-label="暂停游戏"
          title="暂停 [P]"
          onClick={(e) => {
            e.currentTarget.blur();
            onPause();
          }}
          className="w-11 h-11 rounded-xl bg-[#0A162D]/90 border border-slate-600/80 hover:border-sky-400 text-slate-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <Pause className="w-5 h-5" />
        </button>

        <button
          type="button"
          tabIndex={-1}
          data-dwell-id="hud-home"
          data-dwell-ms="1100"
          aria-label="返回大厅"
          title="返回大厅"
          onClick={(e) => {
            e.currentTarget.blur();
            onHome();
          }}
          className="h-11 px-3.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 border border-rose-300/40 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span className="hidden sm:inline">大厅</span>
        </button>
      </div>
    </div>
  );
}
