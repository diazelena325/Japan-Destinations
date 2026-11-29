import * as THREE from 'three';
import { disposeGroupResources } from './dioramas/dioramaBase';

/**
 * Composite multi-car Shinkansen bullet train + looping elevated viaduct track
 * with instanced rail sleepers, overhead catenary gantries, and wind speed streaks.
 * Train travels along -Z axis; riderMount sits inside the Lead Car panoramic cabin.
 */
export class ShinkansenRig {
  readonly group = new THREE.Group();
  readonly trainGroup = new THREE.Group();
  readonly viaductGroup = new THREE.Group();
  readonly riderMount = new THREE.Object3D();

  private readonly sleepers: THREE.InstancedMesh;
  private readonly catenaries: THREE.InstancedMesh;
  private readonly speedStreaks: THREE.InstancedMesh;
  private readonly headlightGlowMat: THREE.MeshStandardMaterial;
  private readonly headBeamMat: THREE.MeshBasicMaterial;
  private readonly windowGlowMat: THREE.MeshStandardMaterial;

  private readonly sleeperCount = 90;
  private readonly sleeperSpacing = 2.0;
  private readonly catenaryCount = 14;
  private readonly catenarySpacing = 13.0;
  private readonly streakCount = 32;

  private scrollOffset = 0;
  private readonly dummy = new THREE.Object3D();
  private readonly streakSeeds: { x: number; y: number; z: number; speed: number; len: number }[] = [];

  constructor(isSoftwareGl: boolean) {
    this.group.name = 'ShinkansenTransitRig';
    this.group.visible = false;

    // Materials
    const pearlBodyMat = new THREE.MeshPhysicalMaterial({
      color: 0xf4f7fb,
      roughness: 0.16,
      metalness: 0.08,
      clearcoat: 0.92,
      clearcoatRoughness: 0.08,
      ior: 1.5,
    });
    const cobaltStripeMat = new THREE.MeshPhysicalMaterial({
      color: 0x1d4ed8,
      roughness: 0.22,
      metalness: 0.15,
      clearcoat: 0.8,
    });
    const darkChassisMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.65,
      metalness: 0.55,
    });
    const steelMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.32,
      metalness: 0.85,
    });
    const glassCanopyMat = new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      roughness: 0.06,
      metalness: 0.14,
      ior: 1.52,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      transparent: true,
      opacity: isSoftwareGl ? 0.34 : 0.28,
      depthWrite: false,
    });
    this.windowGlowMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: new THREE.Color(0xffd28a),
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.2,
    });
    this.headlightGlowMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xfff4d4),
      emissiveIntensity: 2.5,
      roughness: 0.1,
    });
    const taillightMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: new THREE.Color(0xef4444),
      emissiveIntensity: 2.0,
      roughness: 0.2,
    });

    // ------------------------------------------------------------------
    // 1. Lead Car (Aerodynamic N700S/E5 Nose + Panoramic Explorer Cabin)
    // ------------------------------------------------------------------
    const leadCar = new THREE.Group();

    // Main fuselage shell
    const leadHull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.35, 11.5), pearlBodyMat);
    leadHull.position.set(0, 1.85, 0);
    leadHull.castShadow = true;

    // Aerodynamic rounded roof spine
    const roofSpine = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.32, 11.5, 16, 1, false, -Math.PI / 2, Math.PI), pearlBodyMat);
    roofSpine.rotation.x = Math.PI / 2;
    roofSpine.rotation.z = Math.PI / 2;
    roofSpine.scale.set(0.45, 1, 1.02);
    roofSpine.position.set(0, 3.0, 0);

    // Sculpted duck-bill Shinkansen nose cone extending forward along -Z
    const nosePoints: THREE.Vector2[] = [
      new THREE.Vector2(0.01, 6.2),
      new THREE.Vector2(0.32, 5.5),
      new THREE.Vector2(0.72, 4.1),
      new THREE.Vector2(1.08, 2.3),
      new THREE.Vector2(1.35, 0.0),
    ];
    const noseGeo = new THREE.LatheGeometry(nosePoints, 18);
    noseGeo.rotateX(-Math.PI / 2);
    noseGeo.scale(1.02, 0.72, 1.0);
    const noseMesh = new THREE.Mesh(noseGeo, pearlBodyMat);
    noseMesh.position.set(0, 1.52, -5.75);
    noseMesh.castShadow = true;

    // Cobalt blue Shinkansen livery stripes (both flanks + nose wrap)
    const stripeLeft = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 11.6), cobaltStripeMat);
    stripeLeft.position.set(-1.36, 1.45, 0);
    const stripeRight = stripeLeft.clone();
    stripeRight.position.x = 1.36;

    const lowerTrimLeft = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 11.6), cobaltStripeMat);
    lowerTrimLeft.position.set(-1.36, 1.08, 0);
    const lowerTrimRight = lowerTrimLeft.clone();
    lowerTrimRight.position.x = 1.36;

    // Panoramic glass cockpit / observation dome where the explorer rides!
    const cabinDeck = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.18, 4.2), darkChassisMat);
    cabinDeck.position.set(0, 2.1, -2.5);

    const panoramicGlass = new THREE.Mesh(new THREE.BoxGeometry(2.74, 1.12, 4.6), glassCanopyMat);
    panoramicGlass.position.set(0, 2.85, -2.5);
    panoramicGlass.renderOrder = 3;

    // Cockpit windshield strip on nose
    const cockpitGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.48, 1.6), this.windowGlowMat);
    cockpitGlass.position.set(0, 2.25, -7.2);
    cockpitGlass.rotation.x = 0.34;

    // Dual headlights + volumetric beam cones (no SpotLight to avoid scene shader recompile)
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), this.headlightGlowMat);
    headL.position.set(-0.58, 1.66, -9.75);
    const headR = headL.clone();
    headR.position.x = 0.58;

    this.headBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfff3cc,
      transparent: true,
      opacity: 0.12,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beamGeo = new THREE.ConeGeometry(1.8, 14, 12, 1, true);
    beamGeo.rotateX(Math.PI / 2);
    beamGeo.translate(0, 0, -7.2);
    const beamL = new THREE.Mesh(beamGeo, this.headBeamMat);
    beamL.position.set(-0.58, 1.62, -9.85);
    const beamR = new THREE.Mesh(beamGeo, this.headBeamMat);
    beamR.position.set(0.58, 1.62, -9.85);

    // Bogies & wheelsets under lead car
    const bogieGeo = new THREE.BoxGeometry(2.2, 0.46, 2.6);
    const bogieFront = new THREE.Mesh(bogieGeo, darkChassisMat);
    bogieFront.position.set(0, 0.45, -3.5);
    const bogieRear = new THREE.Mesh(bogieGeo, darkChassisMat);
    bogieRear.position.set(0, 0.45, 3.8);

    // Side passenger window ribbon behind observation dome
    const winRibbonL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.58, 5.2), this.windowGlowMat);
    winRibbonL.position.set(-1.36, 2.38, 2.6);
    const winRibbonR = winRibbonL.clone();
    winRibbonR.position.x = 1.36;

    // Explorer mount inside the panoramic observation cabin (standing tall & looking forward!)
    this.riderMount.position.set(0, 2.18, -2.5);
    this.riderMount.rotation.y = Math.PI; // CharacterRig faces +Z locally; rotate PI to face -Z forward

    leadCar.add(
      leadHull,
      roofSpine,
      noseMesh,
      stripeLeft,
      stripeRight,
      lowerTrimLeft,
      lowerTrimRight,
      cabinDeck,
      panoramicGlass,
      cockpitGlass,
      headL,
      headR,
      beamL,
      beamR,
      bogieFront,
      bogieRear,
      winRibbonL,
      winRibbonR,
      this.riderMount,
    );
    this.trainGroup.add(leadCar);

    // ------------------------------------------------------------------
    // 2. Trailing Passenger Coaches (2 articulated coaches + pantograph + tail)
    // ------------------------------------------------------------------
    const buildCoach = (zOffset: number, hasPantograph: boolean, isTail: boolean) => {
      const coach = new THREE.Group();
      coach.position.set(0, 0, zOffset);

      // Articulated bellows coupler
      const bellows = new THREE.Mesh(new THREE.BoxGeometry(2.15, 2.05, 1.1), darkChassisMat);
      bellows.position.set(0, 1.82, -6.75);

      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.7, 2.35, 12.2), pearlBodyMat);
      hull.position.set(0, 1.85, 0);
      hull.castShadow = true;

      const sL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 12.2), cobaltStripeMat);
      sL.position.set(-1.36, 1.45, 0);
      const sR = sL.clone();
      sR.position.x = 1.36;

      const wL = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 10.6), this.windowGlowMat);
      wL.position.set(-1.36, 2.35, 0);
      const wR = wL.clone();
      wR.position.x = 1.36;

      const b1 = new THREE.Mesh(bogieGeo, darkChassisMat);
      b1.position.set(0, 0.45, -3.9);
      const b2 = new THREE.Mesh(bogieGeo, darkChassisMat);
      b2.position.set(0, 0.45, 3.9);

      coach.add(bellows, hull, sL, sR, wL, wR, b1, b2);

      if (hasPantograph) {
        const pantoBase = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.18, 1.4), darkChassisMat);
        pantoBase.position.set(0, 3.1, 0);
        const pantoArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), steelMat);
        pantoArm.position.set(0, 3.52, -0.15);
        pantoArm.rotation.x = 0.45;
        const pantoHead = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 0.18), steelMat);
        pantoHead.position.set(0, 3.92, 0.05);
        coach.add(pantoBase, pantoArm, pantoHead);
      }

      if (isTail) {
        const tailCone = new THREE.Mesh(noseGeo, pearlBodyMat);
        tailCone.rotation.y = Math.PI;
        tailCone.position.set(0, 1.52, 6.1);
        const tailL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), taillightMat);
        tailL.position.set(-0.58, 1.66, 10.1);
        const tailR = tailL.clone();
        tailR.position.x = 0.58;
        coach.add(tailCone, tailL, tailR);
      }

      this.trainGroup.add(coach);
    };

    buildCoach(13.0, true, false);
    buildCoach(26.2, false, true);

    this.group.add(this.trainGroup);

    // ------------------------------------------------------------------
    // 3. Elevated Shinkansen Concrete Viaduct + Looping Rails, Ties, Catenaries & Speed Streaks
    // ------------------------------------------------------------------
    const viaductDeckMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.78,
      metalness: 0.08,
    });
    const parapetMat = new THREE.MeshStandardMaterial({
      color: 0x64748b,
      roughness: 0.72,
      metalness: 0.1,
    });

    const deck = new THREE.Mesh(new THREE.BoxGeometry(7.8, 1.1, 180), viaductDeckMat);
    deck.position.set(0, -0.55, 0);
    deck.receiveShadow = true;

    const wallL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.85, 180), parapetMat);
    wallL.position.set(-3.75, 0.42, 0);
    const wallR = wallL.clone();
    wallR.position.x = 3.75;

    // Continuous polished twin steel rails
    const railL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 180), steelMat);
    railL.position.set(-0.92, 0.15, 0);
    const railR = railL.clone();
    railR.position.x = 0.92;

    this.viaductGroup.add(deck, wallL, wallR, railL, railR);

    // Instanced concrete rail sleepers (ties)
    const sleeperGeo = new THREE.BoxGeometry(2.6, 0.12, 0.34);
    const sleeperMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 });
    this.sleepers = new THREE.InstancedMesh(sleeperGeo, sleeperMat, this.sleeperCount);
    this.sleepers.frustumCulled = false;
    this.viaductGroup.add(this.sleepers);

    // Instanced overhead catenary gantries
    const mastGeo = new THREE.BoxGeometry(0.22, 6.2, 0.22);
    const mastMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.65 });
    this.catenaries = new THREE.InstancedMesh(mastGeo, mastMat, this.catenaryCount);
    this.catenaries.frustumCulled = false;
    this.viaductGroup.add(this.catenaries);

    // Speed-streak airflow lines rushing past
    const streakGeo = new THREE.BoxGeometry(0.05, 0.05, 4.5);
    const streakMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    this.speedStreaks = new THREE.InstancedMesh(streakGeo, streakMat, this.streakCount);
    this.speedStreaks.frustumCulled = false;
    for (let i = 0; i < this.streakCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.streakSeeds.push({
        x: side * (2.6 + (i % 5) * 1.4),
        y: 1.2 + (i % 4) * 1.1,
        z: ((i / this.streakCount) - 0.5) * 110,
        speed: 1.1 + (i % 4) * 0.2,
        len: 0.8 + (i % 3) * 0.5,
      });
    }
    this.viaductGroup.add(this.speedStreaks);

    this.group.add(this.viaductGroup);
    this.update(0, 0, 0, 0);
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
    if (!visible) {
      this.scrollOffset = 0;
    }
  }

  /**
   * Animates looping viaduct ties, catenary gantries, train micro-suspension,
   * speed streaks, and twilight/night cabin glow.
   */
  update(dt: number, speedNorm: number, elapsedTime: number, nightFactor: number): void {
    const worldSpeed = speedNorm * 88; // Visual track speed (~285 km/h scale)
    this.scrollOffset += worldSpeed * dt;

    // Gentle high-speed suspension float
    const bob = Math.sin(elapsedTime * 16) * 0.025 * speedNorm;
    const roll = Math.sin(elapsedTime * 3.1) * 0.012 * speedNorm;
    this.trainGroup.position.y = bob;
    this.trainGroup.rotation.z = roll;

    // Loop sleepers backward (+Z relative to train heading -Z)
    const sleeperSpan = this.sleeperCount * this.sleeperSpacing;
    for (let i = 0; i < this.sleeperCount; i++) {
      const rawZ = i * this.sleeperSpacing + (this.scrollOffset % sleeperSpan);
      const z = ((rawZ % sleeperSpan) + sleeperSpan) % sleeperSpan - sleeperSpan * 0.5;
      this.dummy.position.set(0, 0.06, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.sleepers.setMatrixAt(i, this.dummy.matrix);
    }
    this.sleepers.instanceMatrix.needsUpdate = true;

    // Loop overhead catenary masts along right side of viaduct
    const catSpan = this.catenaryCount * this.catenarySpacing;
    for (let i = 0; i < this.catenaryCount; i++) {
      const rawZ = i * this.catenarySpacing + (this.scrollOffset % catSpan);
      const z = ((rawZ % catSpan) + catSpan) % catSpan - catSpan * 0.5;
      this.dummy.position.set(-3.3, 3.0, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.catenaries.setMatrixAt(i, this.dummy.matrix);
    }
    this.catenaries.instanceMatrix.needsUpdate = true;

    // Speed streaks scaled by train velocity
    const streakSpan = 110;
    for (let i = 0; i < this.streakCount; i++) {
      const s = this.streakSeeds[i];
      const rawZ = s.z + this.scrollOffset * s.speed * 1.45;
      const z = ((rawZ % streakSpan) + streakSpan) % streakSpan - streakSpan * 0.5;
      this.dummy.position.set(s.x, s.y, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, Math.max(0.01, speedNorm * s.len));
      this.dummy.updateMatrix();
      this.speedStreaks.setMatrixAt(i, this.dummy.matrix);
    }
    this.speedStreaks.instanceMatrix.needsUpdate = true;
    this.speedStreaks.visible = speedNorm > 0.18;

    // Night/twilight window glow & headlight boost
    const glow = THREE.MathUtils.smoothstep(nightFactor, 0.15, 0.85);
    this.windowGlowMat.emissiveIntensity = 0.35 + glow * 2.1;
    this.headlightGlowMat.emissiveIntensity = 1.6 + glow * 3.0;
    this.headBeamMat.opacity = 0.04 + glow * 0.22;
  }

  dispose(): void {
    disposeGroupResources(this.group);
  }
}
