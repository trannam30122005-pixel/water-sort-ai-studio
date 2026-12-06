import React from 'react';
import { Check, HelpCircle } from 'lucide-react';
import { ThemeDTO } from '../api/client';

interface TubeViewProps {
  index: number;
  visibleCells: number[]; // bottom -> top; -1 means hidden '?'
  capacity: number;
  theme: ThemeDTO;
  selected?: boolean;
  isHintSrc?: boolean;
  isHintDst?: boolean;
  isPourSrc?: boolean;
  isPourDst?: boolean;
  isComplete?: boolean;
  onClick?: () => void;
  compact?: boolean;
  label?: string;
}

export const TubeView: React.FC<TubeViewProps> = ({
  index,
  visibleCells,
  capacity,
  theme,
  selected = false,
  isHintSrc = false,
  isHintDst = false,
  isPourSrc = false,
  isPourDst = false,
  isComplete = false,
  onClick,
  compact = false,
  label,
}) => {
  const widthClass = compact ? 'w-12 h-36' : 'w-16 sm:w-[70px] h-44 sm:h-48';
  const styleBorder =
    theme.tube_style === 'neon'
      ? 'border-cyan-400/70 shadow-[0_0_18px_rgba(34,211,238,0.25)]'
      : theme.tube_style === 'potion'
        ? 'border-amber-300/60 shadow-[0_0_16px_rgba(251,191,36,0.2)]'
        : theme.tube_style === 'boba'
          ? 'border-amber-200/70 rounded-b-2xl'
          : 'border-slate-200/45 shadow-lg shadow-black/40';

  const ringClass =
    isHintSrc || isHintDst
      ? 'tube-hint-ring border-yellow-300'
      : isPourDst
        ? 'ring-2 ring-emerald-400 border-emerald-300'
        : selected
          ? 'ring-2 ring-sky-400 border-sky-300'
          : '';

  const transformClass = isPourSrc
    ? 'tube-pouring-src'
    : selected
      ? 'tube-selected'
      : 'hover:-translate-y-1';

  const slots = Array.from({ length: capacity }, (_, i) => visibleCells[i] ?? null);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex flex-col items-center gap-1.5 focus:outline-none select-none cursor-pointer"
      aria-label={`Tube ${index + 1}`}
    >
      <div className={`relative transition-all duration-200 ease-out ${transformClass}`}>
        {/* Top lip / rim */}
        <div
          className={`mx-auto h-2.5 rounded-full border transition-colors ${
            compact ? 'w-14' : 'w-[74px] sm:w-[80px]'
          } ${
            theme.tube_style === 'potion'
              ? 'bg-amber-900/70 border-amber-300/60'
              : theme.tube_style === 'neon'
                ? 'bg-cyan-500/20 border-cyan-300/80'
                : 'bg-white/15 border-white/35'
          }`}
        />

        {/* Glass vessel body */}
        <div
          className={`relative mx-auto -mt-0.5 flex flex-col-reverse overflow-hidden border-2 border-t-0 bg-white/[0.06] backdrop-blur-sm px-1 pb-1.5 pt-2 ${
            theme.tube_style === 'boba' ? 'rounded-b-2xl' : 'rounded-b-full'
          } ${widthClass} ${styleBorder} ${ringClass}`}
        >
          {/* Liquid segments (bottom -> top) */}
          {slots.map((colorId, slotIdx) => {
            if (colorId === null) {
              return <div key={slotIdx} className="h-1/4 w-full" />;
            }
            const isHidden = colorId === -1;
            const bgColor = isHidden ? '#334155' : theme.palette[colorId % theme.palette.length];
            const isBottom = slotIdx === 0;
            const isTopFilled = slotIdx === visibleCells.length - 1;

            return (
              <div
                key={slotIdx}
                style={{
                  backgroundColor: bgColor,
                  boxShadow: isHidden ? 'inset 0 0 8px rgba(0,0,0,0.45)' : 'inset 0 4px 10px rgba(255,255,255,0.22)',
                }}
                className={`relative flex h-1/4 w-full items-center justify-center transition-all duration-200 ${
                  isBottom ? (theme.tube_style === 'boba' ? 'rounded-b-xl' : 'rounded-b-full') : ''
                } ${isTopFilled ? 'rounded-t-md border-t border-white/30' : 'border-t border-black/15'}`}
              >
                {isHidden && <HelpCircle className="h-4 w-4 text-slate-200/90" />}
              </div>
            );
          })}

          {/* Glass specular vertical highlight */}
          <div className="pointer-events-none absolute left-1.5 top-2 bottom-4 w-1.5 rounded-full bg-gradient-to-b from-white/40 via-white/15 to-transparent" />

          {/* Complete badge */}
          {isComplete && (
            <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-center">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white shadow">
                <Check className="h-3.5 w-3.5 stroke-[3]" />
              </span>
            </div>
          )}
        </div>

        {/* Hint arrow pill */}
        {(isHintSrc || isHintDst) && (
          <span className="absolute -top-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-yellow-400 px-2 py-0.5 text-[10px] font-bold text-slate-950 shadow">
            {isHintSrc ? 'POUR' : 'HERE'}
          </span>
        )}
      </div>

      <span className="text-[11px] font-medium text-slate-400 group-hover:text-slate-200">
        {label ?? `#${index + 1}`}
      </span>
    </button>
  );
};
