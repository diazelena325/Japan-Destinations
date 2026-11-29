import { TrainFront } from 'lucide-react';
import { DESTINATIONS } from '../engine/constants';
import { ShinkansenTransitState } from '../types/explorer';

interface ShinkansenTransitBannerProps {
  transit: ShinkansenTransitState;
  onSkip: () => void;
}

export function ShinkansenTransitBanner({ transit, onSkip }: ShinkansenTransitBannerProps) {
  if (!transit.active) return null;

  const fromName = DESTINATIONS[transit.fromId].name;
  const toName = DESTINATIONS[transit.toId].name;
  const pct = Math.min(100, Math.max(0, Math.round(transit.progress * 100)));

  const phaseLabel =
    transit.phase === 'departing'
      ? 'Departing station'
      : transit.phase === 'riding'
        ? 'Cruising on Shinkansen'
        : 'Arriving at destination';

  return (
    <div className="fixed top-20 left-1/2 -translate-x-1/2 z-30 w-[min(460px,92vw)] rounded-xl bg-[#0b101b]/92 border border-sky-400/35 px-4 py-3 shadow-2xl">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/20 border border-sky-400/30 text-sky-300">
            <TrainFront className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-medium text-sky-300">{phaseLabel}</div>
            <div className="font-display text-sm font-semibold text-slate-50 truncate">
              {fromName} <span aria-hidden="true">→</span> {toName}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="font-mono-tabular text-base font-semibold text-white">
              {Math.round(transit.speedKmh)} <span className="text-xs font-normal text-slate-400">km/h</span>
            </div>
          </div>
          <button
            type="button"
            onClick={onSkip}
            className="rounded-lg bg-slate-800 border border-white/12 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Skip
          </button>
        </div>
      </div>

      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
        <div
          className="h-full rounded-full bg-sky-400 transition-transform duration-100 ease-out origin-left"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
