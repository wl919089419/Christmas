import { useState } from 'react';
import { Award, ChevronLeft, ChevronRight, RotateCcw, Star, Trophy, X } from 'lucide-react';
import { GAME_CATALOG, type GameId, type LeaderboardEntry } from '../game/types';
import { PlayerAvatar } from './PlayerAvatar';

interface LeaderboardModalProps {
  entries: LeaderboardEntry[];
  initialFilter?: GameId | 'all';
  highlightEntryId?: string | null;
  onClose: () => void;
  onClearLeaderboard: () => void;
}

const FILTER_TABS: Array<{ id: GameId | 'all'; label: string }> = [
  { id: 'all', label: '校区总榜' },
  { id: 'whack', label: '圣诞打地鼠' },
  { id: 'klotski', label: '拼图华容道' },
  { id: 'slash', label: '极客光刃' },
];

const PAGE_SIZE = 5;

export function LeaderboardModal({
  entries,
  initialFilter = 'all',
  highlightEntryId = null,
  onClose,
  onClearLeaderboard,
}: LeaderboardModalProps) {
  const [filter, setFilter] = useState<GameId | 'all'>(initialFilter);
  const [pageIdx, setPageIdx] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);

  const filtered =
    filter === 'all' ? entries : entries.filter((e) => e.gameId === filter);
  const topThree = filtered.slice(0, 3);
  const restAll = filtered.slice(3);
  const totalPages = Math.max(1, Math.ceil(restAll.length / PAGE_SIZE));
  const safePage = Math.min(pageIdx, totalPages - 1);
  const restPage = restAll.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const getGameName = (gameId: GameId) =>
    GAME_CATALOG.find((g) => g.id === gameId)?.title ?? gameId;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="玛酷10周年荣耀排行榜"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#040914]/88 px-4 py-6"
    >
      <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-3xl bg-[#0B1933] border-2 border-amber-400/55 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-sky-400/20 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-amber-400/20 border border-amber-400/50 flex items-center justify-center text-amber-300">
              <Trophy className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-black text-white">
                玛酷 10周年 · 圣诞荣耀排行榜
              </h2>
              <p className="text-xs text-slate-300">
                实时记录校区小极客闯关高分 · 隔空悬停标签或翻页键即可浏览
              </p>
            </div>
          </div>

          <button
            type="button"
            data-dwell-id="lb-close"
            data-dwell-ms="800"
            aria-label="关闭排行榜"
            onClick={onClose}
            className="h-11 px-4 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white font-bold text-sm flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
            关闭
          </button>
        </div>

        {/* Interactive Game Filter Tabs (100% Camera-Dwell Operable) */}
        <div className="px-6 pt-4 pb-2 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-[#060E1E] border border-slate-700/80">
            {FILTER_TABS.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-dwell-id={`lb-tab-${tab.id}`}
                  data-dwell-ms="780"
                  onClick={() => {
                    setFilter(tab.id);
                    setPageIdx(0);
                  }}
                  className={`h-10 px-4 rounded-xl text-xs sm:text-sm font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    active ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {entries.length > 0 && (
            <div className="flex items-center gap-2">
              {confirmReset ? (
                <>
                  <button
                    type="button"
                    data-dwell-id="lb-reset-confirm"
                    data-dwell-ms="950"
                    onClick={() => {
                      onClearLeaderboard();
                      setConfirmReset(false);
                      setPageIdx(0);
                    }}
                    className="h-9 px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer"
                  >
                    确认清空全部记录
                  </button>
                  <button
                    type="button"
                    data-dwell-id="lb-reset-cancel"
                    data-dwell-ms="800"
                    onClick={() => setConfirmReset(false)}
                    className="h-9 px-3 rounded-xl bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                  >
                    取消
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  data-dwell-id="lb-reset-open"
                  data-dwell-ms="1100"
                  onClick={() => setConfirmReset(true)}
                  className="h-9 px-3 rounded-xl bg-[#071126] border border-slate-700 hover:border-slate-500 text-slate-400 hover:text-slate-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  清空排行榜
                </button>
              )}
            </div>
          )}
        </div>

        {/* Podium + Paginated Ranked List (Zero Mouse Wheel Needed!) */}
        <div className="px-6 py-4 overflow-y-auto flex-1 space-y-4">
          {filtered.length === 0 ? (
            <div
              data-testid="leaderboard-empty-state"
              className="py-16 flex flex-col items-center justify-center text-center gap-3"
            >
              <div className="w-16 h-16 rounded-2xl bg-sky-500/10 border border-sky-400/30 flex items-center justify-center text-amber-300/80">
                <Trophy className="w-8 h-8" />
              </div>
              <div className="text-lg font-black text-white">当前榜单虚位以待</div>
              <p className="text-sm text-slate-400">
                暂无上榜记录，快去挑战体感游戏拿下校区第一名吧！
              </p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                {topThree.map((entry, idx) => {
                  const rankColors = ['#FBBF24', '#CBD5E1', '#F97316'];
                  const isHighlighted = entry.id === highlightEntryId;
                  return (
                    <div
                      key={entry.id}
                      className={`rounded-2xl p-4 bg-[#071226] border-2 flex flex-col items-center text-center ${
                        isHighlighted ? 'border-sky-300' : 'border-slate-700/80'
                      }`}
                      style={
                        idx === 0 && !isHighlighted
                          ? { borderColor: 'rgba(251, 191, 36, 0.7)' }
                          : undefined
                      }
                    >
                      <div
                        className="text-xs font-black tracking-wider flex items-center gap-1"
                        style={{ color: rankColors[idx] }}
                      >
                        <Award className="w-4 h-4" />
                        第 {idx + 1} 名
                      </div>

                      <PlayerAvatar
                        name={entry.playerName}
                        color={entry.avatarColor}
                        avatarDataUrl={entry.avatarDataUrl}
                        className="w-16 h-16 mt-2.5"
                      />

                      <div className="text-base font-black text-white mt-2 truncate max-w-full">
                        {entry.playerName}
                      </div>
                      <div className="text-xs text-slate-400 mt-0.5">
                        {getGameName(entry.gameId)} · {entry.detailText}
                      </div>

                      <div className="font-mono-num text-2xl font-black text-amber-300 mt-2">
                        {entry.score.toLocaleString()}
                      </div>
                    </div>
                  );
                })}
              </div>

              {restPage.length > 0 && (
                <div className="rounded-2xl bg-[#071226] border border-slate-700/70 divide-y divide-slate-800/90">
                  {restPage.map((entry, idx) => {
                    const rank = 4 + safePage * PAGE_SIZE + idx;
                    const isHighlighted = entry.id === highlightEntryId;
                    return (
                      <div
                        key={entry.id}
                        className={`px-4 py-2.5 flex items-center justify-between gap-4 ${
                          isHighlighted ? 'bg-sky-500/15' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="font-mono-num w-7 text-sm font-black text-slate-400 shrink-0">
                            #{rank}
                          </span>
                          <PlayerAvatar
                            name={entry.playerName}
                            color={entry.avatarColor}
                            avatarDataUrl={entry.avatarDataUrl}
                            className="w-9 h-9"
                            radiusClassName="rounded-xl"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-white truncate">
                              {entry.playerName}
                            </div>
                            <div className="text-xs text-slate-400 truncate">
                              {getGameName(entry.gameId)} · {entry.ageTier} · {entry.detailText}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-4 shrink-0">
                          <div className="hidden sm:flex items-center gap-0.5">
                            {[1, 2, 3].map((s) => (
                              <Star
                                key={s}
                                className={`w-3.5 h-3.5 ${
                                  s <= entry.stars
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-mono-num text-lg font-black text-sky-300 w-20 text-right">
                            {entry.score.toLocaleString()}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Hands-free Camera Dwell Pagination when > 8 entries */}
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-1">
                  <button
                    type="button"
                    data-dwell-id="lb-prev-page"
                    data-dwell-ms="780"
                    disabled={safePage === 0}
                    onClick={() => setPageIdx((p) => Math.max(0, p - 1))}
                    className="h-10 px-4 rounded-xl bg-[#071226] border border-sky-400/40 disabled:opacity-40 text-sky-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    上一页
                  </button>
                  <span className="font-mono-num text-xs font-bold text-slate-300">
                    {safePage + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    data-dwell-id="lb-next-page"
                    data-dwell-ms="780"
                    disabled={safePage >= totalPages - 1}
                    onClick={() => setPageIdx((p) => Math.min(totalPages - 1, p + 1))}
                    className="h-10 px-4 rounded-xl bg-[#071226] border border-sky-400/40 disabled:opacity-40 text-sky-100 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    下一页
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
