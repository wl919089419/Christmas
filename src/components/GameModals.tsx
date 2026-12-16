import { useEffect, useState } from 'react';
import { Home, Play, RefreshCw, RotateCcw, Sparkles, Star, Trophy } from 'lucide-react';
import {
  GAME_CATALOG,
  type GameId,
  type RunResult,
} from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';
import { generateRobotCallsigns } from '../game/scoring';

interface PauseModalProps {
  gameId: GameId;
  onResume: () => void;
  onRestart: () => void;
  onHome: () => void;
}

export function PauseModal({ gameId, onResume, onRestart, onHome }: PauseModalProps) {
  const game = GAME_CATALOG.find((g) => g.id === gameId);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="游戏已暂停"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040914]/82 px-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-[#0B1933] border-2 border-sky-400/50 p-7 text-center shadow-[0_24px_60px_rgba(0,0,0,0.75)]">
        <div className="text-xs font-bold text-sky-300 tracking-wider">
          {game?.ageTier} · {game?.title}
        </div>
        <h2 className="text-3xl font-black text-white mt-1">游戏已暂停</h2>
        <p className="text-sm text-slate-300 mt-2">
          休息一下，挥手悬停下方按钮或点击即可继续挑战
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            data-dwell-id="pause-resume"
            data-dwell-ms="850"
            onClick={onResume}
            className="h-12 w-full rounded-2xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-black text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            继续游戏
          </button>

          <button
            type="button"
            data-dwell-id="pause-restart"
            data-dwell-ms="900"
            onClick={onRestart}
            className="h-12 w-full rounded-2xl bg-[#132952] hover:bg-[#1A376E] border border-sky-400/40 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            重新开始
          </button>

          <button
            type="button"
            data-dwell-id="pause-home"
            data-dwell-ms="950"
            onClick={onHome}
            className="h-12 w-full rounded-2xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Home className="w-5 h-5" />
            返回大厅
          </button>
        </div>
      </div>
    </div>
  );
}

interface ResultModalProps {
  result: RunResult;
  bestScore: number;
  selectedCallsign: string;
  selectedColor: string;
  autoReturnSec?: number | null;
  autoReturnTotalSec?: number;
  onChangeCallsign: (name: string, color: string) => void;
  onPlayAgain: () => void;
  onOpenLeaderboard: () => void;
  onHome: () => void;
}

export function ResultModal({
  result,
  bestScore,
  selectedCallsign,
  selectedColor,
  autoReturnSec = null,
  autoReturnTotalSec = 20,
  onChangeCallsign,
  onPlayAgain,
  onOpenLeaderboard,
  onHome,
}: ResultModalProps) {
  const [seed, setSeed] = useState(() => Date.now());
  const [presets, setPresets] = useState(() => generateRobotCallsigns(3, seed));
  const game = GAME_CATALOG.find((g) => g.id === result.gameId);

  useEffect(() => {
    setPresets(generateRobotCallsigns(3, seed));
  }, [seed]);

  const isNewRecord = result.score >= bestScore && result.score > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="本局成绩结算"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040914]/86 px-4 py-6 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-3xl bg-[#0B1933] border-2 border-amber-400/60 p-6 sm:p-7 shadow-[0_24px_70px_rgba(0,0,0,0.8)]">
        {/* Header with Victory Avatar / Captured Webcam Selfie */}
        <div className="flex items-center gap-4">
          <PlayerAvatar
            name={selectedCallsign}
            color={selectedColor}
            avatarDataUrl={result.selfieDataUrl}
            className="w-20 h-20"
          />

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
              <span>{game?.title}</span>
              <span aria-hidden="true">·</span>
              <span>{isNewRecord ? '刷新校区新纪录!' : '成绩已自动登上排行榜'}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl font-black text-white mt-0.5">
              {result.victory ? '闯关成功 · 圣诞快乐!' : '挑战结束 · 再接再厉!'}
            </h2>

            {/* 1-3 Gold Stars */}
            <div className="flex items-center gap-1.5 mt-1.5" aria-label={`获得 ${result.stars} 颗星`}>
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  className={`w-6 h-6 ${
                    s <= result.stars
                      ? 'text-amber-400 fill-amber-400'
                      : 'text-slate-600 fill-slate-800'
                  }`}
                />
              ))}
              <span className="ml-2 text-xs font-bold text-slate-300">
                当前上榜代号：<span className="text-sky-300">{selectedCallsign}</span>
              </span>
            </div>
          </div>
        </div>

        {/* 3 Mastery Stat Tiles */}
        <div className="grid grid-cols-3 gap-3 mt-5">
          <div className="rounded-2xl bg-[#071126] border border-amber-400/35 p-3.5 text-center">
            <div className="text-xs font-bold text-amber-300">最终得分</div>
            <div
              data-testid="result-score"
              className="font-mono-num text-2xl sm:text-3xl font-black text-white mt-1"
            >
              {result.score.toLocaleString()}
            </div>
          </div>

          <div className="rounded-2xl bg-[#071126] border border-sky-400/30 p-3.5 text-center">
            <div className="text-xs font-bold text-sky-300">{result.primaryMetricLabel}</div>
            <div className="font-mono-num text-xl sm:text-2xl font-black text-white mt-1">
              {result.primaryMetricValue}
            </div>
          </div>

          <div className="rounded-2xl bg-[#071126] border border-sky-400/30 p-3.5 text-center">
            <div className="text-xs font-bold text-sky-300">{result.secondaryMetricLabel}</div>
            <div className="font-mono-num text-xl sm:text-2xl font-black text-white mt-1">
              {result.secondaryMetricValue}
            </div>
          </div>
        </div>

        {/* Camera-Only Hands-Free Callsign Picker (No Keyboard Needed!) */}
        <div className="mt-5 pt-4 border-t border-slate-700/70">
          <div className="flex items-center justify-between mb-2.5">
            <span className="text-xs font-bold text-slate-300">
              免键盘选个酷炫代号上榜（挥手悬停切换）
            </span>
            <button
              type="button"
              data-dwell-id="result-reroll"
              data-dwell-ms="800"
              onClick={() => setSeed((s) => s + 17)}
              className="text-xs font-bold text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              换一批
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {presets.map((preset, idx) => {
              const active = selectedCallsign === preset.name;
              return (
                <button
                  key={preset.name}
                  type="button"
                  data-dwell-id={`result-callsign-${idx}`}
                  data-dwell-ms="800"
                  onClick={() => onChangeCallsign(preset.name, preset.color)}
                  className={`h-10 px-2 rounded-xl text-xs sm:text-sm font-bold border transition-colors truncate cursor-pointer ${
                    active
                      ? 'bg-sky-500/25 border-sky-300 text-white'
                      : 'bg-[#071126] border-slate-700 text-slate-300 hover:border-sky-400'
                  }`}
                >
                  {preset.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary Action CTAs */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <button
            type="button"
            data-start="true"
            data-dwell-id="result-replay"
            data-dwell-ms="850"
            onClick={onPlayAgain}
            className="h-12 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-base flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" />
            再来一局
          </button>

          <button
            type="button"
            data-dwell-id="result-leaderboard"
            data-dwell-ms="850"
            onClick={onOpenLeaderboard}
            className="h-12 rounded-2xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-base flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-5 h-5" />
            查看榜单
          </button>

          <button
            type="button"
            data-dwell-id="result-home"
            data-dwell-ms="950"
            onClick={onHome}
            className="h-12 rounded-2xl bg-[#132952] hover:bg-[#1B3A73] border border-slate-600 text-white font-bold text-base flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
          >
            <Home className="w-5 h-5" />
            返回大厅
          </button>
        </div>

        {/* Auto-Return to Screensaver Countdown Strip */}
        {typeof autoReturnSec === 'number' && autoReturnSec >= 0 && (
          <div
            data-testid="result-idle-countdown"
            className="mt-4 pt-3 border-t border-slate-700/60"
          >
            <div className="flex items-center justify-between text-xs text-slate-300/90">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                无操作将自动返回圣诞树屏保
              </span>
              <span className="font-mono-num font-bold text-amber-300">
                {autoReturnSec} 秒
              </span>
            </div>
            <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-800/90 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-sky-400 via-amber-300 to-rose-400 transition-all duration-300"
                style={{
                  width: `${Math.max(
                    0,
                    Math.min(100, (autoReturnSec / Math.max(1, autoReturnTotalSec)) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
