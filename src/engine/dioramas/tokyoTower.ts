import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle, RingGuardrail } from '../physics';
import { createCircularBasePlate, DioramaInstance, disposeGroupResources } from './dioramaBase';

function orientBeam(dummy: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, thickness: number): void {
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  dummy.position.copy(mid);
  dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  dummy.scale.set(thickness, len, thickness);
  dummy.updateMatrix();
}

function towerRadiusAtY(y: number): number {
  if (y <= 25.0) {
    const t = y / 25.0;
    return THREE.MathUtils.lerp(10.5, 4.2, Math.pow(t, 0.78));
  }
  if (y <= 42.0) {
    const t = (y - 25.0) / 17.0;
    return THREE.MathUtils.lerp(4.2, 1.4, t);
  }
  return 0.7;
}

export function buildTokyoTowerDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'TokyoTowerDiorama';

  const basePlate = createCircularBasePlate(materials, 0xdc2626);
  group.add(basePlate);

  const walkableMeshes: THREE.Object3D[] = [];
  const obstacles: CylinderObstacle[] = [];
  const guardrails: RingGuardrail[] = [];

  // 1. Urban Ground Plaza (y = 0.02 to avoid Z-fighting with plate top)
  const plazaGeo = new THREE.CylinderGeometry(48.8, 48.8, 0.14, 64);
  const plazaMat = materials.createDioramaBaseMaterial();
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  plaza.userData.surface = 'pavement';
  group.add(plaza);
  walkableMeshes.push(plaza);

  // Stone approach path from Zojoji toward Tower foot
  const pathMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.78, metalness: 0.05 }),
  );
  const stonePath = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.06, 32), pathMat);
  stonePath.position.set(0, 0.15, 16);
  stonePath.receiveShadow = true;
  stonePath.userData.surface = 'pavement';
  group.add(stonePath);
  walkableMeshes.push(stonePath);

  // 2. Instanced Steel Lattice Tower (Red & White aviation bands, 55.5m total height -> 333m)
  const redSteelMat = materials.createTowerSteelMaterial(0xe63522);
  const whiteSteelMat = materials.createTowerSteelMaterial(0xf3f5f8);

  const redMatrices: THREE.Matrix4[] = [];
  const whiteMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();

  const tiers = [0, 4.5, 9.5, 14.5, 19.5, 25.0, 30.5, 36.0, 42.0];
  const cornerSigns = [
    [1, 1],
    [-1, 1],
    [-1, -1],
    [1, -1],
  ];

  for (let t = 0; t < tiers.length - 1; t++) {
    const y0 = tiers[t];
    const y1 = tiers[t + 1];
    const r0 = towerRadiusAtY(y0);
    const r1 = towerRadiusAtY(y1);
    const isRedBand = t % 2 === 0;
    const targetList = isRedBand ? redMatrices : whiteMatrices;
    const thick = y0 < 25 ? 0.32 : 0.2;

    for (let c = 0; c < 4; c++) {
      const [sx, sz] = cornerSigns[c];
      const [nx, nz] = cornerSigns[(c + 1) % 4];
      const p0 = new THREE.Vector3(sx * r0, y0, sz * r0);
      const p1 = new THREE.Vector3(sx * r1, y1, sz * r1);
      const p0Next = new THREE.Vector3(nx * r0, y0, nz * r0);
      const p1Next = new THREE.Vector3(nx * r1, y1, nz * r1);

      // Corner leg
      orientBeam(dummy, p0, p1, thick);
      targetList.push(dummy.matrix.clone());

      // Horizontal ring beam at top of tier
      orientBeam(dummy, p1, p1Next, thick * 0.75);
      targetList.push(dummy.matrix.clone());

      // X-brace diagonals
      orientBeam(dummy, p0, p1Next, thick * 0.52);
      targetList.push(dummy.matrix.clone());
      orientBeam(dummy, p0Next, p1, thick * 0.52);
      targetList.push(dummy.matrix.clone());
    }
  }

  // Top spire mast (42m to 55.5m)
  orientBeam(dummy, new THREE.Vector3(0, 42, 0), new THREE.Vector3(0, 50, 0), 0.45);
  redMatrices.push(dummy.matrix.clone());
  orientBeam(dummy, new THREE.Vector3(0, 50, 0), new THREE.Vector3(0, 55.5, 0), 0.25);
  whiteMatrices.push(dummy.matrix.clone());

  const beamGeo = new THREE.BoxGeometry(1, 1, 1);
  const redLattice = new THREE.InstancedMesh(beamGeo, redSteelMat, redMatrices.length);
  redLattice.castShadow = true;
  redMatrices.forEach((m, i) => redLattice.setMatrixAt(i, m));
  redLattice.instanceMatrix.needsUpdate = true;
  redLattice.computeBoundingSphere();

  const whiteLattice = new THREE.InstancedMesh(beamGeo, whiteSteelMat, whiteMatrices.length);
  whiteLattice.castShadow = true;
  whiteMatrices.forEach((m, i) => whiteLattice.setMatrixAt(i, m));
  whiteLattice.instanceMatrix.needsUpdate = true;
  whiteLattice.computeBoundingSphere();
  group.add(redLattice, whiteLattice);

  // Central elevator/core column (collision obstacle + structural anchor)
  const coreMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.55, metalness: 0.45 }),
  );
  const coreMesh = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.2, 42, 16), coreMat);
  coreMesh.position.y = 21;
  coreMesh.castShadow = true;
  group.add(coreMesh);
  obstacles.push({ x: 0, z: 0, minY: 0, maxY: 42, radius: 2.2 });

  // 3. Walkable 600-Step Open-Air Spiral Staircase (y = 0.14m -> y = 25.0m Main Observation Deck)
  const stairStartY = 0.14;
  const stairEndY = 25.0;
  const stepCount = 150; // 150 instanced flights representing the 600-step ascent
  const stepGeo = new THREE.BoxGeometry(2.3, 0.16, 0.72);
  const stepMat = materials.createTowerSteelMaterial(0xcbd5e1);
  const stepInstances = new THREE.InstancedMesh(stepGeo, stepMat, stepCount);
  stepInstances.castShadow = true;
  stepInstances.receiveShadow = true;

  // Also build a smooth continuous walkable spiral ribbon over the stairs for silky XPBD climbing!
  const ribbonVerts: number[] = [];
  const ribbonIndices: number[] = [];
  const totalTurns = 3.25;
  const startAngle = Math.PI * 0.5; // Facing +Z approach

  for (let i = 0; i <= stepCount; i++) {
    const t = i / stepCount;
    const y = THREE.MathUtils.lerp(stairStartY, stairEndY, t);
    const theta = startAngle + t * Math.PI * 2 * totalTurns;
    const centerR = THREE.MathUtils.lerp(7.6, 4.4, t);
    const halfW = 1.25;

    const rIn = centerR - halfW;
    const rOut = centerR + halfW;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    // Note: theta=PI/2 => x=0, z=+R
    ribbonVerts.push(cos * rIn, y, sin * rIn);
    ribbonVerts.push(cos * rOut, y, sin * rOut);

    if (i < stepCount) {
      const base = i * 2;
      ribbonIndices.push(base, base + 1, base + 2);
      ribbonIndices.push(base + 1, base + 3, base + 2);

      // Visual step instance
      const midTheta = theta + (Math.PI * 2 * totalTurns) / (stepCount * 2);
      dummy.position.set(Math.cos(midTheta) * centerR, y + 0.06, Math.sin(midTheta) * centerR);
      dummy.rotation.set(0, -midTheta, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stepInstances.setMatrixAt(i, dummy.matrix);
    }
  }
  stepInstances.instanceMatrix.needsUpdate = true;
  stepInstances.computeBoundingSphere();
  group.add(stepInstances);

  const spiralRampGeo = new THREE.BufferGeometry();
  spiralRampGeo.setAttribute('position', new THREE.Float32BufferAttribute(ribbonVerts, 3));
  spiralRampGeo.setIndex(ribbonIndices);
  spiralRampGeo.computeVertexNormals();
  const invisibleRampMat = materials.track(
    new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
  );
  const spiralRampMesh = new THREE.Mesh(spiralRampGeo, invisibleRampMat);
  spiralRampMesh.userData.surface = 'steel';
  group.add(spiralRampMesh);
  walkableMeshes.push(spiralRampMesh);

  // Entry ramp at foot of stairs so player walks smoothly onto first step
  const entryRamp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 5.2), stepMat);
  entryRamp.position.set(0, 0.25, 9.8);
  entryRamp.rotation.x = 0.08;
  entryRamp.receiveShadow = true;
  entryRamp.userData.surface = 'steel';
  group.add(entryRamp);
  walkableMeshes.push(entryRamp);

  // 4. Main Observation Deck (y = 25.0m -> 150m) + Skywalk Glass Floor Windows
  const deckGroup = new THREE.Group();
  deckGroup.position.y = 25.0;

  // Walkable ring deck (r = 3.2m to 7.4m, leaving 4 cut-out glass window bays)
  const deckWalkableGeo = new THREE.RingGeometry(2.5, 7.6, 32);
  deckWalkableGeo.rotateX(-Math.PI / 2);
  const deckMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.42, metalness: 0.45, side: THREE.DoubleSide }),
  );
  const deckFloor = new THREE.Mesh(deckWalkableGeo, deckMat);
  deckFloor.position.y = 0.02;
  deckFloor.receiveShadow = true;
  deckFloor.userData.surface = 'steel';
  deckGroup.add(deckFloor);
  walkableMeshes.push(deckFloor);

  // Deck underside fascia & upper canopy roof
  const fascia = new THREE.Mesh(new THREE.CylinderGeometry(7.7, 7.1, 1.4, 24), whiteSteelMat);
  fascia.position.y = -0.72;
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.8, 1.2, 24), redSteelMat);
  canopy.position.y = 3.6;
  deckGroup.add(fascia, canopy);

  // Transparent Skywalk Glass Floor panels (OpenPBR dielectric glass)
  const glassMat = materials.createSkywalkGlassMaterial();
  const glassWall = new THREE.Mesh(
    new THREE.CylinderGeometry(7.55, 7.55, 2.9, 24, 1, true),
    glassMat,
  );
  glassWall.position.y = 1.5;
  glassWall.renderOrder = 2;
  deckGroup.add(glassWall);

  // 4 Skywalk Floor Window bays looking 150m down
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const winMesh = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 2.2), glassMat);
    winMesh.position.set(Math.cos(angle) * 5.2, 0.06, Math.sin(angle) * 5.2);
    winMesh.rotation.y = -angle;
    winMesh.renderOrder = 3;
    winMesh.userData.surface = 'glass';
    deckGroup.add(winMesh);
    walkableMeshes.push(winMesh);
  }
  group.add(deckGroup);

  guardrails.push({
    centerX: 0,
    centerZ: 0,
    minY: 24.4,
    maxY: 27.5,
    innerRadius: 2.6,
    outerRadius: 7.4,
  });

  // Top Observation Deck accent (36.0m)
  const topDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 2.9, 1.8, 16), whiteSteelMat);
  topDeck.position.y = 36.2;
  group.add(topDeck);

  // 5. Zojoji Temple Sangedatsu-mon Gate (composite 8-part temple gate)
  const lacquerMat = materials.createToriiLacquerMaterial();
  const roofTileMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.62, metalness: 0.15 }),
  );
  const zojoji = new THREE.Group();
  zojoji.position.set(0, 0.14, 34);

  const zPlatform = new THREE.Mesh(new THREE.BoxGeometry(14, 0.6, 6.5), pathMat);
  zPlatform.position.y = 0.3;
  zPlatform.receiveShadow = true;

  for (let px = -5; px <= 5; px += 2.5) {
    if (Math.abs(px) < 1) continue;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 4.4, 8), lacquerMat);
    col.position.set(px, 2.6, 1.4);
    col.castShadow = true;
    const colBack = col.clone();
    colBack.position.z = -1.4;
    zojoji.add(col, colBack);
    obstacles.push(
      { x: px, z: 35.4, minY: 0, maxY: 5.5, radius: 0.45 },
      { x: px, z: 32.6, minY: 0, maxY: 5.5, radius: 0.45 },
    );
  }

  const lowerRoof = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.45, 7.2), roofTileMat);
  lowerRoof.position.y = 4.9;
  lowerRoof.castShadow = true;

  const upperBody = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.0, 4.5), lacquerMat);
  upperBody.position.y = 6.1;
  upperBody.castShadow = true;

  const upperRoof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 2.2, 4), roofTileMat);
  upperRoof.rotation.y = Math.PI / 4;
  upperRoof.scale.set(1.25, 1, 0.68);
  upperRoof.position.y = 8.1;
  upperRoof.castShadow = true;

  zojoji.add(zPlatform, lowerRoof, upperBody, upperRoof);
  group.add(zojoji);

  // 6. Instanced Sakura Cherry Blossom Trees
  const treeCount = 34;
  const trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.4, 7);
  trunkGeo.translate(0, 1.2, 0);
  const trunkMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x3f2e26, roughness: 0.88, metalness: 0.0 }),
  );
  const crownGeo = new THREE.IcosahedronGeometry(1.75, 1);
  crownGeo.translate(0, 3.2, 0);
  const crownMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8, metalness: 0.0 }),
  );

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const sakuraTint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2;
    const radius = 19 + (i % 4) * 6.5;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    // Keep clear of main front path
    const safeX = Math.abs(tx) < 5 && tz > 8 ? tx + (tx >= 0 ? 7 : -7) : tx;
    const s = 0.85 + (i % 5) * 0.08;
    dummy.position.set(safeX, 0.14, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
    sakuraTint.setHSL(0.94 + (i % 3) * 0.015, 0.65, 0.78 + (i % 4) * 0.03);
    crowns.setColorAt(i, sakuraTint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // 7. Diamond Veil LED Lighting Array (Instanced LEDs + dynamic point lights)
  const ledCount = 112;
  const ledGeo = new THREE.SphereGeometry(0.18, 6, 6);
  const ledMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0xffaa55),
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
  );
  const ledMesh = new THREE.InstancedMesh(ledGeo, ledMat, ledCount);
  const ledHeights: number[] = [];
  let idx = 0;
  for (let row = 0; row < 28; row++) {
    const y = 2.0 + row * 1.45;
    const r = towerRadiusAtY(y) + 0.15;
    for (let c = 0; c < 4; c++) {
      const [sx, sz] = cornerSigns[c];
      dummy.position.set(sx * r, y, sz * r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      ledMesh.setMatrixAt(idx, dummy.matrix);
      ledHeights.push(y);
      idx++;
    }
  }
  ledMesh.instanceMatrix.needsUpdate = true;
  ledMesh.computeBoundingSphere();
  group.add(ledMesh);

  const jewelLightA = new THREE.PointLight(0xff7733, 0, 32, 1.5);
  jewelLightA.position.set(0, 14, 0);
  const jewelLightB = new THREE.PointLight(0x38bdf8, 0, 34, 1.5);
  jewelLightB.position.set(0, 29, 0);
  group.add(jewelLightA, jewelLightB);

  const ledColor = new THREE.Color();

  return {
    id: 'tokyo-tower',
    group,
    physics: {
      walkableMeshes,
      obstacles,
      guardrails,
      heightFallback: () => 0.14,
    },
    update: (elapsedTime, nightFactor) => {
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.85);
      ledMat.emissiveIntensity = 0.15 + glow * 4.2;
      jewelLightA.intensity = glow * 9.0;
      jewelLightB.intensity = glow * 8.0;

      // Diamond Veil jewel tone wave
      const phase = elapsedTime * 0.45;
      for (let i = 0; i < ledCount; i++) {
        const hue = (phase + ledHeights[i] * 0.018) % 1;
        ledColor.setHSL(hue, 0.85, 0.62);
        ledMesh.setColorAt(i, ledColor);
      }
      if (ledMesh.instanceColor) ledMesh.instanceColor.needsUpdate = true;

      jewelLightA.color.setHSL(phase % 1, 0.8, 0.58);
      jewelLightB.color.setHSL((phase + 0.35) % 1, 0.8, 0.58);
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
