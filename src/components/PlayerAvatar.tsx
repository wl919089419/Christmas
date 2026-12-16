import { MASCOT_AVATAR_ART } from '../game/types';

interface PlayerAvatarProps {
  name: string;
  color: string;
  avatarDataUrl?: string | null;
  className?: string;
  radiusClassName?: string;
  borderClassName?: string;
}

/**
 * Renders the player's captured webcam victory selfie if available,
 * or a distinct festive cyber-robot / COOL mascot portrait based on player callsign.
 */
export function PlayerAvatar({
  name,
  color,
  avatarDataUrl,
  className = 'w-16 h-16',
  radiusClassName = 'rounded-2xl',
  borderClassName = 'border-2',
}: PlayerAvatarProps) {
  if (avatarDataUrl) {
    return (
      <div
        className={`${className} ${radiusClassName} overflow-hidden ${borderClassName} shrink-0 bg-[#071226]`}
        style={{ borderColor: color }}
      >
        <img src={avatarDataUrl} alt={`${name}头像`} className="w-full h-full object-cover" />
      </div>
    );
  }

  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  }
  const variant = hash % 4;

  if (variant === 0) {
    return (
      <div
        className={`${className} ${radiusClassName} overflow-hidden ${borderClassName} shrink-0 bg-[#071226]`}
        style={{ borderColor: color }}
      >
        <img
          src={MASCOT_AVATAR_ART}
          alt={`${name}头像`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      role="img"
      aria-label={`${name}头像`}
      className={`${className} ${radiusClassName} overflow-hidden ${borderClassName} shrink-0 bg-[#0A1833] flex items-center justify-center`}
      style={{ borderColor: color }}
    >
      <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
        <rect width="64" height="64" fill="#09162E" />
        <circle cx="32" cy="36" r="24" fill={color} opacity="0.18" />
        {variant === 1 && (
          <>
            {/* Cyber Snowman Bot */}
            <circle cx="32" cy="37" r="16" fill="#E0F2FE" stroke="#0369A1" strokeWidth="2" />
            <rect x="13" y="30" width="5" height="12" rx="2.5" fill={color} />
            <rect x="46" y="30" width="5" height="12" rx="2.5" fill={color} />
            <circle cx="26" cy="34" r="2.5" fill="#0F172A" />
            <circle cx="38" cy="34" r="2.5" fill="#0F172A" />
            <polygon points="32,37 40,40 32,42" fill="#F97316" />
            <path d="M20 22 Q32 8 46 19 L43 23 Z" fill="#EF3E4A" />
            <rect x="18" y="20" width="28" height="4.5" rx="2.2" fill="#FFFFFF" />
          </>
        )}
        {variant === 2 && (
          <>
            {/* Cyber Reindeer Mecha */}
            <path d="M22 22 L15 11 M18 16 L12 16" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
            <path d="M42 22 L49 11 M46 16 L52 16" stroke="#FBBF24" strokeWidth="3" strokeLinecap="round" />
            <rect x="17" y="21" width="30" height="27" rx="9" fill="#F8FAFC" stroke="#0F172A" strokeWidth="2" />
            <rect x="21" y="26" width="22" height="12" rx="4" fill="#081832" />
            <circle cx="27" cy="32" r="2.5" fill="#38BDF8" />
            <circle cx="37" cy="32" r="2.5" fill="#38BDF8" />
            <circle cx="32" cy="42" r="3.5" fill="#EF3E4A" />
          </>
        )}
        {variant === 3 && (
          <>
            {/* Golden 10th Anniversary Star Bot */}
            <rect x="16" y="22" width="32" height="26" rx="8" fill="#1E293B" stroke="#FBBF24" strokeWidth="2.2" />
            <rect x="21" y="28" width="22" height="12" rx="4" fill="#060E1E" />
            <text
              x="32"
              y="37"
              textAnchor="middle"
              fill="#FBBF24"
              fontFamily="Outfit, sans-serif"
              fontWeight="900"
              fontSize="11"
            >
              10★
            </text>
            <line x1="32" y1="22" x2="32" y2="12" stroke="#FBBF24" strokeWidth="2.5" />
            <circle cx="32" cy="11" r="4" fill="#00A8E8" />
          </>
        )}
      </svg>
    </div>
  );
}
