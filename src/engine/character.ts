import * as THREE from 'three';
import { createContactShadowTexture } from './textures';

/**
 * Composite 10-part low-poly explorer character with bottom-center pivot (0, 0, 0),
 * eye-level FPV head pivot, contact shadow proxy, and stride/headlamp animation.
 */
export class CharacterRig {
  readonly group = new THREE.Group();
  readonly bodyGroup = new THREE.Group();
  readonly headPivot = new THREE.Object3D();

  private readonly leftLegPivot = new THREE.Group();
  private readonly rightLegPivot = new THREE.Group();
  private readonly leftArmPivot = new THREE.Group();
  private readonly rightArmPivot = new THREE.Group();
  private readonly headlampLensMat: THREE.MeshStandardMaterial;
  private readonly headlampSpot: THREE.SpotLight;
  private readonly contactShadow: THREE.Mesh;
  private readonly contactShadowTex: THREE.CanvasTexture;

  private walkPhase = 0;
  private strideAccum = 0;

  constructor() {
    this.group.name = 'CharacterRig';
    this.bodyGroup.name = 'ExplorerBody';
    this.group.add(this.bodyGroup);

    this.headPivot.position.set(0, 1.6, 0);
    this.group.add(this.headPivot);

    // Materials with varied roughness & metalness
    const parkaMat = new THREE.MeshStandardMaterial({ color: 0xd95626, roughness: 0.72, metalness: 0.04 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.02 });
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x2c221e, roughness: 0.58, metalness: 0.08 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c29b, roughness: 0.68, metalness: 0.0 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x2f5e4e, roughness: 0.78, metalness: 0.05 });
    const scarfMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.82, metalness: 0.0 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.75, metalness: 0.05 });
    this.headlampLensMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffe8b0),
      emissiveIntensity: 0.1,
      roughness: 0.2,
      metalness: 0.1,
    });

    // Legs + Boots (pivoted at hip y = 0.72)
    const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.18);
    const bootGeo = new THREE.BoxGeometry(0.2, 0.16, 0.28);

    this.leftLegPivot.position.set(-0.13, 0.72, 0);
    const lLeg = new THREE.Mesh(legGeo, pantsMat);
    lLeg.position.set(0, -0.28, 0);
    lLeg.castShadow = true;
    const lBoot = new THREE.Mesh(bootGeo, bootMat);
    lBoot.position.set(0, -0.64, 0.03);
    lBoot.castShadow = true;
    this.leftLegPivot.add(lLeg, lBoot);

    this.rightLegPivot.position.set(0.13, 0.72, 0);
    const rLeg = new THREE.Mesh(legGeo, pantsMat);
    rLeg.position.set(0, -0.28, 0);
    rLeg.castShadow = true;
    const rBoot = new THREE.Mesh(bootGeo, bootMat);
    rBoot.position.set(0, -0.64, 0.03);
    rBoot.castShadow = true;
    this.rightLegPivot.add(rLeg, rBoot);

    // Torso jacket
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.3), parkaMat);
    torso.position.set(0, 1.03, 0);
    torso.castShadow = true;

    // Scarf collar
    const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.11, 10), scarfMat);
    scarf.position.set(0, 1.36, 0);
    scarf.castShadow = true;

    // Trekking Backpack + Sleeping Roll
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), packMat);
    pack.position.set(0, 1.06, -0.24);
    pack.castShadow = true;

    const bedroll = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.42, 10), scarfMat);
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 1.34, -0.25);
    bedroll.castShadow = true;

    // Articulated Arms
    const armGeo = new THREE.BoxGeometry(0.15, 0.52, 0.15);
    this.leftArmPivot.position.set(-0.33, 1.28, 0);
    const lArm = new THREE.Mesh(armGeo, parkaMat);
    lArm.position.set(0, -0.22, 0);
    lArm.castShadow = true;
    this.leftArmPivot.add(lArm);

    this.rightArmPivot.position.set(0.33, 1.28, 0);
    const rArm = new THREE.Mesh(armGeo, parkaMat);
    rArm.position.set(0, -0.22, 0);
    rArm.castShadow = true;
    this.rightArmPivot.add(rArm);

    // Head + Explorer Cap + Headlamp
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
    head.position.set(0, 1.56, 0);
    head.castShadow = true;

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 10), capMat);
    cap.position.set(0, 1.72, 0);
    cap.castShadow = true;

    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.04, 0.16), capMat);
    capBrim.position.set(0, 1.66, 0.18);

    const headlamp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8), this.headlampLensMat);
    headlamp.rotation.x = Math.PI / 2;
    headlamp.position.set(0, 1.72, 0.19);

    this.headlampSpot = new THREE.SpotLight(0xfff1d0, 0, 24, Math.PI / 5, 0.55, 1.6);
    this.headlampSpot.position.set(0, 1.68, 0.22);
    const spotTarget = new THREE.Object3D();
    spotTarget.position.set(0, 1.2, 8);
    this.group.add(spotTarget);
    this.headlampSpot.target = spotTarget;
    this.group.add(this.headlampSpot);

    this.bodyGroup.add(
      this.leftLegPivot,
      this.rightLegPivot,
      torso,
      scarf,
      pack,
      bedroll,
      this.leftArmPivot,
      this.rightArmPivot,
      head,
      cap,
      capBrim,
      headlamp,
    );

    // Grounded contact shadow proxy
    this.contactShadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.contactShadowTex,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), shadowMat);
    this.contactShadow.rotation.x = -Math.PI / 2;
    this.contactShadow.position.set(0, 0.025, 0);
    this.group.add(this.contactShadow);
  }

  setBodyVisible(visible: boolean): void {
    this.bodyGroup.visible = visible;
    this.contactShadow.visible = visible;
  }

  /**
   * Updates limb stride, breathing, headlamp night brightness, and returns true if a footstep fired.
   */
  updateAnimation(dt: number, horizontalSpeed: number, isGrounded: boolean, nightFactor: number): boolean {
    let footstepFired = false;

    if (horizontalSpeed > 0.35 && isGrounded) {
      const rate = Math.min(14, 4.2 + horizontalSpeed * 0.9);
      this.walkPhase += dt * rate;
      const swing = Math.sin(this.walkPhase) * Math.min(0.65, horizontalSpeed * 0.08);
      this.leftLegPivot.rotation.x = swing;
      this.rightLegPivot.rotation.x = -swing;
      this.leftArmPivot.rotation.x = -swing * 0.85;
      this.rightArmPivot.rotation.x = swing * 0.85;
      this.bodyGroup.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.045;

      this.strideAccum += horizontalSpeed * dt;
      if (this.strideAccum >= 1.95) {
        this.strideAccum = 0;
        footstepFired = true;
      }
    } else if (!isGrounded) {
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, 0.28, 10, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, -0.22, 10, dt);
      this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, -0.35, 10, dt);
      this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, -0.35, 10, dt);
      this.bodyGroup.position.y = THREE.MathUtils.damp(this.bodyGroup.position.y, 0, 10, dt);
    } else {
      this.leftLegPivot.rotation.x = THREE.MathUtils.damp(this.leftLegPivot.rotation.x, 0, 12, dt);
      this.rightLegPivot.rotation.x = THREE.MathUtils.damp(this.rightLegPivot.rotation.x, 0, 12, dt);
      this.leftArmPivot.rotation.x = THREE.MathUtils.damp(this.leftArmPivot.rotation.x, 0, 12, dt);
      this.rightArmPivot.rotation.x = THREE.MathUtils.damp(this.rightArmPivot.rotation.x, 0, 12, dt);
      this.bodyGroup.position.y = THREE.MathUtils.damp(this.bodyGroup.position.y, 0, 12, dt);
      this.strideAccum = 1.4;
    }

    // Headlamp activates from twilight into night
    const lampAlpha = THREE.MathUtils.smoothstep(nightFactor, 0.3, 0.85);
    this.headlampLensMat.emissiveIntensity = 0.1 + lampAlpha * 2.4;
    this.headlampSpot.intensity = lampAlpha * 16;

    return footstepFired;
  }

  dispose(): void {
    this.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.contactShadowTex.dispose();
  }
}
