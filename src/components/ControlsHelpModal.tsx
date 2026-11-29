import { X } from 'lucide-react';
import { useEffect } from 'react';

interface ControlsHelpModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS = [
  { keys: 'W A S D / Arrows', action: 'Move explorer relative to active camera' },
  { keys: 'Shift', action: 'Sprint / brisk mountain pace' },
  { keys: 'Space', action: 'Hop / step-assist' },
  { keys: '1 / C', action: 'Chase third-person camera (drag to orbit)' },
  { keys: '2 / V', action: 'First-person camera (click for pointer lock or drag)' },
  { keys: '3 / O', action: 'Orbit Showroom diorama view' },
  { keys: 'Tab', action: 'Cycle camera presets' },
  { keys: 'E', action: 'Board Tokyo Skytree Tembo Shuttle when near pad' },
  { keys: '[ / ] or - / =', action: 'Scrub Time-of-Day lighting backward / forward' },
  { keys: 'R', action: 'Reset explorer to destination trailhead' },
  { keys: 'M', action: 'Mute / unmute procedural Web Audio' },
  { keys: 'H', action: 'Hide / show bottom control dock' },
];

export function ControlsHelpModal({ open, onClose }: ControlsHelpModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="controls-help-title"
        className="w-full max-w-lg rounded-2xl bg-[#0d1321] border border-white/15 p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 id="controls-help-title" className="font-display text-lg font-semibold text-slate-50">
            Explorer Controls & Shortcuts
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close help"
            className="rounded-lg p-1.5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <dl className="mt-3 divide-y divide-white/8 text-xs sm:text-sm">
          {SHORTCUTS.map((item) => (
            <div key={item.keys} className="flex items-center justify-between gap-4 py-2">
              <dt className="font-mono-tabular font-medium text-amber-300 whitespace-nowrap">
                {item.keys}
              </dt>
              <dd className="text-slate-300 text-right">{item.action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
