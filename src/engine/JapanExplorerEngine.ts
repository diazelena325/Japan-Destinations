import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ActiveMilestoneToast,
  CameraPreset,
  DestinationId,
  DifficultyMode,
  ShinkansenTransitState,
  SkytreeTheme,
  TelemetryState,
} from '../types/explorer';
import { EnvironmentRig } from './atmosphere';
import { ProceduralAudioEngine } from './audio';
import { CameraController } from './cameraController';
import { CharacterRig } from './character';
import { DESTINATIONS, DIFFICULTIES } from './constants';
import { DioramaInstance } from './dioramas/dioramaBase';
import { buildHimejiDiorama } from './dioramas/himeji';
import { buildItsukushimaDiorama } from './dioramas/itsukushima';
import { buildKinkakujiDiorama } from './dioramas/kinkakuji';
import { buildMountFujiDiorama } from './dioramas/mountFuji';
import { buildTokyoSkytreeDiorama } from './dioramas/tokyoSkytree';
import { buildTokyoTowerDiorama } from './dioramas/tokyoTower';
import { buildYakushimaDiorama } from './dioramas/yakushima';
import { MaterialFactory } from './materials';
import { PhysicsSimulation } from './physics';
import { ShinkansenRig } from './shinkansen';

export interface EngineCallbacks {
  onTelemetry: (telemetry: TelemetryState) => void;
  onMilestone: (toast: ActiveMilestoneToast) => void;
  onTransitState: (transit: ShinkansenTransitState) => void;
  onTimeOfDaySync: (t: number) => void;
  onCameraPresetSync: (preset: CameraPreset) => void;
  onMuteSync: (muted: boolean) => void;
  onPointerLockSync: (locked: boolean) => void;
  onContextLost: (lost: boolean) => void;
  onToggleControls?: () => void;
}

const _headWorldPos = new THREE.Vector3();
const _riderWorldPos = new THREE.Vector3();
const _riderWorldQuat = new THREE.Quaternion();

const DEPART_DURATION = 0.65;
const RIDE_DURATION = 2.15;
const ARRIVE_DURATION = 0.75;
const TOTAL_TRANSIT_DURATION = DEPART_DURATION + RIDE_DURATION + ARRIVE_DURATION;

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export class JapanExplorerEngine {
  readonly isSoftwareGl: boolean;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly environmentRig: EnvironmentRig;
  private readonly dioramaContainer = new THREE.Group();
  private readonly character: CharacterRig;
  private readonly shinkansen: ShinkansenRig;
  private readonly physics: PhysicsSimulation;
  private readonly cameraController: CameraController;
  private readonly materials: MaterialFactory;
  readonly audio = new ProceduralAudioEngine();

  private currentDiorama: DioramaInstance | null = null;
  private destinationId: DestinationId = 'fuji';
  private difficultyMode: DifficultyMode = 'standard';
  private skytreeTheme: SkytreeTheme = 'iki';
  private timeOfDay = 0.25;

  // Shinkansen multi-phase transit state machine
  private transitPhase: 'idle' | 'departing' | 'riding' | 'arriving' = 'idle';
  private transitElapsed = 0;
  private transitFromId: DestinationId = 'fuji';
  private transitToId: DestinationId | null = null;
  private dioramaDisposedDuringRide = false;
  private dioramaSwappedDuringRide = false;
  private lastTransitEmit = 0;

  private unlockedMilestones = new Set<string>();
  private keys = new Set<string>();
  private frameId = 0;
  private disposed = false;
  private lastTelemetryEmit = 0;
  private readonly clock = new THREE.Clock();
  private readonly envRT: THREE.WebGLRenderTarget;

  private readonly handleResizeBound: () => void;
  private readonly handleKeyDownBound: (e: KeyboardEvent) => void;
  private readonly handleKeyUpBound: (e: KeyboardEvent) => void;
  private readonly handleGestureUnlockBound: () => void;
  private readonly handleContextLostBound: (e: Event) => void;
  private readonly handleContextRestoredBound: () => void;

  constructor(
    private readonly containerEl: HTMLElement,
    private readonly callbacks: EngineCallbacks,
  ) {
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(containerEl.clientWidth || window.innerWidth, containerEl.clientHeight || window.innerHeight);

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    containerEl.appendChild(canvas);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    this.materials = new MaterialFactory(
      this.renderer.capabilities.getMaxAnisotropy(),
      this.isSoftwareGl,
    );
    this.environmentRig = new EnvironmentRig(this.scene, this.isSoftwareGl);

    this.dioramaContainer.name = 'DioramaContainer';
    this.scene.add(this.dioramaContainer);

    this.shinkansen = new ShinkansenRig(this.isSoftwareGl);
    this.shinkansen.group.position.set(0, 6.5, 0);
    this.scene.add(this.shinkansen.group);

    this.character = new CharacterRig();
    this.scene.add(this.character.group);

    this.physics = new PhysicsSimulation();
    this.cameraController = new CameraController(
      canvas,
      (containerEl.clientWidth || window.innerWidth) / Math.max(1, containerEl.clientHeight || window.innerHeight),
      this.isSoftwareGl,
      callbacks.onCameraPresetSync,
      callbacks.onPointerLockSync,
    );

    this.materials.preloadAll();
    this.loadDiorama('fuji');

    if (!this.isSoftwareGl) {
      // Pre-compile both initial diorama AND Shinkansen shaders at startup to avoid mid-ride hitch
      this.shinkansen.setVisible(true);
      this.renderer.compile(this.scene, this.cameraController.camera);
      this.shinkansen.setVisible(false);
    }

    this.handleResizeBound = () => this.onResize();
    this.handleKeyDownBound = (e) => this.onKeyDown(e);
    this.handleKeyUpBound = (e) => this.onKeyUp(e);
    this.handleGestureUnlockBound = () => this.audio.unlockFromGesture();
    this.handleContextLostBound = (e) => {
      e.preventDefault();
      this.callbacks.onContextLost(true);
    };
    this.handleContextRestoredBound = () => {
      this.callbacks.onContextLost(false);
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('pointerdown', this.handleGestureUnlockBound, { passive: true });
    window.addEventListener('keydown', this.handleGestureUnlockBound, { passive: true });
    canvas.addEventListener('webglcontextlost', this.handleContextLostBound);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.clock.start();
    this.scheduleNextTick();
  }

  private createDiorama(id: DestinationId): DioramaInstance {
    if (id === 'fuji') return buildMountFujiDiorama(this.materials);
    if (id === 'tokyo-tower') return buildTokyoTowerDiorama(this.materials);
    if (id === 'skytree') return buildTokyoSkytreeDiorama(this.materials);
    if (id === 'yakushima') return buildYakushimaDiorama(this.materials);
    if (id === 'itsukushima') return buildItsukushimaDiorama(this.materials);
    if (id === 'himeji') return buildHimejiDiorama(this.materials);
    return buildKinkakujiDiorama(this.materials);
  }

  private disposeCurrentDiorama(): void {
    if (this.currentDiorama) {
      this.dioramaContainer.remove(this.currentDiorama.group);
      this.currentDiorama.dispose();
      this.currentDiorama = null;
    }
  }

  private loadDiorama(id: DestinationId): void {
    this.disposeCurrentDiorama();

    this.destinationId = id;
    this.unlockedMilestones.clear();
    const diorama = this.createDiorama(id);
    this.currentDiorama = diorama;
    this.dioramaContainer.add(diorama.group);
    this.physics.setDioramaData(diorama.physics);

    const cfg = DESTINATIONS[id];
    this.physics.resetTo(cfg.startPosition, cfg.startYaw);
    this.character.group.position.copy(this.physics.renderPos);
    this.character.group.rotation.y = this.physics.renderYaw;
    this.emitTelemetry(true);
  }

  switchDestination(nextId: DestinationId): void {
    if (nextId === this.destinationId && this.transitPhase === 'idle') return;
    if (this.transitPhase !== 'idle' && nextId === this.transitToId) return;

    this.audio.unlockFromGesture();
    this.audio.playUiTick();

    this.transitFromId = this.destinationId;
    this.transitToId = nextId;
    this.transitPhase = 'departing';
    this.transitElapsed = 0;
    this.dioramaDisposedDuringRide = false;
    this.dioramaSwappedDuringRide = false;

    // Make character visible inside panoramic Shinkansen cabin even if user was in FPV
    this.character.setBodyVisible(true);
    this.shinkansen.setVisible(true);
    this.shinkansen.group.scale.setScalar(0.01);
    this.audio.startShinkansenRide();

    this.callbacks.onTransitState({
      active: true,
      fromId: this.transitFromId,
      toId: nextId,
      phase: 'departing',
      progress: 0,
      speedKmh: 0,
    });
  }

  skipShinkansenTransit(): void {
    if (this.transitPhase === 'idle' || !this.transitToId) return;
    const target = this.transitToId;
    if (!this.dioramaSwappedDuringRide) {
      this.loadDiorama(target);
    }
    this.finishShinkansenTransit();
  }

  private finishShinkansenTransit(): void {
    this.transitPhase = 'idle';
    this.transitToId = null;
    this.dioramaContainer.scale.setScalar(1);
    this.dioramaContainer.visible = true;
    this.shinkansen.setVisible(false);
    this.shinkansen.group.scale.setScalar(1);
    this.audio.stopShinkansenRide();
    this.audio.playMilestoneChime('destination');

    const cfg = DESTINATIONS[this.destinationId];
    this.character.group.quaternion.identity();
    this.character.group.position.copy(this.physics.renderPos);
    this.character.group.rotation.y = this.physics.renderYaw;
    this.character.setBodyVisible(this.cameraController.getPreset() !== 'fpv');

    this.cameraController.snapForDestination(
      this.physics.renderPos,
      this.physics.renderYaw,
      cfg.orbitTarget,
      cfg.orbitDistance,
    );

    this.callbacks.onTransitState({
      active: false,
      fromId: this.destinationId,
      toId: this.destinationId,
      phase: 'arriving',
      progress: 1,
      speedKmh: 0,
    });
    this.emitTelemetry(true);
  }

  setTimeOfDay(t: number): void {
    this.timeOfDay = THREE.MathUtils.clamp(t, 0, 1);
    this.environmentRig.updateTimeOfDay(this.timeOfDay, this.clock.getElapsedTime());
    this.callbacks.onTimeOfDaySync(this.timeOfDay);
  }

  setCameraPreset(preset: CameraPreset): void {
    this.audio.unlockFromGesture();
    this.audio.playUiTick();
    const cfg = DESTINATIONS[this.destinationId];
    this.cameraController.setPreset(preset, this.physics.renderYaw, cfg.orbitTarget, cfg.orbitDistance);
    if (this.transitPhase === 'idle') {
      this.character.setBodyVisible(preset !== 'fpv');
    }
  }

  setDifficulty(mode: DifficultyMode): void {
    this.audio.unlockFromGesture();
    this.audio.playUiTick();
    this.difficultyMode = mode;
  }

  setSkytreeTheme(theme: SkytreeTheme): void {
    this.audio.unlockFromGesture();
    this.audio.playUiTick();
    this.skytreeTheme = theme;
  }

  toggleMute(): boolean {
    this.audio.unlockFromGesture();
    const muted = this.audio.toggleMute();
    this.callbacks.onMuteSync(muted);
    return muted;
  }

  resetExplorer(): void {
    if (this.transitPhase !== 'idle') return;
    this.audio.unlockFromGesture();
    this.audio.playUiTick();
    const cfg = DESTINATIONS[this.destinationId];
    this.physics.resetTo(cfg.startPosition, cfg.startYaw);
    this.cameraController.snapForDestination(
      this.physics.renderPos,
      this.physics.renderYaw,
      cfg.orbitTarget,
      cfg.orbitDistance,
    );
    this.emitTelemetry(true);
  }

  boardSkytreeShuttle(): void {
    if (this.destinationId !== 'skytree' || this.transitPhase !== 'idle') return;
    this.audio.unlockFromGesture();
    if (this.physics.boardShuttleFromAnywhere()) {
      this.audio.playMilestoneChime('milestone');
    }
  }

  private onKeyDown(e: KeyboardEvent): void {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

    this.keys.add(e.code);

    if (e.code === 'Space') {
      e.preventDefault();
      if (this.transitPhase === 'idle') {
        this.physics.queueJump();
      }
    } else if (e.code === 'Digit1' || e.code === 'KeyC') {
      this.setCameraPreset('chase');
    } else if (e.code === 'Digit2' || e.code === 'KeyV') {
      this.setCameraPreset('fpv');
    } else if (e.code === 'Digit3' || e.code === 'KeyO') {
      this.setCameraPreset('orbit');
    } else if (e.code === 'Tab') {
      e.preventDefault();
      const cfg = DESTINATIONS[this.destinationId];
      const next = this.cameraController.cyclePreset(this.physics.renderYaw, cfg.orbitTarget, cfg.orbitDistance);
      if (this.transitPhase === 'idle') {
        this.character.setBodyVisible(next !== 'fpv');
      }
      this.audio.playUiTick();
    } else if (e.code === 'KeyR') {
      this.resetExplorer();
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    } else if (e.code === 'KeyE') {
      if (this.transitPhase === 'idle' && this.physics.triggerShuttle()) {
        this.audio.playMilestoneChime('milestone');
      }
    } else if (e.code === 'KeyH') {
      this.callbacks.onToggleControls?.();
    } else if (e.code === 'BracketLeft' || e.code === 'Minus') {
      this.setTimeOfDay(this.timeOfDay - 0.05);
    } else if (e.code === 'BracketRight' || e.code === 'Equal') {
      this.setTimeOfDay(this.timeOfDay + 0.05);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private onResize(): void {
    const w = this.containerEl.clientWidth || window.innerWidth;
    const h = Math.max(1, this.containerEl.clientHeight || window.innerHeight);
    this.cameraController.resize(w / h);
    this.renderer.setSize(w, h);
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private updateShinkansenTransit(dt: number, elapsed: number, nightFactor: number): void {
    if (!this.transitToId) return;

    this.transitElapsed += dt;
    const totalP = THREE.MathUtils.clamp(this.transitElapsed / TOTAL_TRANSIT_DURATION, 0, 1);

    let speedNorm = 0;

    if (this.transitElapsed < DEPART_DURATION) {
      this.transitPhase = 'departing';
      const p = this.transitElapsed / DEPART_DURATION;
      const easeOut = 1 - Math.pow(p, 3);
      this.dioramaContainer.scale.setScalar(Math.max(0.001, easeOut));

      const trainIn = THREE.MathUtils.smoothstep(p, 0.0, 0.55);
      this.shinkansen.group.scale.setScalar(Math.max(0.01, trainIn));
      speedNorm = THREE.MathUtils.smoothstep(p, 0.3, 1.0) * 0.45;
    } else if (this.transitElapsed < DEPART_DURATION + RIDE_DURATION) {
      this.transitPhase = 'riding';
      this.dioramaContainer.visible = false;
      this.shinkansen.group.scale.setScalar(1);

      const p = (this.transitElapsed - DEPART_DURATION) / RIDE_DURATION;
      if (p >= 0.18 && !this.dioramaDisposedDuringRide) {
        this.disposeCurrentDiorama();
        this.dioramaDisposedDuringRide = true;
      } else if (p >= 0.44 && !this.dioramaSwappedDuringRide) {
        this.loadDiorama(this.transitToId);
        if (!this.isSoftwareGl) {
          this.dioramaContainer.scale.setScalar(0.001);
          this.dioramaContainer.visible = true;
          this.renderer.compile(this.scene, this.cameraController.camera);
          this.dioramaContainer.visible = false;
        }
        this.dioramaSwappedDuringRide = true;
        this.clock.getDelta();
      }
      // Ramp from 0.45 -> 1.0 cruising -> 0.40 braking
      if (p < 0.28) {
        speedNorm = THREE.MathUtils.lerp(0.45, 1.0, THREE.MathUtils.smoothstep(p, 0, 0.28));
      } else if (p < 0.78) {
        speedNorm = 1.0;
      } else {
        speedNorm = THREE.MathUtils.lerp(1.0, 0.38, THREE.MathUtils.smoothstep(p, 0.78, 1.0));
      }
    } else if (this.transitElapsed < TOTAL_TRANSIT_DURATION) {
      this.transitPhase = 'arriving';
      const p = (this.transitElapsed - DEPART_DURATION - RIDE_DURATION) / ARRIVE_DURATION;
      this.dioramaContainer.visible = true;
      const easeIn = 1 - Math.pow(1 - p, 3);
      this.dioramaContainer.scale.setScalar(Math.max(0.001, easeIn));

      const trainOut = 1 - THREE.MathUtils.smoothstep(p, 0.55, 1.0);
      this.shinkansen.group.scale.setScalar(Math.max(0.001, trainOut));
      speedNorm = (1 - THREE.MathUtils.smoothstep(p, 0, 0.75)) * 0.38;
    } else {
      this.finishShinkansenTransit();
      return;
    }

    // Update Shinkansen track animation & audio
    this.shinkansen.update(dt, speedNorm, elapsed, nightFactor);
    this.audio.updateShinkansenSpeed(speedNorm);

    // Anchor explorer visibly inside the panoramic Shinkansen observation cabin
    this.shinkansen.group.updateMatrixWorld(true);
    this.shinkansen.riderMount.getWorldPosition(_riderWorldPos);
    this.shinkansen.riderMount.getWorldQuaternion(_riderWorldQuat);
    this.character.group.position.copy(_riderWorldPos);
    this.character.group.quaternion.copy(_riderWorldQuat);
    this.character.updateAnimation(dt, 0, true, nightFactor);

    // Track Shinkansen cinematically with the camera
    this.cameraController.trackShinkansen(dt, this.shinkansen.group.position, totalP);

    if (elapsed - this.lastTransitEmit >= 0.05) {
      this.lastTransitEmit = elapsed;
      this.callbacks.onTransitState({
        active: true,
        fromId: this.transitFromId,
        toId: this.transitToId,
        phase: this.transitPhase,
        progress: totalP,
        speedKmh: speedNorm * 285,
      });
    }
  }

  private tick(): void {
    if (this.disposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.getElapsedTime();
    const nightFactor = this.environmentRig.getNightFactor();

    this.environmentRig.updateTimeOfDay(this.timeOfDay, elapsed);
    this.currentDiorama?.update(elapsed, nightFactor, this.skytreeTheme);

    if (this.transitPhase !== 'idle') {
      this.updateShinkansenTransit(dt, elapsed, nightFactor);
      this.audio.updateWind(0.4, 0.35);
      this.renderer.render(this.scene, this.cameraController.camera);
      this.scheduleNextTick();
      return;
    }

    // Standard exploration mode
    const moveForward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const moveRight =
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) -
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');

    const diffCfg = DIFFICULTIES[this.difficultyMode];

    this.physics.step(
      dt,
      {
        moveForward,
        moveRight,
        sprint,
        jumpPressed: false,
        cameraYaw: this.cameraController.getMovementYaw(this.physics.renderYaw),
        elapsedTime: elapsed,
      },
      diffCfg,
      {
        onBump: (spd) => this.audio.playBump(spd),
        onSlip: () => this.audio.playSlipWarning(),
      },
    );

    this.character.group.position.copy(this.physics.renderPos);
    this.character.group.rotation.y = this.physics.renderYaw;
    const horizSpeed = Math.hypot(this.physics.velocity.x, this.physics.velocity.z);
    const footstepFired = this.character.updateAnimation(dt, horizSpeed, this.physics.isGrounded, nightFactor);
    if (footstepFired) {
      this.audio.playFootstep(this.physics.surface);
    }

    const cfg = DESTINATIONS[this.destinationId];
    const altNorm = THREE.MathUtils.clamp(this.physics.renderPos.y / cfg.modelSummitY, 0, 1);
    this.audio.updateWind(altNorm, diffCfg.windStrength);

    this.character.headPivot.getWorldPosition(_headWorldPos);
    this.cameraController.update(
      dt,
      this.physics.renderPos,
      this.physics.renderYaw,
      _headWorldPos,
      this.currentDiorama ? this.currentDiorama.physics.walkableMeshes : [],
      false,
    );

    this.checkMilestonesAndTelemetry(elapsed);

    this.renderer.render(this.scene, this.cameraController.camera);
    this.scheduleNextTick();
  }

  private computeAltitudeMeters(): number {
    const cfg = DESTINATIONS[this.destinationId];
    const y = Math.max(0, this.physics.renderPos.y);
    return Math.min(cfg.maxAltitudeMeters, (y / cfg.modelSummitY) * cfg.maxAltitudeMeters);
  }

  private checkMilestonesAndTelemetry(elapsed: number): void {
    const cfg = DESTINATIONS[this.destinationId];
    const altMeters = this.computeAltitudeMeters();

    for (const m of cfg.milestones) {
      if (!this.unlockedMilestones.has(m.id) && altMeters >= m.altitudeMeters - 2.5) {
        this.unlockedMilestones.add(m.id);
        this.audio.playMilestoneChime('milestone');
        this.callbacks.onMilestone({
          id: m.id,
          title: m.title,
          subtitle: m.subtitle,
          altitudeMeters: m.altitudeMeters,
          timestamp: Date.now(),
        });
        this.emitTelemetry(true);
      }
    }

    if (elapsed - this.lastTelemetryEmit >= 0.08) {
      this.lastTelemetryEmit = elapsed;
      this.emitTelemetry(false);
    }
  }

  private emitTelemetry(force: boolean): void {
    if (!force && this.disposed) return;
    const cfg = DESTINATIONS[this.destinationId];
    const altMeters = this.computeAltitudeMeters();
    const diffCfg = DIFFICULTIES[this.difficultyMode];

    const nextMilestone = cfg.milestones.find((m) => !this.unlockedMilestones.has(m.id)) ?? null;
    let compassBearingDeg: number | null = null;
    if (diffCfg.showCompass && nextMilestone?.worldHint) {
      const dx = nextMilestone.worldHint[0] - this.physics.renderPos.x;
      const dz = nextMilestone.worldHint[2] - this.physics.renderPos.z;
      const targetAngle = Math.atan2(dx, dz);
      let rel = targetAngle - this.physics.renderYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      compassBearingDeg = THREE.MathUtils.radToDeg(rel);
    }

    this.callbacks.onTelemetry({
      destinationId: this.destinationId,
      altitudeMeters: altMeters,
      maxAltitudeMeters: cfg.maxAltitudeMeters,
      slopeDeg: this.physics.slopeDeg,
      surface: this.physics.surface,
      speedMps: Math.hypot(this.physics.velocity.x, this.physics.velocity.z),
      isGrounded: this.physics.isGrounded,
      isSlipping: this.physics.isSlipping,
      isShuttleActive: this.physics.shuttleState !== 'idle',
      nearShuttlePad: this.physics.nearShuttlePad,
      nextMilestone,
      compassBearingDeg,
      unlockedMilestones: Array.from(this.unlockedMilestones),
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('pointerdown', this.handleGestureUnlockBound);
    window.removeEventListener('keydown', this.handleGestureUnlockBound);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLostBound);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.currentDiorama?.dispose();
    this.shinkansen.dispose();
    this.character.dispose();
    this.environmentRig.dispose();
    this.cameraController.dispose();
    this.materials.dispose();
    this.audio.dispose();
    this.envRT.dispose();
    this.renderer.dispose();

    if (canvas.parentElement === this.containerEl) {
      this.containerEl.removeChild(canvas);
    }
  }
}
