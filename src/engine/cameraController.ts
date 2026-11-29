import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CameraPreset } from '../types/explorer';

const _desiredPos = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export class CameraController {
  readonly camera: THREE.PerspectiveCamera;
  readonly orbitControls: OrbitControls;

  private preset: CameraPreset = 'chase';
  private chaseYawOffset = 0;
  private chasePitch = 0.28;
  private fpvYaw = Math.PI;
  private fpvPitch = 0.0;

  private isPointerLocked = false;
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private transitionTimeLeft = 0;

  private readonly raycaster = new THREE.Raycaster();
  private readonly onLockChangeBound: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    aspect: number,
    isSoftwareGl: boolean,
    private readonly onPresetSync?: (preset: CameraPreset) => void,
    private readonly onPointerLockChanged?: (locked: boolean) => void,
  ) {
    this.camera = new THREE.PerspectiveCamera(54, aspect, 0.15, 650);
    this.camera.position.set(0, 22, 46);

    this.orbitControls = new OrbitControls(this.camera, canvas);
    this.orbitControls.enableDamping = !isSoftwareGl;
    this.orbitControls.dampingFactor = 0.07;
    this.orbitControls.minPolarAngle = THREE.MathUtils.degToRad(15);
    this.orbitControls.maxPolarAngle = THREE.MathUtils.degToRad(85);
    this.orbitControls.minDistance = 20;
    this.orbitControls.maxDistance = 120;
    this.orbitControls.target.set(0, 14, 0);
    this.orbitControls.enabled = false;

    this.orbitControls.addEventListener('start', () => {
      // Cancel scripted transition immediately when user grabs OrbitControls
      this.transitionTimeLeft = 0;
    });

    this.onLockChangeBound = () => {
      this.isPointerLocked = document.pointerLockElement === canvas;
      this.onPointerLockChanged?.(this.isPointerLocked);
    };
    document.addEventListener('pointerlockchange', this.onLockChangeBound);

    canvas.addEventListener('pointerdown', (e) => {
      if (this.preset === 'fpv') {
        if (!this.isPointerLocked && canvas.requestPointerLock) {
          try {
            canvas.requestPointerLock();
          } catch {
            // Fallback to drag look if pointer lock blocked by iframe policy
          }
        }
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      } else if (this.preset === 'chase') {
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
    });

    window.addEventListener('pointerup', () => {
      this.isDraggingLook = false;
    });

    window.addEventListener('pointermove', (e) => {
      if (this.preset === 'fpv') {
        if (this.isPointerLocked) {
          this.fpvYaw -= e.movementX * 0.0024;
          this.fpvPitch = THREE.MathUtils.clamp(this.fpvPitch - e.movementY * 0.0022, -Math.PI / 3, Math.PI / 3);
        } else if (this.isDraggingLook) {
          const dx = e.clientX - this.lastPointerX;
          const dy = e.clientY - this.lastPointerY;
          this.lastPointerX = e.clientX;
          this.lastPointerY = e.clientY;
          this.fpvYaw -= dx * 0.0045;
          this.fpvPitch = THREE.MathUtils.clamp(this.fpvPitch - dy * 0.004, -Math.PI / 3, Math.PI / 3);
        }
      } else if (this.preset === 'chase' && this.isDraggingLook) {
        const dx = e.clientX - this.lastPointerX;
        const dy = e.clientY - this.lastPointerY;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
        this.chaseYawOffset -= dx * 0.0055;
        this.chasePitch = THREE.MathUtils.clamp(this.chasePitch + dy * 0.004, 0.06, 0.92);
      }
    });
  }

  getPreset(): CameraPreset {
    return this.preset;
  }

  getMovementYaw(characterYaw: number): number {
    if (this.preset === 'fpv') {
      return this.fpvYaw;
    }
    if (this.preset === 'chase') {
      return characterYaw + this.chaseYawOffset;
    }
    // Orbit mode: move relative to current camera azimuthal direction
    const forward = new THREE.Vector3();
    this.camera.getWorldDirection(forward);
    return Math.atan2(-forward.x, -forward.z);
  }

  setPreset(next: CameraPreset, characterYaw: number, orbitTarget?: [number, number, number], orbitDist?: number): void {
    if (this.preset === next) return;
    this.preset = next;
    this.transitionTimeLeft = 0.45;

    if (next !== 'fpv' && document.pointerLockElement) {
      document.exitPointerLock?.();
    }

    if (next === 'fpv') {
      this.fpvYaw = characterYaw + Math.PI;
      this.fpvPitch = 0;
      this.orbitControls.enabled = false;
    } else if (next === 'chase') {
      this.chaseYawOffset = 0;
      this.chasePitch = 0.28;
      this.orbitControls.enabled = false;
    } else {
      // Orbit Showroom
      this.orbitControls.enabled = true;
      if (orbitTarget) {
        this.orbitControls.target.set(orbitTarget[0], orbitTarget[1], orbitTarget[2]);
      }
      if (orbitDist) {
        this.camera.position.set(
          this.orbitControls.target.x + orbitDist * 0.62,
          this.orbitControls.target.y + orbitDist * 0.36,
          this.orbitControls.target.z + orbitDist * 0.68,
        );
      }
      this.orbitControls.update();
    }

    this.onPresetSync?.(next);
  }

  cyclePreset(characterYaw: number, orbitTarget: [number, number, number], orbitDist: number): CameraPreset {
    const order: CameraPreset[] = ['chase', 'fpv', 'orbit'];
    const next = order[(order.indexOf(this.preset) + 1) % order.length];
    this.setPreset(next, characterYaw, orbitTarget, orbitDist);
    return next;
  }

  snapForDestination(
    characterPos: THREE.Vector3,
    characterYaw: number,
    orbitTarget: [number, number, number],
    orbitDist: number,
  ): void {
    this.chaseYawOffset = 0;
    this.fpvYaw = characterYaw + Math.PI;
    this.fpvPitch = 0;
    this.orbitControls.target.set(orbitTarget[0], orbitTarget[1], orbitTarget[2]);

    if (this.preset === 'orbit') {
      this.camera.position.set(
        orbitTarget[0] + orbitDist * 0.6,
        orbitTarget[1] + orbitDist * 0.36,
        orbitTarget[2] + orbitDist * 0.68,
      );
      this.orbitControls.update();
    } else if (this.preset === 'chase') {
      const dist = 6.2;
      const yaw = characterYaw + Math.PI;
      this.camera.position.set(
        characterPos.x + Math.sin(yaw) * dist,
        characterPos.y + 3.0,
        characterPos.z + Math.cos(yaw) * dist,
      );
      this.camera.lookAt(characterPos.x, characterPos.y + 1.4, characterPos.z);
    }
  }

  update(
    dt: number,
    characterPos: THREE.Vector3,
    characterYaw: number,
    headWorldPos: THREE.Vector3,
    collidableMeshes: THREE.Object3D[],
    isTransitioningDiorama: boolean,
  ): void {
    const targetFov = this.preset === 'fpv' ? 75 : 52;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 9, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.transitionTimeLeft > 0) {
      this.transitionTimeLeft = Math.max(0, this.transitionTimeLeft - dt);
    }

    if (this.preset === 'orbit') {
      if (isTransitioningDiorama) {
        // Gentle zoom out sweep during diorama swap
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, 48, 3.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, 38, 3.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, 68, 3.5, dt);
      }
      this.orbitControls.update();
      return;
    }

    if (this.preset === 'fpv') {
      this.camera.position.lerp(headWorldPos, Math.min(1, dt * 24));
      const euler = new THREE.Euler(this.fpvPitch, this.fpvYaw, 0, 'YXZ');
      this.camera.quaternion.setFromEuler(euler);
      return;
    }

    // Chase cam: behind character + orbit yaw offset, with obstacle pull-in
    const behindDist = isTransitioningDiorama ? 16 : 6.4;
    const camYaw = characterYaw + Math.PI + this.chaseYawOffset;
    const horizDist = Math.cos(this.chasePitch) * behindDist;
    const vertOffset = 1.6 + Math.sin(this.chasePitch) * behindDist;

    _lookTarget.set(characterPos.x, characterPos.y + 1.45, characterPos.z);
    _desiredPos.set(
      characterPos.x + Math.sin(camYaw) * horizDist,
      characterPos.y + vertOffset,
      characterPos.z + Math.cos(camYaw) * horizDist,
    );

    // Near-clip pull-in raycast from look target toward desired camera position
    if (collidableMeshes.length > 0 && !isTransitioningDiorama) {
      _rayDir.subVectors(_desiredPos, _lookTarget);
      const totalDist = _rayDir.length();
      if (totalDist > 0.2) {
        _rayDir.divideScalar(totalDist);
        this.raycaster.set(_lookTarget, _rayDir);
        this.raycaster.near = 0.2;
        this.raycaster.far = totalDist;
        const hits = this.raycaster.intersectObjects(collidableMeshes, false);
        if (hits.length > 0 && hits[0].distance < totalDist) {
          const safeDist = Math.max(1.2, hits[0].distance - 0.45);
          _desiredPos.copy(_lookTarget).addScaledVector(_rayDir, safeDist);
        }
      }
    }

    const lambda = this.transitionTimeLeft > 0 ? 7.5 : 11.0;
    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredPos.x, lambda, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredPos.y, lambda, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredPos.z, lambda, dt);
    this.camera.lookAt(_lookTarget);
  }

  /**
   * Smooth cinematic tracking shot alongside the Shinkansen nose & panoramic explorer cabin.
   */
  trackShinkansen(dt: number, trainPos: THREE.Vector3, overallProgress: number): void {
    const targetFov = 58;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 7, dt);
      this.camera.updateProjectionMatrix();
    }

    // Sweep smoothly from front-right 3/4 view toward side panoramic cabin view
    const sweep = THREE.MathUtils.smoothstep(overallProgress, 0.08, 0.92);
    const camOffsetX = THREE.MathUtils.lerp(11.5, 8.2, sweep);
    const camOffsetY = THREE.MathUtils.lerp(5.2, 4.1, sweep);
    const camOffsetZ = THREE.MathUtils.lerp(-13.5, 1.5, sweep);

    _desiredPos.set(
      trainPos.x + camOffsetX,
      trainPos.y + camOffsetY,
      trainPos.z + camOffsetZ,
    );
    _lookTarget.set(trainPos.x, trainPos.y + 2.35, trainPos.z - 2.6);

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _desiredPos.x, 6.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _desiredPos.y, 6.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _desiredPos.z, 6.5, dt);
    this.camera.lookAt(_lookTarget);
  }

  resize(aspect: number): void {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
  }

  dispose(): void {
    document.removeEventListener('pointerlockchange', this.onLockChangeBound);
    this.orbitControls.dispose();
  }
}
