import { Crown, Flame, Trophy } from 'lucide-react';
import type { GameId, LeaderboardEntry } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface InGameLeaderboardProps {
  gameId: GameId;
  entries: LeaderboardEntry[];
  currentScore: number;
  maxRows?: number;
  className?: string;
}

const MEDAL_STYLES = [
  'bg-amber-400 text-slate-950',
  'bg-slate-200 text-slate-950',
  'bg-orange-400 text-slate-950',
];

/**
 * Compact Right-Side Live Game Leaderboard Panel.
 * Displays the top scores for the active game and computes the player's live rank in real time.
 */
export function InGameLeaderboard({
  gameId,
  entries,
  currentScore,
  maxRows = 6,
  className = '',
}: InGameLeaderboardProps) {
  const gameEntries = entries
    .filter((e) => e.gameId === gameId)
    .sort((a, b) => b.score - a.score);

  const topEntries = gameEntries.slice(0, maxRows);
  const roundedScore = Math.max(0, Math.round(currentScore));

  // Compute live rank among existing entries
  let liveRank = 1;
  for (const entry of gameEntries) {
    if (entry.score > roundedScore) liveRank++;
    else break;
  }

  const nextToBeat = liveRank > 1 ? gameEntries[liveRank - 2] : null;
  const gapToNext = nextToBeat ? Math.max(1, nextToBeat.score - roundedScore + 1) : 0;

  return (
    <aside
      aria-label="本项游戏实时排行榜"
      data-testid="in-game-leaderboard"
      className={`flex flex-col gap-3 p-4 rounded-2xl bg-[#071329]/92 border border-sky-400/35 shadow-[0_14px_34px_rgba(0,0,0,0.55)] ${className}`}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-sky-400/20">
        <div className="flex items-center gap-2 min-w-0">
          <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
          <h2 className="text-sm font-black text-white tracking-tight truncate">本项荣耀排行</h2>
        </div>
        <span className="font-mono-num text-[11px] font-extrabold text-amber-300 px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-400/35 shrink-0">
          TOP {maxRows}
        </span>
      </div>

      {/* Live Current Run Status */}
      <div className="p-2.5 rounded-xl bg-sky-500/15 border border-sky-400/40 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-bold text-sky-200 flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-amber-300" />
            本局实时
          </span>
          <span className="font-mono-num text-xs font-extrabold text-amber-300">
            {roundedScore > 0
              ? liveRank === 1
                ? '暂列榜首!'
                : `暂列第 ${liveRank} 名`
              : gameEntries.length === 0
              ? '虚位以待'
              : `暂列第 ${liveRank} 名`}
          </span>
        </div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="font-mono-num text-xl font-black text-white leading-none">
            {roundedScore.toLocaleString()}
          </span>
          <span className="text-[11px] text-slate-300 truncate">
            {nextToBeat
              ? `距第${liveRank - 1}名差 ${gapToNext}`
              : gameEntries.length === 0
              ? roundedScore > 0
                ? '即将创造首个纪录'
                : '冲刺首个纪录'
              : '已领跑全场'}
          </span>
        </div>
      </div>

      {/* Ranked Entries or Clean Empty State */}
      {topEntries.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-3 py-6 rounded-xl border border-dashed border-sky-400/25 bg-[#0B1B38]/45 gap-2">
          <Trophy className="w-7 h-7 text-amber-300/65" />
          <div className="text-xs font-bold text-slate-200">暂无上榜记录</div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            完成本局挑战，立即登上本项榜首！
          </p>
        </div>
      ) : (
        <ol className="flex flex-col gap-1.5 flex-1 overflow-y-auto pr-0.5">
          {topEntries.map((entry, idx) => {
            const isTop3 = idx < 3;
            return (
              <li
                key={entry.id}
                className={`px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 border transition-colors ${
                  idx === 0
                    ? 'bg-amber-400/12 border-amber-400/40'
                    : 'bg-[#0B1B38]/85 border-slate-700/60'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-md font-mono-num text-[11px] font-black flex items-center justify-center shrink-0 ${
                      isTop3 ? MEDAL_STYLES[idx] : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {idx === 0 ? <Crown className="w-3 h-3" /> : idx + 1}
                  </span>
                  <PlayerAvatar
                    name={entry.playerName}
                    color={entry.avatarColor}
                    avatarDataUrl={entry.avatarDataUrl}
                    className="w-8 h-8"
                    radiusClassName="rounded-lg"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{entry.playerName}</div>
                    <div className="text-[10px] text-slate-400 truncate">{entry.detailText}</div>
                  </div>
                </div>
                <span
                  className={`font-mono-num text-xs font-extrabold shrink-0 ${
                    idx === 0 ? 'text-amber-300' : 'text-sky-300'
                  }`}
                >
                  {entry.score.toLocaleString()}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </aside>
  );
}
