import { Check, ChevronDown, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { DESTINATION_ORDER, DESTINATIONS } from '../engine/constants';
import { DestinationId } from '../types/explorer';

interface DestinationSwitcherProps {
  activeDestination: DestinationId;
  onSelect: (id: DestinationId) => void;
}

export function DestinationSwitcher({ activeDestination, onSelect }: DestinationSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeCfg = DESTINATIONS[activeDestination];

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div
      ref={containerRef}
      className="fixed top-4 right-4 md:right-auto md:left-1/2 md:-translate-x-1/2 z-20"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label="Choose destination"
        className="flex items-center gap-2.5 rounded-xl bg-[#0b101b]/90 border border-white/12 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-100 hover:bg-[#131a2b] transition-colors shadow-2xl whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
      >
        <MapPin className="h-3.5 w-3.5 text-amber-400 shrink-0" />
        <span className="font-display font-semibold">{activeCfg.name}</span>
        <span className="hidden sm:inline text-xs text-slate-400">
          · {activeCfg.regionLabel}
        </span>
        <ChevronDown
          className={`h-4 w-4 text-slate-400 transition-transform duration-150 shrink-0 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Japanese destinations"
          className="mt-2 w-[min(300px,calc(100vw-2rem))] rounded-xl bg-[#0b101b]/95 border border-white/14 p-1.5 shadow-2xl"
        >
          {DESTINATION_ORDER.map((id) => {
            const cfg = DESTINATIONS[id];
            const isActive = id === activeDestination;
            return (
              <li key={id} role="option" aria-selected={isActive}>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onSelect(id);
                  }}
                  className={`w-full flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-amber-400/15 text-amber-200'
                      : 'text-slate-200 hover:bg-white/8 hover:text-white'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-display text-xs sm:text-sm font-semibold truncate">
                      {cfg.name}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {cfg.regionLabel} · {cfg.maxAltitudeMeters.toLocaleString('en-US')} m
                    </div>
                  </div>
                  {isActive && <Check className="h-4 w-4 text-amber-400 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
