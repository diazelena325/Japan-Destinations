import { ChevronDown, ChevronUp, HelpCircle, RotateCcw, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTIES, TIME_OF_DAY_PRESETS } from '../engine/constants';
import { CameraPreset, DestinationId, DifficultyMode, SkytreeTheme } from '../types/explorer';

interface BottomControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  timeOfDay: number;
  onChangeTimeOfDay: (t: number) => void;
  cameraPreset: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  difficulty: DifficultyMode;
  onSelectDifficulty: (mode: DifficultyMode) => void;
  destinationId: DestinationId;
  skytreeTheme: SkytreeTheme;
  onSelectSkytreeTheme: (theme: SkytreeTheme) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onResetExplorer: () => void;
  onOpenHelp: () => void;
}

const CAMERA_OPTIONS: { id: CameraPreset; label: string; keyHint: string }[] = [
  { id: 'chase', label: 'Chase', keyHint: '1' },
  { id: 'fpv', label: 'First-Person', keyHint: '2' },
  { id: 'orbit', label: 'Orbit', keyHint: '3' },
];

const DIFFICULTY_ORDER: DifficultyMode[] = ['beginner', 'standard', 'pro'];

export function BottomControlDock({
  collapsed,
  onToggleCollapse,
  timeOfDay,
  onChangeTimeOfDay,
  cameraPreset,
  onSelectCamera,
  difficulty,
  onSelectDifficulty,
  destinationId,
  skytreeTheme,
  onSelectSkytreeTheme,
  isMuted,
  onToggleMute,
  onResetExplorer,
  onOpenHelp,
}: BottomControlDockProps) {
  return (
    <div
      className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[min(940px,95vw)] transition-transform duration-300 ease-out ${
        collapsed ? 'translate-y-[calc(100%-30px)]' : 'translate-y-0'
      }`}
    >
      {/* Drawer Collapse Toggle Tab */}
      <button
        type="button"
        onClick={onToggleCollapse}
        className="flex items-center gap-1.5 rounded-t-lg bg-[#0b101b]/90 border border-b-0 border-white/12 px-3.5 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Show Controls [H]' : 'Hide Controls [H]'}</span>
      </button>

      {/* Main Unified Control Dock */}
      <div className="w-full rounded-xl bg-[#0b101b]/90 border border-white/12 px-4 py-3 shadow-2xl flex flex-col gap-2.5">
        {/* Top Row: Time-of-Day Slider + Presets */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[230px]">
            <label htmlFor="tod-range" className="text-xs font-medium text-slate-300 whitespace-nowrap shrink-0">
              Time of Day
            </label>
            <input
              id="tod-range"
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={timeOfDay}
              onChange={(e) => onChangeTimeOfDay(parseFloat(e.target.value))}
              className="tod-slider flex-1 bg-gradient-to-r from-sky-400 via-amber-400 via-60% to-indigo-950"
            />
            <span className="font-mono-tabular text-xs text-slate-400 w-9 text-right shrink-0">
              {Math.round(timeOfDay * 100)}%
            </span>
          </div>

          <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-white/8">
            {TIME_OF_DAY_PRESETS.map((preset) => {
              const active = Math.abs(timeOfDay - preset.value) < 0.04;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChangeTimeOfDay(preset.value)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-amber-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Row: Camera, Difficulty, Skytree Lighting, Reset, Mute, Help */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
          {/* Camera Presets */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-white/8" role="group" aria-label="Camera preset">
            {CAMERA_OPTIONS.map((cam) => {
              const active = cameraPreset === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onSelectCamera(cam.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-slate-100 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {cam.label} <span className="opacity-60 font-mono-tabular">[{cam.keyHint}]</span>
                </button>
              );
            })}
          </div>

          {/* Difficulty Mode */}
          <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-white/8" role="group" aria-label="Traversal difficulty">
            {DIFFICULTY_ORDER.map((mode) => {
              const active = difficulty === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectDifficulty(mode)}
                  title={DIFFICULTIES[mode].description}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active ? 'bg-amber-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {DIFFICULTIES[mode].label}
                </button>
              );
            })}
          </div>

          {/* Skytree Illumination Theme + Actions */}
          <div className="flex items-center gap-1.5">
            {destinationId === 'skytree' && (
              <div className="flex items-center gap-1 bg-slate-900/90 p-0.5 rounded-lg border border-white/8">
                <button
                  type="button"
                  onClick={() => onSelectSkytreeTheme('iki')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    skytreeTheme === 'iki' ? 'bg-sky-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Iki</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectSkytreeTheme('miyabi')}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    skytreeTheme === 'miyabi' ? 'bg-purple-400 text-slate-950 font-semibold' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Miyabi</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onResetExplorer}
              title="Reset explorer to starting point (R)"
              className="flex items-center gap-1.5 rounded-lg bg-slate-900/90 border border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset [R]</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              title="Toggle procedural audio (M)"
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isMuted
                  ? 'bg-slate-900/90 border-white/10 text-slate-400 hover:text-white'
                  : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25'
              }`}
            >
              {isMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
              <span>[M] {isMuted ? 'Muted' : 'Sound On'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenHelp}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts"
              className="flex items-center justify-center rounded-lg bg-slate-900/90 border border-white/10 p-1.5 text-slate-300 hover:text-white hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
