import { Compass, MountainSnow, Navigation, TriangleAlert } from 'lucide-react';
import { DESTINATIONS } from '../engine/constants';
import { ActiveMilestoneToast, TelemetryState } from '../types/explorer';

interface LiveTelemetryHudProps {
  telemetry: TelemetryState;
  milestoneToast: ActiveMilestoneToast | null;
  pointerLocked: boolean;
  onBoardShuttle: () => void;
}

const SURFACE_LABELS: Record<TelemetryState['surface'], string> = {
  basalt: 'Volcanic Basalt',
  snow: 'Alpine Snow',
  wood: 'Timber Trail',
  steel: 'Steel Tread',
  glass: 'Dielectric Glass',
  pavement: 'Stone Plaza',
  moss: 'Ancient Moss & Granite',
  stone: 'Cut Ishigaki Stone',
};

export function LiveTelemetryHud({
  telemetry,
  milestoneToast,
  pointerLocked,
  onBoardShuttle,
}: LiveTelemetryHudProps) {
  const dest = DESTINATIONS[telemetry.destinationId];
  const progressPct = Math.min(100, Math.max(0, (telemetry.altitudeMeters / telemetry.maxAltitudeMeters) * 100));

  return (
    <div className="pointer-events-none fixed top-4 left-4 z-20 flex flex-col gap-2.5 max-w-[280px]">
      <section
        aria-label="Live altitude telemetry"
        className="pointer-events-auto rounded-xl bg-[#0b101b]/88 border border-white/12 px-4 py-3 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="font-display text-base font-semibold text-slate-50 leading-tight truncate">
              {dest.name}
            </h1>
            <p className="text-xs text-slate-400 truncate mt-0.5">
              {dest.regionLabel} <span aria-hidden="true">·</span> {dest.subtitle}
            </p>
          </div>
        </div>

        {/* Altitude Readout */}
        <div className="mt-3 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono-tabular text-2xl font-semibold text-amber-400 tracking-tight">
              {telemetry.altitudeMeters.toLocaleString('en-US', {
                maximumFractionDigits: telemetry.maxAltitudeMeters > 500 ? 0 : 1,
              })}
            </span>
            <span className="text-xs font-medium text-slate-400">m</span>
          </div>
          <span className="font-mono-tabular text-xs text-slate-400">
            Summit {dest.maxAltitudeMeters.toLocaleString('en-US')} m
          </span>
        </div>

        {/* Progress Bar */}
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-amber-400 transition-transform duration-150 ease-out origin-left"
            style={{ width: `${progressPct.toFixed(1)}%` }}
          />
        </div>

        {/* Surface & Slope Metadata */}
        <div className="mt-2.5 flex items-center justify-between text-xs text-slate-300">
          <span>{SURFACE_LABELS[telemetry.surface]}</span>
          <span className="font-mono-tabular text-slate-400">
            {Math.round(telemetry.slopeDeg)}° slope · {telemetry.speedMps.toFixed(1)} m/s
          </span>
        </div>

        {/* Slip Warning */}
        {telemetry.isSlipping && (
          <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-500/15 border border-amber-400/35 px-2.5 py-1.5 text-xs font-medium text-amber-200">
            <TriangleAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>Steep slope grip exceeded</span>
          </div>
        )}

        {/* Next Milestone & Compass (Beginner / Standard) */}
        {telemetry.nextMilestone && (
          <div className="mt-2.5 border-t border-white/10 pt-2 flex items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <div className="text-slate-400">Next milestone</div>
              <div className="font-medium text-slate-100 truncate">
                {telemetry.nextMilestone.title}{' '}
                <span className="font-mono-tabular text-amber-300">
                  ({telemetry.nextMilestone.altitudeMeters}m)
                </span>
              </div>
            </div>
            {telemetry.compassBearingDeg !== null && (
              <div
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-800/90 border border-white/10 text-amber-300"
                title="Waypoint heading"
              >
                <Navigation
                  className="h-3.5 w-3.5"
                  style={{ transform: `rotate(${Math.round(telemetry.compassBearingDeg)}deg)` }}
                />
              </div>
            )}
          </div>
        )}

        {!telemetry.nextMilestone && telemetry.unlockedMilestones.length > 0 && (
          <div className="mt-2.5 border-t border-white/10 pt-2 flex items-center gap-1.5 text-xs font-medium text-emerald-300">
            <MountainSnow className="h-3.5 w-3.5 shrink-0" />
            <span>All destination milestones reached</span>
          </div>
        )}

        {/* Tembo Shuttle Prompt */}
        {telemetry.destinationId === 'skytree' && (
          <div className="mt-2.5 border-t border-white/10 pt-2 flex items-center justify-between gap-2">
            <span className="text-xs text-slate-300">
              {telemetry.isShuttleActive
                ? 'Tembo Shuttle in transit...'
                : telemetry.nearShuttlePad
                  ? 'Shuttle pad ready [E]'
                  : 'Tembo Galleria (445m)'}
            </span>
            <button
              type="button"
              onClick={onBoardShuttle}
              disabled={telemetry.isShuttleActive}
              className="rounded-md bg-sky-500/20 border border-sky-400/40 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/30 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {telemetry.altitudeMeters > 220 ? 'Descend' : 'Board Shuttle'}
            </button>
          </div>
        )}

        {pointerLocked && (
          <div className="mt-2 border-t border-white/10 pt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
            <Compass className="h-3 w-3 shrink-0 text-amber-400" />
            <span>First-person lock active · Esc to release</span>
          </div>
        )}
      </section>

      {/* Landmark Milestone Pop-up Banner */}
      {milestoneToast && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto rounded-xl bg-[#0f172a]/95 border border-amber-400/45 px-4 py-2.5 shadow-2xl"
        >
          <div className="text-[11px] font-medium text-amber-400">
            Milestone Reached ·{' '}
            <span className="font-mono-tabular">{milestoneToast.altitudeMeters} m</span>
          </div>
          <div className="font-display text-sm font-semibold text-slate-50 mt-0.5">
            {milestoneToast.title}
          </div>
          <div className="text-xs text-slate-300">{milestoneToast.subtitle}</div>
        </div>
      )}
    </div>
  );
}
