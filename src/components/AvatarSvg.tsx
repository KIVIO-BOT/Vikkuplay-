import React from 'react';
import { AvatarConfig } from '../types/vikku';
import { DEFAULT_AVATAR_CONFIG } from '../data/catalog';

interface AvatarSvgProps {
  config?: Partial<AvatarConfig>;
  size?: number;
  speakingLevel?: number; // 0..1 from real WebRTC AnalyserNode
  className?: string;
}

const FRAME_STYLES: Record<string, { stroke: string; stroke2: string }> = {
  frame_slate: { stroke: '#475569', stroke2: '#334155' },
  frame_violet: { stroke: '#8B5CF6', stroke2: '#6366F1' },
  frame_cyber: { stroke: '#3B82F6', stroke2: '#06B6D4' },
  frame_rose: { stroke: '#EC4899', stroke2: '#F43F5E' },
  frame_gold: { stroke: '#F59E0B', stroke2: '#FBBF24' },
};

export const AvatarSvg: React.FC<AvatarSvgProps> = ({
  config,
  size = 56,
  speakingLevel = 0,
  className = '',
}) => {
  const c: AvatarConfig = { ...DEFAULT_AVATAR_CONFIG, ...(config || {}) };
  const frame = FRAME_STYLES[c.frame] || FRAME_STYLES.frame_violet;
  const isSpeaking = speakingLevel > 0.08;
  const uid = React.useId().replace(/:/g, '');

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${className}`}
      style={{ width: size, height: size }}
    >
      {isSpeaking && (
        <span
          className="absolute inset-0 rounded-full border-2 border-emerald-400 transition-transform duration-100 pointer-events-none"
          style={{
            transform: `scale(${1 + Math.min(0.24, speakingLevel * 0.25)})`,
            opacity: Math.min(0.95, 0.45 + speakingLevel),
          }}
        />
      )}
      <svg
        viewBox="0 0 120 120"
        width={size}
        height={size}
        className="rounded-full overflow-hidden block"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`frame_${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={frame.stroke} />
            <stop offset="100%" stopColor={frame.stroke2} />
          </linearGradient>
          <clipPath id={`clip_${uid}`}>
            <circle cx="60" cy="60" r="54" />
          </clipPath>
        </defs>

        {/* Outer Profile Frame Ring */}
        <circle cx="60" cy="60" r="58" fill={`url(#frame_${uid})`} />
        <circle cx="60" cy="60" r="54" fill={c.bgColor} />

        <g clipPath={`url(#clip_${uid})`}>
          {/* Subtle radial highlight */}
          <circle cx="60" cy="46" r="40" fill="#FFFFFF" fillOpacity="0.06" />

          {/* Outfit / Shoulders */}
          {c.outfit === 'outfit_hoodie' && (
            <g>
              <path d="M22 122 C24 88 38 80 60 80 C82 80 96 88 98 122 Z" fill={c.outfitColor} />
              <path d="M44 82 Q60 96 76 82" fill="none" stroke="#FFFFFF" strokeOpacity="0.28" strokeWidth="3" strokeLinecap="round" />
              <line x1="51" y1="88" x2="51" y2="106" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />
              <line x1="69" y1="88" x2="69" y2="106" stroke="#FFFFFF" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />
            </g>
          )}
          {c.outfit === 'outfit_jacket' && (
            <g>
              <path d="M22 122 C24 88 38 80 60 80 C82 80 96 88 98 122 Z" fill={c.outfitColor} />
              <path d="M49 81 L54 120 L66 120 L71 81 Z" fill="#0F172A" />
              <path d="M40 84 L50 100 L44 103 Z" fill="#FFFFFF" fillOpacity="0.2" />
              <path d="M80 84 L70 100 L76 103 Z" fill="#FFFFFF" fillOpacity="0.2" />
            </g>
          )}
          {c.outfit === 'outfit_jersey' && (
            <g>
              <path d="M22 122 C24 88 38 80 60 80 C82 80 96 88 98 122 Z" fill={c.outfitColor} />
              <path d="M44 81 L60 95 L76 81" fill="none" stroke="#FFFFFF" strokeWidth="3.5" strokeLinejoin="round" />
              <rect x="52" y="99" width="16" height="14" rx="3" fill="#FFFFFF" fillOpacity="0.22" />
            </g>
          )}
          {c.outfit === 'outfit_blazer' && (
            <g>
              <path d="M22 122 C24 88 38 80 60 80 C82 80 96 88 98 122 Z" fill="#1E293B" />
              <path d="M47 81 L60 112 L73 81 Z" fill="#F8FAFC" />
              <path d="M57 88 L63 88 L61 112 L59 112 Z" fill={c.outfitColor} />
            </g>
          )}
          {c.outfit === 'outfit_mech' && (
            <g>
              <path d="M20 122 L28 84 L46 78 L74 78 L92 84 L100 122 Z" fill={c.outfitColor} />
              <path d="M36 86 L60 98 L84 86" fill="none" stroke="#38BDF8" strokeWidth="2.8" />
              <circle cx="60" cy="104" r="5" fill="#38BDF8" />
            </g>
          )}

          {/* Neck */}
          <rect x="52" y="69" width="16" height="16" rx="6" fill={c.skinColor} />
          <path d="M52 75 Q60 80 68 75 L68 69 L52 69 Z" fill="#000000" fillOpacity="0.14" />

          {/* Back Hair (for long styles) */}
          {c.hairStyle === 'hair_bob' && (
            <path d="M31 54 C31 30 89 30 89 54 L91 79 C84 82 76 76 76 68 L44 68 C44 76 36 82 29 79 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_ponytail' && (
            <path d="M74 36 C96 34 100 62 90 80 C84 74 82 58 76 48 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_curls' && (
            <g fill={c.hairColor}>
              <circle cx="35" cy="48" r="12" />
              <circle cx="85" cy="48" r="12" />
              <circle cx="33" cy="64" r="10" />
              <circle cx="87" cy="64" r="10" />
            </g>
          )}

          {/* Ears */}
          <circle cx="37" cy="57" r="5.5" fill={c.skinColor} />
          <circle cx="83" cy="57" r="5.5" fill={c.skinColor} />

          {/* Head */}
          <rect x="38" y="32" width="44" height="46" rx="21" fill={c.skinColor} />

          {/* Eyes & Smile */}
          <circle cx="51" cy="55" r="3.2" fill="#0F172A" />
          <circle cx="69" cy="55" r="3.2" fill="#0F172A" />
          <circle cx="52.1" cy="53.8" r="1" fill="#FFFFFF" />
          <circle cx="70.1" cy="53.8" r="1" fill="#FFFFFF" />
          <path d="M53 65 Q60 70 67 65" fill="none" stroke="#0F172A" strokeOpacity="0.72" strokeWidth="2.3" strokeLinecap="round" />

          {/* Front Hair */}
          {c.hairStyle === 'hair_sleek' && (
            <path d="M36 51 C36 28 84 26 84 51 C76 40 62 38 49 42 C42 44 39 48 36 51 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_spiky' && (
            <path d="M36 50 L34 36 L44 40 L48 22 L58 34 L66 19 L73 35 L85 28 L83 50 C74 41 46 41 36 50 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_bob' && (
            <path d="M35 48 C36 26 84 26 85 48 C74 37 46 37 35 48 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_wave' && (
            <path d="M35 50 C34 25 84 22 85 49 C78 36 58 32 45 45 C40 48 38 50 35 50 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_ponytail' && (
            <path d="M36 48 C36 26 84 26 84 48 C72 37 48 37 36 48 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_mohawk' && (
            <path d="M51 42 L53 16 L60 22 L67 16 L69 42 Z" fill={c.hairColor} />
          )}
          {c.hairStyle === 'hair_curls' && (
            <g fill={c.hairColor}>
              <circle cx="44" cy="34" r="10" />
              <circle cx="60" cy="30" r="11" />
              <circle cx="76" cy="34" r="10" />
            </g>
          )}

          {/* Accessories */}
          {c.accessory === 'acc_headphones' && (
            <g>
              <path d="M33 56 C33 27 87 27 87 56" fill="none" stroke="#E2E8F0" strokeWidth="4.5" strokeLinecap="round" />
              <rect x="28" y="48" width="9" height="17" rx="4.5" fill="#7C3AED" stroke="#E2E8F0" strokeWidth="1.5" />
              <rect x="83" y="48" width="9" height="17" rx="4.5" fill="#7C3AED" stroke="#E2E8F0" strokeWidth="1.5" />
            </g>
          )}
          {c.accessory === 'acc_shades' && (
            <g>
              <rect x="42" y="49" width="15" height="10" rx="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
              <rect x="63" y="49" width="15" height="10" rx="3" fill="#0F172A" stroke="#38BDF8" strokeWidth="1.5" />
              <line x1="57" y1="53" x2="63" y2="53" stroke="#38BDF8" strokeWidth="1.8" />
            </g>
          )}
          {c.accessory === 'acc_visor' && (
            <g>
              <rect x="40" y="48" width="40" height="11" rx="5.5" fill="#3B82F6" fillOpacity="0.65" stroke="#93C5FD" strokeWidth="1.5" />
            </g>
          )}
          {c.accessory === 'acc_cat_ears' && (
            <g>
              <polygon points="36,36 42,16 53,30" fill="#EC4899" />
              <polygon points="40,33 43,21 50,30" fill="#FCE7F3" />
              <polygon points="84,36 78,16 67,30" fill="#EC4899" />
              <polygon points="80,33 77,21 70,30" fill="#FCE7F3" />
            </g>
          )}
          {c.accessory === 'acc_crown' && (
            <g>
              <polygon points="42,31 46,16 54,24 60,13 66,24 74,16 78,31" fill="#F59E0B" stroke="#FEF08A" strokeWidth="1.4" strokeLinejoin="round" />
              <circle cx="60" cy="24" r="2.2" fill="#EC4899" />
            </g>
          )}
        </g>
      </svg>
    </div>
  );
};
