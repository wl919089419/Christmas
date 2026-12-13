/**
 * Bespoke inline SVG Title Emblem matching the Makcoo Robotics 10th Anniversary poster palette
 * (Electric Cyan #00A8E8, Festive Crimson #EF3E4A, Anniversary Gold #FBBF24) + Christmas motif.
 */
export function MakcooEmblem() {
  return (
    <div className="flex items-center gap-4">
      <svg
        viewBox="0 0 88 88"
        className="w-16 h-16 sm:w-20 sm:h-20 shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="gold10" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#D97706" />
          </linearGradient>
          <linearGradient id="splitRing" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00A8E8" />
            <stop offset="50%" stopColor="#00A8E8" />
            <stop offset="50.1%" stopColor="#EF3E4A" />
            <stop offset="100%" stopColor="#EF3E4A" />
          </linearGradient>
        </defs>

        {/* Outer dual-tone cyber crest */}
        <circle
          cx="44"
          cy="46"
          r="38"
          fill="#0A1731"
          stroke="url(#splitRing)"
          strokeWidth="4"
        />
        <circle
          cx="44"
          cy="46"
          r="31"
          fill="none"
          stroke="rgba(251, 191, 36, 0.45)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Festive Santa hat crest on top-right */}
        <path
          d="M46 11 C55 2, 71 6, 75 18 L66 21 C61 16, 52 15, 44 17 Z"
          fill="#EF3E4A"
          stroke="#7F1D1D"
          strokeWidth="1.5"
        />
        <rect x="43" y="14" width="24" height="6" rx="3" fill="#FFFFFF" />
        <circle cx="76" cy="19" r="4.5" fill="#FFFFFF" />

        {/* Big Golden 10 */}
        <text
          x="44"
          y="55"
          textAnchor="middle"
          fill="url(#gold10)"
          stroke="#78350F"
          strokeWidth="2"
          paintOrder="stroke fill"
          fontFamily="Outfit, sans-serif"
          fontWeight="900"
          fontSize="32"
        >
          10
        </text>
        <text
          x="44"
          y="70"
          textAnchor="middle"
          fill="#E0F2FE"
          fontFamily="Outfit, sans-serif"
          fontWeight="700"
          fontSize="9"
          letterSpacing="1.6"
        >
          MAKCOO
        </text>
      </svg>

      <div className="min-w-0">
        <div className="text-xs sm:text-sm font-bold text-amber-300 tracking-wide">
          玛酷机器人编程中心 · 10周年庆圣诞特别版
        </div>
        <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight text-balance">
          10年匠心 · 酷创未来
        </h1>
        <p className="text-xs sm:text-sm text-sky-200/85 mt-0.5">
          大厅摄像头体感互动站 · 挥手即可体验分龄科技闯关
        </p>
      </div>
    </div>
  );
}
