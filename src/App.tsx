import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomControlDock } from './components/BottomControlDock';
import { ControlsHelpModal } from './components/ControlsHelpModal';
import { DestinationSwitcher } from './components/DestinationSwitcher';
import { LiveTelemetryHud } from './components/LiveTelemetryHud';
import { ShinkansenTransitBanner } from './components/ShinkansenTransitBanner';
import { DESTINATIONS } from './engine/constants';
import { JapanExplorerEngine } from './engine/JapanExplorerEngine';
import {
  ActiveMilestoneToast,
  CameraPreset,
  DestinationId,
  DifficultyMode,
  ShinkansenTransitState,
  SkytreeTheme,
  TelemetryState,
} from './types/explorer';

const INITIAL_TELEMETRY: TelemetryState = {
  destinationId: 'fuji',
  altitudeMeters: 1480,
  maxAltitudeMeters: DESTINATIONS.fuji.maxAltitudeMeters,
  slopeDeg: 12,
  surface: 'basalt',
  speedMps: 0,
  isGrounded: true,
  isSlipping: false,
  isShuttleActive: false,
  nearShuttlePad: false,
  nextMilestone: DESTINATIONS.fuji.milestones[0],
  compassBearingDeg: 0,
  unlockedMilestones: [],
};

const INITIAL_TRANSIT: ShinkansenTransitState = {
  active: false,
  fromId: 'fuji',
  toId: 'fuji',
  phase: 'arriving',
  progress: 0,
  speedKmh: 0,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<JapanExplorerEngine | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const [destinationId, setDestinationId] = useState<DestinationId>('fuji');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('chase');
  const [difficulty, setDifficulty] = useState<DifficultyMode>('standard');
  const [skytreeTheme, setSkytreeTheme] = useState<SkytreeTheme>('iki');
  const [timeOfDay, setTimeOfDay] = useState<number>(0.25);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [helpOpen, setHelpOpen] = useState<boolean>(false);
  const [pointerLocked, setPointerLocked] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [telemetry, setTelemetry] = useState<TelemetryState>(INITIAL_TELEMETRY);
  const [milestoneToast, setMilestoneToast] = useState<ActiveMilestoneToast | null>(null);
  const [transitState, setTransitState] = useState<ShinkansenTransitState>(INITIAL_TRANSIT);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new JapanExplorerEngine(mount, {
      onTelemetry: (next) => setTelemetry(next),
      onMilestone: (toast) => {
        setMilestoneToast(toast);
        if (toastTimerRef.current) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setMilestoneToast(null);
        }, 4500);
      },
      onTransitState: (transit) => setTransitState(transit),
      onTimeOfDaySync: (t) => setTimeOfDay(t),
      onCameraPresetSync: (preset) => setCameraPreset(preset),
      onMuteSync: (muted) => setIsMuted(muted),
      onPointerLockSync: (locked) => setPointerLocked(locked),
      onContextLost: (lost) => setContextLost(lost),
      onToggleControls: () => setDockCollapsed((prev) => !prev),
    });

    engineRef.current = engine;

    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectDestination = useCallback((id: DestinationId) => {
    setDestinationId(id);
    setMilestoneToast(null);
    engineRef.current?.switchDestination(id);
  }, []);

  const handleSkipTransit = useCallback(() => {
    engineRef.current?.skipShinkansenTransit();
  }, []);

  const handleChangeTimeOfDay = useCallback((t: number) => {
    setTimeOfDay(t);
    engineRef.current?.setTimeOfDay(t);
  }, []);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    engineRef.current?.setCameraPreset(preset);
  }, []);

  const handleSelectDifficulty = useCallback((mode: DifficultyMode) => {
    setDifficulty(mode);
    engineRef.current?.setDifficulty(mode);
  }, []);

  const handleSelectSkytreeTheme = useCallback((theme: SkytreeTheme) => {
    setSkytreeTheme(theme);
    engineRef.current?.setSkytreeTheme(theme);
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    const muted = engineRef.current.toggleMute();
    setIsMuted(muted);
  }, []);

  const handleResetExplorer = useCallback(() => {
    engineRef.current?.resetExplorer();
  }, []);

  const handleBoardShuttle = useCallback(() => {
    engineRef.current?.boardSkytreeShuttle();
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#070B12] select-none">
      {/* Isolated WebGL Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive 3D Japan Destination Explorer viewport"
      />

      {/* WebGL Context Lost Graceful Overlay */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#070b12]/95 p-6">
          <div className="max-w-sm rounded-xl bg-[#0f172a] border border-white/15 p-5 text-center">
            <h2 className="font-display text-lg font-semibold text-white">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-slate-300">
              WebGL rendering context was interrupted by the browser. Waiting for restoration or reload the page.
            </p>
          </div>
        </div>
      )}

      {/* Semantic HUD & Navigation Overlays */}
      <LiveTelemetryHud
        telemetry={telemetry}
        milestoneToast={milestoneToast}
        pointerLocked={pointerLocked}
        onBoardShuttle={handleBoardShuttle}
      />

      <DestinationSwitcher
        activeDestination={destinationId}
        onSelect={handleSelectDestination}
      />

      <ShinkansenTransitBanner
        transit={transitState}
        onSkip={handleSkipTransit}
      />

      <BottomControlDock
        collapsed={dockCollapsed}
        onToggleCollapse={() => setDockCollapsed((prev) => !prev)}
        timeOfDay={timeOfDay}
        onChangeTimeOfDay={handleChangeTimeOfDay}
        cameraPreset={cameraPreset}
        onSelectCamera={handleSelectCamera}
        difficulty={difficulty}
        onSelectDifficulty={handleSelectDifficulty}
        destinationId={destinationId}
        skytreeTheme={skytreeTheme}
        onSelectSkytreeTheme={handleSelectSkytreeTheme}
        isMuted={isMuted}
        onToggleMute={handleToggleMute}
        onResetExplorer={handleResetExplorer}
        onOpenHelp={() => setHelpOpen(true)}
      />

      <ControlsHelpModal open={helpOpen} onClose={() => setHelpOpen(false)} />
    </main>
  );
}
