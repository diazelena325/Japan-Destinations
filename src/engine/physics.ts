import * as THREE from 'three';
import { BOUNDARY_COLLISION_RADIUS } from './constants';
import { DifficultyConfig, SurfaceKind } from '../types/explorer';

export interface CylinderObstacle {
  x: number;
  z: number;
  minY: number;
  maxY: number;
  radius: number;
}

export interface RingGuardrail {
  centerX: number;
  centerZ: number;
  minY: number;
  maxY: number;
  innerRadius: number;
  outerRadius: number;
}

export interface ShuttlePadSpec {
  lowerPos: THREE.Vector3;
  upperPos: THREE.Vector3;
  triggerRadius: number;
}

export interface DioramaPhysicsData {
  walkableMeshes: THREE.Object3D[];
  obstacles: CylinderObstacle[];
  guardrails: RingGuardrail[];
  heightFallback: (x: number, z: number) => number;
  shuttlePad?: ShuttlePadSpec;
}

export interface PhysicsInput {
  moveForward: number;
  moveRight: number;
  sprint: boolean;
  jumpPressed: boolean;
  cameraYaw: number;
  elapsedTime: number;
}

export interface PhysicsEvents {
  onBump: (impactSpeed: number) => void;
  onSlip: () => void;
}

const FIXED_DT = 1 / 60;
const MAX_FRAME_DT = 0.05;
const CHARACTER_RADIUS = 0.42;

const _rayOrigin = new THREE.Vector3();
const _rayDown = new THREE.Vector3(0, -1, 0);
const _wishDir = new THREE.Vector3();

export class PhysicsSimulation {
  private accumulator = 0;

  readonly prevPos = new THREE.Vector3();
  readonly currPos = new THREE.Vector3();
  readonly renderPos = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();

  prevYaw = 0;
  currYaw = 0;
  renderYaw = 0;

  isGrounded = true;
  isSlipping = false;
  slopeDeg = 0;
  surface: SurfaceKind = 'basalt';
  nearShuttlePad = false;
  shuttleState: 'idle' | 'ascending' | 'descending' = 'idle';
  private shuttleProgress = 0;

  private checkpointPos = new THREE.Vector3();
  private checkpointYaw = Math.PI;
  private jumpQueued = false;

  private readonly raycaster = new THREE.Raycaster();
  private dioramaData: DioramaPhysicsData | null = null;

  constructor() {
    this.raycaster.near = 0.05;
    this.raycaster.far = 12;
  }

  setDioramaData(data: DioramaPhysicsData): void {
    this.dioramaData = data;
  }

  resetTo(pos: [number, number, number], yaw: number): void {
    this.prevPos.set(pos[0], pos[1], pos[2]);
    this.currPos.set(pos[0], pos[1], pos[2]);
    this.renderPos.copy(this.currPos);
    this.checkpointPos.copy(this.currPos);
    this.checkpointYaw = yaw;
    this.prevYaw = yaw;
    this.currYaw = yaw;
    this.renderYaw = yaw;
    this.velocity.set(0, 0, 0);
    this.accumulator = 0;
    this.isGrounded = true;
    this.isSlipping = false;
    this.shuttleState = 'idle';
    this.shuttleProgress = 0;
  }

  queueJump(): void {
    this.jumpQueued = true;
  }

  triggerShuttle(): boolean {
    const pad = this.dioramaData?.shuttlePad;
    if (!pad || this.shuttleState !== 'idle') return false;
    const dLower = Math.hypot(this.currPos.x - pad.lowerPos.x, this.currPos.z - pad.lowerPos.z);
    const dUpper = Math.hypot(this.currPos.x - pad.upperPos.x, this.currPos.z - pad.upperPos.z);

    if (dLower <= pad.triggerRadius + 2.5 && Math.abs(this.currPos.y - pad.lowerPos.y) < 4) {
      this.shuttleState = 'ascending';
      this.shuttleProgress = 0;
      this.velocity.set(0, 0, 0);
      return true;
    }
    if (dUpper <= pad.triggerRadius + 3.0 && Math.abs(this.currPos.y - pad.upperPos.y) < 5) {
      this.shuttleState = 'descending';
      this.shuttleProgress = 0;
      this.velocity.set(0, 0, 0);
      return true;
    }
    return false;
  }

  /**
   * Direct quick-board for HUD button: warps/rides shuttle to Tembo Galleria or back to Plaza
   */
  boardShuttleFromAnywhere(): boolean {
    const pad = this.dioramaData?.shuttlePad;
    if (!pad || this.shuttleState !== 'idle') return false;
    const isAtTop = this.currPos.y > (pad.lowerPos.y + pad.upperPos.y) * 0.5;
    if (isAtTop) {
      this.currPos.copy(pad.upperPos);
      this.prevPos.copy(pad.upperPos);
      this.shuttleState = 'descending';
    } else {
      this.currPos.copy(pad.lowerPos);
      this.prevPos.copy(pad.lowerPos);
      this.shuttleState = 'ascending';
    }
    this.shuttleProgress = 0;
    this.velocity.set(0, 0, 0);
    return true;
  }

  step(frameDt: number, input: PhysicsInput, difficulty: DifficultyConfig, events: PhysicsEvents): void {
    const clampedDt = Math.min(frameDt, MAX_FRAME_DT);
    this.accumulator += clampedDt;

    if (input.jumpPressed) {
      this.jumpQueued = true;
    }

    while (this.accumulator >= FIXED_DT) {
      this.fixedTick(FIXED_DT, input, difficulty, events);
      this.accumulator -= FIXED_DT;
    }

    const alpha = this.accumulator / FIXED_DT;
    this.renderPos.lerpVectors(this.prevPos, this.currPos, alpha);

    // Shortest-angle yaw interpolation
    let diff = this.currYaw - this.prevYaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.renderYaw = this.prevYaw + diff * alpha;
  }

  private fixedTick(dt: number, input: PhysicsInput, difficulty: DifficultyConfig, events: PhysicsEvents): void {
    this.prevPos.copy(this.currPos);
    this.prevYaw = this.currYaw;

    // Handle Tembo Shuttle animated elevator ride
    const pad = this.dioramaData?.shuttlePad;
    if (pad) {
      const distLower = Math.hypot(this.currPos.x - pad.lowerPos.x, this.currPos.z - pad.lowerPos.z);
      const distUpper = Math.hypot(this.currPos.x - pad.upperPos.x, this.currPos.z - pad.upperPos.z);
      this.nearShuttlePad =
        (distLower <= pad.triggerRadius && Math.abs(this.currPos.y - pad.lowerPos.y) < 3) ||
        (distUpper <= pad.triggerRadius && Math.abs(this.currPos.y - pad.upperPos.y) < 4);

      if (this.shuttleState !== 'idle') {
        this.shuttleProgress = Math.min(1, this.shuttleProgress + dt / 2.2);
        const eased = this.shuttleProgress < 0.5
          ? 4 * this.shuttleProgress * this.shuttleProgress * this.shuttleProgress
          : 1 - Math.pow(-2 * this.shuttleProgress + 2, 3) / 2;

        if (this.shuttleState === 'ascending') {
          this.currPos.lerpVectors(pad.lowerPos, pad.upperPos, eased);
        } else {
          this.currPos.lerpVectors(pad.upperPos, pad.lowerPos, eased);
        }
        this.isGrounded = true;
        this.isSlipping = false;
        this.surface = 'glass';
        if (this.shuttleProgress >= 1) {
          this.shuttleState = 'idle';
          this.checkpointPos.copy(this.currPos);
        }
        return;
      }
    } else {
      this.nearShuttlePad = false;
    }

    // Build camera-relative movement vector
    const sinY = Math.sin(input.cameraYaw);
    const cosY = Math.cos(input.cameraYaw);
    // Camera forward in XZ is (-sinY, -cosY), right is (cosY, -sinY)
    const wishX = -sinY * input.moveForward + cosY * input.moveRight;
    const wishZ = -cosY * input.moveForward - sinY * input.moveRight;
    _wishDir.set(wishX, 0, wishZ);
    const wishLen = _wishDir.length();
    if (wishLen > 1e-4) {
      _wishDir.divideScalar(wishLen);
    }

    const targetSpeed = difficulty.moveSpeed * (input.sprint ? difficulty.sprintMultiplier : 1.0);
    const dampingRate = 1 / Math.max(0.03, difficulty.dampingTime);

    if (wishLen > 1e-4) {
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, _wishDir.x * targetSpeed, dampingRate, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, _wishDir.z * targetSpeed, dampingRate, dt);
      const targetYaw = Math.atan2(_wishDir.x, _wishDir.z);
      let yawDelta = targetYaw - this.currYaw;
      while (yawDelta > Math.PI) yawDelta -= Math.PI * 2;
      while (yawDelta < -Math.PI) yawDelta += Math.PI * 2;
      this.currYaw += yawDelta * Math.min(1, dt * 12);
    } else {
      this.velocity.x = THREE.MathUtils.damp(this.velocity.x, 0, dampingRate * 1.15, dt);
      this.velocity.z = THREE.MathUtils.damp(this.velocity.z, 0, dampingRate * 1.15, dt);
    }

    // High-altitude wind gusts in Standard/Pro
    if (difficulty.windStrength > 0 && this.currPos.y > 14) {
      const altScale = THREE.MathUtils.clamp((this.currPos.y - 14) / 30, 0, 1);
      const gust = Math.sin(input.elapsedTime * 1.7) * 0.65 + Math.cos(input.elapsedTime * 3.1) * 0.35;
      this.velocity.x += gust * difficulty.windStrength * altScale * 2.4 * dt;
    }

    // Hop / step-assist
    if (this.jumpQueued && this.isGrounded) {
      this.velocity.y = 6.2;
      this.isGrounded = false;
    }
    this.jumpQueued = false;

    // Gravity
    if (!this.isGrounded) {
      this.velocity.y -= 18.5 * dt;
    }

    // XPBD sub-stepping for smooth stair/ramp/slope traversal and collision sliding
    const subSteps = difficulty.subSteps;
    const subDt = dt / subSteps;
    let bumpedThisTick = false;
    let maxBumpSpeed = 0;

    for (let s = 0; s < subSteps; s++) {
      this.currPos.x += this.velocity.x * subDt;
      this.currPos.y += this.velocity.y * subDt;
      this.currPos.z += this.velocity.z * subDt;

      // Resolve cylinder obstacle slide-along-normal
      if (this.dioramaData) {
        for (let i = 0; i < this.dioramaData.obstacles.length; i++) {
          const obs = this.dioramaData.obstacles[i];
          if (this.currPos.y + 1.8 < obs.minY || this.currPos.y > obs.maxY) continue;
          const dx = this.currPos.x - obs.x;
          const dz = this.currPos.z - obs.z;
          const dist = Math.hypot(dx, dz);
          const minDist = obs.radius + CHARACTER_RADIUS;
          if (dist < minDist) {
            const nx = dist > 1e-5 ? dx / dist : 1;
            const nz = dist > 1e-5 ? dz / dist : 0;
            const penetration = minDist - dist;
            this.currPos.x += nx * (penetration + 0.002);
            this.currPos.z += nz * (penetration + 0.002);

            const vn = this.velocity.x * nx + this.velocity.z * nz;
            if (vn < 0) {
              maxBumpSpeed = Math.max(maxBumpSpeed, -vn);
              bumpedThisTick = true;
              this.velocity.x -= vn * nx;
              this.velocity.z -= vn * nz;
            }
          }
        }

        // Resolve ring guardrails (decks, spiral ramps)
        for (let i = 0; i < this.dioramaData.guardrails.length; i++) {
          const rail = this.dioramaData.guardrails[i];
          if (this.currPos.y < rail.minY || this.currPos.y > rail.maxY) continue;
          const dx = this.currPos.x - rail.centerX;
          const dz = this.currPos.z - rail.centerZ;
          const r = Math.hypot(dx, dz);
          if (r < 1e-4) continue;
          const nx = dx / r;
          const nz = dz / r;

          // Keep inside outer radius if approaching edge
          const outerLimit = rail.outerRadius - CHARACTER_RADIUS;
          if (r > outerLimit && r < rail.outerRadius + 1.4) {
            const cushion = difficulty.edgeForgiveness === 'soft-repel' ? 0.05 : 0.01;
            this.currPos.x = rail.centerX + nx * (outerLimit - cushion);
            this.currPos.z = rail.centerZ + nz * (outerLimit - cushion);
            const vn = this.velocity.x * nx + this.velocity.z * nz;
            if (vn > 0) {
              maxBumpSpeed = Math.max(maxBumpSpeed, vn);
              bumpedThisTick = true;
              this.velocity.x -= vn * nx;
              this.velocity.z -= vn * nz;
            }
          }

          // Keep outside inner core radius
          const innerLimit = rail.innerRadius + CHARACTER_RADIUS;
          if (r < innerLimit && r > rail.innerRadius - 1.2) {
            this.currPos.x = rail.centerX + nx * (innerLimit + 0.01);
            this.currPos.z = rail.centerZ + nz * (innerLimit + 0.01);
            const vn = this.velocity.x * nx + this.velocity.z * nz;
            if (vn < 0) {
              maxBumpSpeed = Math.max(maxBumpSpeed, -vn);
              bumpedThisTick = true;
              this.velocity.x -= vn * nx;
              this.velocity.z -= vn * nz;
            }
          }
        }
      }

      // Outer circular diorama boundary (R = 47.5m)
      const radialDist = Math.hypot(this.currPos.x, this.currPos.z);
      const maxR = BOUNDARY_COLLISION_RADIUS - CHARACTER_RADIUS;
      if (radialDist > maxR) {
        const nx = this.currPos.x / radialDist;
        const nz = this.currPos.z / radialDist;
        this.currPos.x = nx * maxR;
        this.currPos.z = nz * maxR;
        const vn = this.velocity.x * nx + this.velocity.z * nz;
        if (vn > 0) {
          maxBumpSpeed = Math.max(maxBumpSpeed, vn);
          bumpedThisTick = true;
          this.velocity.x -= vn * nx;
          this.velocity.z -= vn * nz;
        }
      }

      // Ground & XPBD step probe
      const ground = this.probeGround(this.currPos.x, this.currPos.y, this.currPos.z);
      const stepTolerance = 0.65;

      if (ground.y >= this.currPos.y - 0.04 && ground.y - this.currPos.y <= stepTolerance && this.velocity.y <= 0.6) {
        // XPBD constraint projection C(x) = 0 onto walkable surface
        this.currPos.y = ground.y;
        this.velocity.y = 0;
        this.isGrounded = true;
        this.slopeDeg = ground.slopeDeg;
        this.surface = ground.surface;

        // Steep slope check
        if (ground.slopeDeg > difficulty.maxSlopeDeg) {
          this.isSlipping = true;
          // Slide downhill along surface normal XZ projection
          const slideMag = (ground.slopeDeg - difficulty.maxSlopeDeg) * 0.35;
          this.velocity.x += ground.normal.x * slideMag * subDt * 8;
          this.velocity.z += ground.normal.z * slideMag * subDt * 8;
          events.onSlip();
        } else {
          this.isSlipping = false;
          // Save safe checkpoint periodically on flat walkable zones
          if (ground.slopeDeg < 26) {
            this.checkpointPos.copy(this.currPos);
          }
        }
      } else if (this.currPos.y < ground.y) {
        this.currPos.y = ground.y;
        this.velocity.y = 0;
        this.isGrounded = true;
        this.slopeDeg = ground.slopeDeg;
        this.surface = ground.surface;
      } else {
        this.isGrounded = false;
        this.isSlipping = false;
      }
    }

    if (bumpedThisTick && maxBumpSpeed > 1.4) {
      events.onBump(maxBumpSpeed);
    }

    // Pro checkpoint safety if explorer ever drops below diorama plate
    if (this.currPos.y < -3.0) {
      this.currPos.copy(this.checkpointPos);
      this.prevPos.copy(this.checkpointPos);
      this.velocity.set(0, 0, 0);
    }
  }

  private probeGround(x: number, y: number, z: number): {
    y: number;
    slopeDeg: number;
    surface: SurfaceKind;
    normal: THREE.Vector3;
  } {
    const data = this.dioramaData;
    let bestY = data ? data.heightFallback(x, z) : 0;
    let bestNormal = new THREE.Vector3(0, 1, 0);
    let bestSurface: SurfaceKind = bestY > 22 ? 'snow' : 'basalt';

    if (data && data.walkableMeshes.length > 0) {
      _rayOrigin.set(x, y + 1.4, z);
      this.raycaster.set(_rayOrigin, _rayDown);
      const hits = this.raycaster.intersectObjects(data.walkableMeshes, false);
      for (let i = 0; i < hits.length; i++) {
        const hit = hits[i];
        if (hit.point.y <= y + 1.15 && hit.point.y >= bestY - 0.05) {
          bestY = hit.point.y;
          if (hit.face) {
            bestNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld).normalize();
            if (bestNormal.y < 0) bestNormal.negate();
          }
          const taggedSurface = hit.object.userData.surface as SurfaceKind | undefined;
          if (taggedSurface) {
            bestSurface = taggedSurface;
          }
          break;
        }
      }
    }

    const slopeDeg = THREE.MathUtils.radToDeg(Math.acos(THREE.MathUtils.clamp(bestNormal.y, 0, 1)));
    return { y: bestY, slopeDeg, surface: bestSurface, normal: bestNormal };
  }
}
