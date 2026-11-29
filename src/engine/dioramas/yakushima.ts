import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle } from '../physics';
import { createCircularBasePlate, DioramaInstance, disposeGroupResources } from './dioramaBase';

/**
 * Deterministic Yakushima Island heightfield:
 * Granite Miyanoura-dake peak at y = 30.0m (1,936m), carved spiral cedar trail via Shiratani & Jomon Sugi.
 */
export function yakushimaHeightAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r >= 39.5) return 0.12;

  const normR = r / 39.5;
  // Steep granite island core with subtle ridges
  let baseH = 30.0 * Math.pow(1 - normR, 1.18);
  const angle = Math.atan2(z, x);
  baseH += Math.sin(angle * 6 + r * 0.16) * 0.65 * Math.sin(normR * Math.PI);

  // Carved walkable Shiratani -> Jomon Sugi -> Miyanoura-dake spiral trail (r from 31m down to 2m)
  if (r >= 1.8 && r <= 32.0) {
    const u = (31.0 - r) / (31.0 - 1.8); // 0 at trailhead (0, 30), 1 at peak
    const trailAngle = Math.PI * 0.5 + u * Math.PI * 2.15;
    let dAngle = angle - trailAngle;
    while (dAngle > Math.PI) dAngle -= Math.PI * 2;
    while (dAngle < -Math.PI) dAngle += Math.PI * 2;

    const arcDist = Math.abs(dAngle) * r;
    if (arcDist < 3.4) {
      const blend = 1 - THREE.MathUtils.smoothstep(arcDist, 1.3, 3.4);
      const trailH = 2.6 + u * (30.0 - 2.6);
      baseH = THREE.MathUtils.lerp(baseH, trailH, blend * 0.9);
    }
  }

  return Math.max(0.12, baseH);
}

export function buildYakushimaDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'YakushimaDiorama';

  const basePlate = createCircularBasePlate(materials, 0x15803d);
  group.add(basePlate);

  const obstacles: CylinderObstacle[] = [];

  // 1. Surrounding East China Sea ocean ring
  const seaMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0d4f6b),
      roughness: 0.1,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      ior: 1.33,
    }),
  );
  const seaMesh = new THREE.Mesh(new THREE.CylinderGeometry(49.2, 49.2, 0.25, 64), seaMat);
  seaMesh.position.y = 0.14;
  seaMesh.receiveShadow = true;
  seaMesh.userData.surface = 'stone';
  group.add(seaMesh);

  // 2. Mossy Granite Island Terrain Mesh
  const segs = 104;
  const terrainGeo = new THREE.PlaneGeometry(82, 82, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cSand = new THREE.Color(0x8c826b);
  const cMoss = new THREE.Color(0x2e6b3e);
  const cDeepForest = new THREE.Color(0x1f4f32);
  const cGranite = new THREE.Color(0x7c8288);
  const _tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = yakushimaHeightAt(x, z);
    pos.setY(i, y);

    if (y < 0.7) {
      _tmp.copy(cSand);
    } else if (y < 14) {
      _tmp.copy(cDeepForest).lerp(cMoss, THREE.MathUtils.smoothstep(y, 1, 14));
    } else if (y < 23.5) {
      _tmp.copy(cMoss).lerp(cGranite, THREE.MathUtils.smoothstep(y, 16, 24));
    } else {
      _tmp.copy(cGranite);
    }
    colors[i * 3] = _tmp.r;
    colors[i * 3 + 1] = _tmp.g;
    colors[i * 3 + 2] = _tmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = materials.createMossGraniteMaterial();
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.castShadow = true;
  terrainMesh.receiveShadow = true;
  terrainMesh.userData.surface = 'moss';
  group.add(terrainMesh);

  // 3. Composite Jomon Sugi Millennial Giant Cedar (7-part sacred cedar at [9.5, y, 7.0])
  const barkMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x52392b, roughness: 0.9, metalness: 0.02 }),
  );
  const foliageMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0.0 }),
  );
  const jomonX = 11.2;
  const jomonZ = 6.2;
  const jomonY = yakushimaHeightAt(jomonX, jomonZ);

  const jomonGroup = new THREE.Group();
  jomonGroup.position.set(jomonX, jomonY, jomonZ);

  const rootFlare = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.35, 2.6, 10), barkMat);
  rootFlare.position.y = 1.1;
  rootFlare.castShadow = true;
  const mainTrunk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.55, 6.2, 10), barkMat);
  mainTrunk.position.y = 4.5;
  mainTrunk.castShadow = true;
  const boughA = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 3.8, 8), barkMat);
  boughA.position.set(-1.3, 7.2, 0.4);
  boughA.rotation.z = 0.65;
  const boughB = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.65, 3.5, 8), barkMat);
  boughB.position.set(1.2, 7.5, -0.5);
  boughB.rotation.z = -0.55;

  const cedarCrownMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x1d4d2c, roughness: 0.84 }),
  );
  const crownMain = new THREE.Mesh(new THREE.DodecahedronGeometry(3.4, 1), cedarCrownMat);
  crownMain.scale.set(1.25, 0.75, 1.25);
  crownMain.position.y = 8.9;
  crownMain.castShadow = true;
  const crownSide = new THREE.Mesh(new THREE.DodecahedronGeometry(2.3, 1), cedarCrownMat);
  crownSide.position.set(-2.2, 8.2, 0.6);
  crownSide.castShadow = true;

  jomonGroup.add(rootFlare, mainTrunk, boughA, boughB, crownMain, crownSide);
  group.add(jomonGroup);
  obstacles.push({ x: jomonX, z: jomonZ, minY: jomonY, maxY: jomonY + 9, radius: 1.9 });

  // 4. Elevated Cedar Boardwalk Deck beside Jomon Sugi
  const boardMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.78 }),
  );
  const viewingDeck = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.35, 3.6), boardMat);
  const deckY = yakushimaHeightAt(7.6, 8.8);
  viewingDeck.position.set(7.6, deckY + 0.18, 8.8);
  viewingDeck.rotation.y = -0.45;
  viewingDeck.receiveShadow = true;
  viewingDeck.userData.surface = 'wood';
  group.add(viewingDeck);

  // 5. Senpiro-no-taki Animated Granite Waterfall on Western Ravine
  const waterCurtainMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.15,
      roughness: 0.12,
      transparent: true,
      opacity: 0.72,
    }),
  );
  const waterfall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 14.5, 0.35), waterCurtainMat);
  waterfall.position.set(-16.5, 8.2, 6.0);
  waterfall.rotation.set(0.28, -Math.PI * 0.42, 0);
  group.add(waterfall);

  // 6. Instanced Yakusugi Cedars & Mossy Granite Boulders
  const treeCount = 68;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 3.4, 7);
  trunkGeo.translate(0, 1.7, 0);
  const canopyGeo = new THREE.ConeGeometry(1.65, 3.8, 7);
  canopyGeo.translate(0, 4.4, 0);

  const trunks = new THREE.InstancedMesh(trunkGeo, barkMat, treeCount);
  const canopies = new THREE.InstancedMesh(canopyGeo, foliageMat, treeCount);
  trunks.castShadow = true;
  canopies.castShadow = true;

  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2 + (i % 5) * 0.21;
    const radius = 14 + (i % 6) * 3.8;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const ty = yakushimaHeightAt(tx, tz);
    const s = 0.8 + ((i * 23) % 35) / 100;

    dummy.position.set(tx, ty - 0.15, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.set(s, s * (0.9 + (i % 3) * 0.15), s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    canopies.setMatrixAt(i, dummy.matrix);

    cTint.setHSL(0.37 + ((i % 4) - 1.5) * 0.015, 0.46, 0.22 + (i % 4) * 0.03);
    canopies.setColorAt(i, cTint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  if (canopies.instanceColor) canopies.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // Summit Miyanoura-dake Granite Cairn & 2 Trail Lanterns (2 PointLights matching scene invariant)
  const stoneMat = materials.createCastleStoneMaterial();
  const summitY = yakushimaHeightAt(0, 0);
  const cairn = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 6), stoneMat);
  cairn.position.set(0, summitY + 0.9, -1.6);
  cairn.castShadow = true;
  group.add(cairn);

  const lanternGlowMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffe4a8,
      emissive: new THREE.Color(0xff9f43),
      emissiveIntensity: 0.4,
    }),
  );
  const addLantern = (lx: number, lz: number) => {
    const ly = yakushimaHeightAt(lx, lz);
    const lPost = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 1.3, 6), stoneMat);
    lPost.position.set(lx, ly + 0.65, lz);
    const lHead = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), lanternGlowMat);
    lHead.position.set(lx, ly + 1.45, lz);
    const pLight = new THREE.PointLight(0xffaa4f, 0.3, 18, 1.7);
    pLight.position.set(lx, ly + 1.7, lz);
    group.add(lPost, lHead, pLight);
    return pLight;
  };
  const lightA = addLantern(-8.5, 17.5);
  const lightB = addLantern(8.5, 7.2);

  return {
    id: 'yakushima',
    group,
    physics: {
      walkableMeshes: [terrainMesh, viewingDeck],
      obstacles,
      guardrails: [],
      heightFallback: yakushimaHeightAt,
    },
    update: (elapsedTime, nightFactor) => {
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.85);
      lanternGlowMat.emissiveIntensity = 0.4 + glow * 3.0;
      lightA.intensity = 0.3 + glow * 5.8;
      lightB.intensity = 0.3 + glow * 5.8;
      waterCurtainMat.emissiveIntensity = 0.14 + Math.sin(elapsedTime * 4.5) * 0.06;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
