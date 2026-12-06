import React from 'react';
import { Check, HelpCircle, Sparkles } from 'lucide-react';
import { ThemeDTO } from '../api/client';

interface TubeViewProps {
  index: number;
  visibleCells: number[]; // bottom -> top; -1 means hidden '?'
  capacity: number;
  theme: ThemeDTO;
  isDarkStage?: boolean;
  selected?: boolean;
  isHintSrc?: boolean;
  isHintDst?: boolean;
  isComplete?: boolean;
  justCompleted?: boolean;
  isReceivingPour?: boolean;
  receivingColor?: string;
  flyStyle?: React.CSSProperties;
  isFlying?: boolean;
  onClick?: () => void;
  compact?: boolean;
  label?: string;
  tubeRef?: (el: HTMLDivElement | null) => void;
}

const SPARKLE_OFFSETS = [
  { sx: '-32px', sy: '-36px', color: '#F59E0B' },
  { sx: '30px', sy: '-40px', color: '#38BDF8' },
  { sx: '-42px', sy: '-8px', color: '#EC4899' },
  { sx: '40px', sy: '-12px', color: '#10B981' },
  { sx: '0px', sy: '-48px', color: '#A855F7' },
  { sx: '-18px', sy: '-44px', color: '#F97316' },
  { sx: '20px', sy: '-34px', color: '#FACC15' },
];

export const TubeView: React.FC<TubeViewProps> = ({
  index,
  visibleCells,
  capacity,
  theme,
  isDarkStage = false,
  selected = false,
  isHintSrc = false,
  isHintDst = false,
  isComplete = false,
  justCompleted = false,
  isReceivingPour = false,
  receivingColor = '#38BDF8',
  flyStyle,
  isFlying = false,
  onClick,
  compact = false,
  label,
  tubeRef,
}) => {
  const widthClass = compact ? 'w-12 h-36' : 'w-[66px] sm:w-[74px] h-44 sm:h-48';
  const rimWidthClass = compact ? 'w-14' : 'w-[76px] sm:w-[84px]';

  // Crisp glass outline that looks tactile & clear on both sunlit light stages and dark custom themes
  const styleBorder =
    theme.tube_style === 'neon'
      ? 'border-cyan-400 shadow-[0_0_20px_rgba(34,211,238,0.35)] bg-white/10'
      : theme.tube_style === 'potion'
        ? isDarkStage
          ? 'border-amber-300/80 shadow-[0_8px_20px_rgba(251,191,36,0.22)] bg-white/10'
          : 'border-amber-500/70 shadow-[0_10px_22px_rgba(180,83,9,0.14)] bg-white/55'
        : theme.tube_style === 'boba'
          ? isDarkStage
            ? 'border-amber-200/80 rounded-b-2xl bg-white/10'
            : 'border-amber-700/35 rounded-b-2xl shadow-[0_10px_20px_rgba(120,53,15,0.12)] bg-white/60'
          : isDarkStage
            ? 'border-slate-200/60 shadow-[0_12px_24px_rgba(0,0,0,0.45)] bg-white/[0.08]'
            : 'border-sky-900/25 shadow-[0_12px_24px_rgba(30,64,175,0.12),inset_0_0_0_2px_rgba(255,255,255,0.65)] bg-white/55';

  const ringClass =
    isHintSrc || isHintDst
      ? 'tube-hint-ring border-amber-400'
      : isReceivingPour
        ? 'ring-2 ring-sky-400/80 border-sky-400'
        : selected
          ? 'ring-3 ring-sky-400/85 border-sky-500'
          : '';

  const slots = Array.from({ length: capacity }, (_, i) => visibleCells[i] ?? null);
  const topFilledIdx = visibleCells.length - 1;

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative flex flex-col items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-2xl p-1 select-none cursor-pointer ${
        isFlying ? 'z-40' : 'z-10'
      }`}
      aria-label={`Tube ${index + 1}`}
    >
      {/* Anchor element measured by getBoundingClientRect — never shifts layout */}
      <div ref={tubeRef} className="relative">
        {/* Moving vessel wrapper */}
        <div
          style={flyStyle}
          className={`relative will-change-transform ${
            isFlying
              ? ''
              : `transition-transform duration-200 ease-out ${
                  selected ? 'tube-selected-lift' : 'group-hover:-translate-y-1.5'
                }`
          }`}
        >
          {/* Cute wooden cork stopper when tube is complete */}
          {isComplete && !compact && (
            <div className="cork-pop pointer-events-none absolute -top-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
              <div className="h-4 w-9 rounded-t-md bg-gradient-to-b from-amber-300 via-amber-500 to-amber-700 border border-amber-800/40 shadow-sm" />
            </div>
          )}

          {/* Top glass lip / rim */}
          <div
            className={`relative z-10 mx-auto h-3 rounded-full border-2 transition-colors ${rimWidthClass} ${
              theme.tube_style === 'potion'
                ? 'bg-amber-200/80 border-amber-500/60'
                : theme.tube_style === 'neon'
                  ? 'bg-cyan-400/25 border-cyan-300'
                  : isDarkStage
                    ? 'bg-white/20 border-white/45'
                    : 'bg-white/90 border-sky-900/20 shadow-sm'
            }`}
          />

          {/* Glass vessel body */}
          <div
            className={`relative mx-auto -mt-1 flex flex-col-reverse overflow-hidden border-[2.5px] border-t-0 backdrop-blur-[2px] px-1 pb-1.5 pt-2.5 ${
              theme.tube_style === 'boba' ? 'rounded-b-2xl' : 'rounded-b-full'
            } ${widthClass} ${styleBorder} ${ringClass}`}
          >
            {/* Liquid segments (bottom -> top) */}
            {slots.map((colorId, slotIdx) => {
              if (colorId === null) {
                return <div key={slotIdx} className="h-1/4 w-full" />;
              }
              const isHidden = colorId === -1;
              const bgColor = isHidden ? '#64748B' : theme.palette[colorId % theme.palette.length];
              const isBottom = slotIdx === 0;
              const isTopFilled = slotIdx === topFilledIdx;

              return (
                <div
                  key={slotIdx}
                  style={{
                    backgroundColor: bgColor,
                    backgroundImage: isHidden
                      ? 'repeating-linear-gradient(45deg, rgba(255,255,255,0.12) 0 6px, transparent 6px 12px)'
                      : 'linear-gradient(90deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.04) 45%, rgba(0,0,0,0.12) 100%)',
                  }}
                  className={`relative flex h-1/4 w-full items-center justify-center transition-all duration-300 ease-out ${
                    isBottom ? (theme.tube_style === 'boba' ? 'rounded-b-xl' : 'rounded-b-full') : ''
                  } ${
                    isTopFilled
                      ? 'rounded-t-[7px] border-t-2 border-white/55'
                      : 'border-t border-white/15'
                  }`}
                >
                  {/* Soft glossy top meniscus highlight */}
                  {isTopFilled && !isHidden && (
                    <div className="pointer-events-none absolute top-0.5 inset-x-1.5 h-1 rounded-full bg-white/40" />
                  )}

                  {/* Subtle rising bubbles */}
                  {!isHidden && isTopFilled && !compact && (
                    <span className="liquid-bubble pointer-events-none absolute right-2 bottom-1 h-1.5 w-1.5 rounded-full bg-white/55" />
                  )}

                  {isHidden && <HelpCircle className="h-4 w-4 text-white/95 drop-shadow-sm" />}
                </div>
              );
            })}

            {/* Splash droplets when receiving liquid */}
            {isReceivingPour && (
              <div className="pointer-events-none absolute inset-x-0 top-3 flex justify-center z-20">
                <span
                  style={{ backgroundColor: receivingColor, '--tx': '-14px', '--ty': '-16px' } as React.CSSProperties}
                  className="splash-droplet h-2 w-2 rounded-full"
                />
                <span
                  style={{ backgroundColor: receivingColor, '--tx': '15px', '--ty': '-18px', animationDelay: '0.1s' } as React.CSSProperties}
                  className="splash-droplet h-2 w-2 rounded-full"
                />
                <span
                  style={{ backgroundColor: receivingColor, '--tx': '2px', '--ty': '-22px', animationDelay: '0.2s' } as React.CSSProperties}
                  className="splash-droplet h-1.5 w-1.5 rounded-full"
                />
              </div>
            )}

            {/* Glass specular vertical reflection */}
            <div className="pointer-events-none absolute left-1.5 top-3 bottom-5 w-2 rounded-full bg-gradient-to-b from-white/75 via-white/30 to-transparent" />
            <div className="pointer-events-none absolute right-1.5 top-6 bottom-8 w-0.5 rounded-full bg-white/30" />

            {/* Complete checkmark pill */}
            {isComplete && (
              <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center z-20">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow-md ring-2 ring-white">
                  <Check className="h-3.5 w-3.5 stroke-[3]" />
                </span>
              </div>
            )}
          </div>

          {/* Sparkle celebration burst on completing tube */}
          {justCompleted && (
            <div className="pointer-events-none absolute top-4 left-1/2 z-30">
              {SPARKLE_OFFSETS.map((p, i) => (
                <span
                  key={i}
                  style={{ '--sx': p.sx, '--sy': p.sy, color: p.color } as React.CSSProperties}
                  className="sparkle-particle absolute -left-2 -top-2"
                >
                  <Sparkles className="h-4 w-4 fill-current" />
                </span>
              ))}
            </div>
          )}

          {/* Hint badge */}
          {(isHintSrc || isHintDst) && (
            <span className="absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-400 border-2 border-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-900 shadow-md">
              {isHintSrc ? 'RÓT TỪ ĐÂY' : 'ĐỔ VÀO ĐÂY'}
            </span>
          )}
        </div>

        {/* Soft grounding floor shadow (fades out while tube is flying) */}
        <div
          className={`mx-auto mt-1.5 h-2 rounded-full transition-all duration-200 ${
            compact ? 'w-10' : 'w-14'
          } ${
            isFlying
              ? 'opacity-10 scale-75'
              : selected
                ? 'opacity-25 scale-90 bg-slate-900/25 blur-[2px]'
                : 'opacity-45 bg-slate-900/20 blur-[2px]'
          }`}
        />
      </div>

      <span
        className={`text-[11px] font-bold transition-colors ${
          isDarkStage
            ? 'text-slate-300 group-hover:text-white'
            : 'text-slate-600 group-hover:text-slate-900'
        }`}
      >
        {label ?? `#${index + 1}`}
      </span>
    </button>
  );
};
