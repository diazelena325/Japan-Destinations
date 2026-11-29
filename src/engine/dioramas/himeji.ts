import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle } from '../physics';
import { createCircularBasePlate, DioramaInstance, disposeGroupResources } from './dioramaBase';

export function buildHimejiDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'HimejiDiorama';

  const basePlate = createCircularBasePlate(materials, 0xf59e0b);
  group.add(basePlate);

  const walkableMeshes: THREE.Object3D[] = [];
  const obstacles: CylinderObstacle[] = [];

  // 1. Outer San-no-maru Lawn & Water Moat
  const lawnMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x3f6236, roughness: 0.88, metalness: 0.0 }),
  );
  const lawn = new THREE.Mesh(new THREE.CylinderGeometry(48.8, 48.8, 0.14, 64), lawnMat);
  lawn.position.y = 0.07;
  lawn.receiveShadow = true;
  lawn.userData.surface = 'moss';
  group.add(lawn);
  walkableMeshes.push(lawn);

  const moatMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x164e63),
      roughness: 0.1,
      metalness: 0.14,
      clearcoat: 1.0,
      ior: 1.33,
    }),
  );
  const moat = new THREE.Mesh(new THREE.RingGeometry(21.5, 29.0, 56), moatMat);
  moat.rotation.x = -Math.PI / 2;
  moat.position.y = 0.17;
  group.add(moat);

  // Sakuramon Wooden Moat Bridge ([0, 0.35, 25.5])
  const woodMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x6b442a, roughness: 0.78 }),
  );
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.38, 10.5), woodMat);
  bridge.position.set(0, 0.32, 25.5);
  bridge.castShadow = true;
  bridge.receiveShadow = true;
  bridge.userData.surface = 'wood';
  group.add(bridge);
  walkableMeshes.push(bridge);

  // 2. Battered Stone Ishigaki Citadel Foundations
  const stoneMat = materials.createCastleStoneMaterial();
  const lowerIshigaki = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 21.8, 6.5, 8), stoneMat);
  lowerIshigaki.rotation.y = Math.PI / 8;
  lowerIshigaki.position.y = 3.25;
  lowerIshigaki.castShadow = true;
  lowerIshigaki.receiveShadow = true;

  const upperIshigaki = new THREE.Mesh(new THREE.CylinderGeometry(10.5, 13.4, 8.2, 4), stoneMat);
  upperIshigaki.rotation.y = Math.PI / 4;
  upperIshigaki.position.set(0, 10.4, -2.5);
  upperIshigaki.castShadow = true;
  upperIshigaki.receiveShadow = true;

  // Inner Citadel Terrace (Ninomaru / Honmaru bailey at y = 14.5m -> walkable around keep)
  const citadelTerrace = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.4, 15.2), stoneMat);
  citadelTerrace.position.set(0, 14.5, -2.5);
  citadelTerrace.receiveShadow = true;
  citadelTerrace.userData.surface = 'stone';
  group.add(lowerIshigaki, upperIshigaki, citadelTerrace);
  walkableMeshes.push(citadelTerrace);

  // 3. Walkable Spiral Stone Rampart Path from Sakuramon Bridge (y = 0.4m) up to Citadel Terrace (y = 14.5m) & Keep Lookouts (y = 22.0m)
  const spiralSteps = 96;
  const verts: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= spiralSteps; i++) {
    const t = i / spiralSteps;
    const y = THREE.MathUtils.lerp(0.35, 14.65, t);
    const theta = Math.PI * 0.5 - t * Math.PI * 1.45;
    const rCenter = THREE.MathUtils.lerp(20.6, 12.2, t);
    const rIn = rCenter - 1.65;
    const rOut = rCenter + 1.65;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    verts.push(cos * rIn, y, sin * rIn - 1.0);
    verts.push(cos * rOut, y, sin * rOut - 1.0);
    if (i < spiralSteps) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const rampGeo = new THREE.BufferGeometry();
  rampGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  rampGeo.setIndex(indices);
  rampGeo.computeVertexNormals();
  const rampMesh = new THREE.Mesh(rampGeo, stoneMat);
  rampMesh.castShadow = true;
  rampMesh.receiveShadow = true;
  rampMesh.userData.surface = 'stone';
  group.add(rampMesh);
  walkableMeshes.push(rampMesh);

  // Keep Observation Balcony Staircase from y = 14.65m up to y = 22.0m
  const keepRamp = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 11.5), woodMat);
  keepRamp.position.set(5.4, 18.2, -2.5);
  keepRamp.rotation.x = -0.68;
  keepRamp.userData.surface = 'wood';
  const keepTerrace = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.4, 11.4), woodMat);
  keepTerrace.position.set(0, 22.0, -2.5);
  keepTerrace.userData.surface = 'wood';
  group.add(keepRamp, keepTerrace);
  walkableMeshes.push(keepRamp, keepTerrace);

  // 4. Composite White Heron Tenshukaku Main Keep (10-part multi-tier Japanese castle)
  const plasterMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf4f5f7,
      roughness: 0.48,
      metalness: 0.02,
      clearcoat: 0.25,
    }),
  );
  const roofSlateMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x262d38, roughness: 0.56, metalness: 0.16 }),
  );
  const goldMat = materials.createGoldLeafMaterial();

  const keepGroup = new THREE.Group();
  keepGroup.position.set(0, 14.5, -2.5);

  const tierSpecs = [
    { w: 9.2, h: 2.8, y: 1.4, roofW: 11.2 },
    { w: 7.8, h: 2.5, y: 4.1, roofW: 9.8 },
    { w: 6.4, h: 2.3, y: 6.5, roofW: 8.4 },
    { w: 5.0, h: 2.1, y: 8.7, roofW: 6.8 },
    { w: 3.6, h: 2.0, y: 10.8, roofW: 5.6 },
  ];

  for (const t of tierSpecs) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(t.w, t.h, t.w * 0.86), plasterMat);
    wall.position.y = t.y;
    wall.castShadow = true;
    wall.receiveShadow = true;

    const eave = new THREE.Mesh(new THREE.ConeGeometry(t.roofW * 0.72, 1.35, 4), roofSlateMat);
    eave.rotation.y = Math.PI / 4;
    eave.scale.set(1.08, 1, 0.92);
    eave.position.y = t.y + t.h * 0.5 + 0.42;
    eave.castShadow = true;

    keepGroup.add(wall, eave);
  }

  // Golden Shachihoko Roof Finials
  const shachiL = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.95, 6), goldMat);
  shachiL.position.set(-1.3, 13.4, 0);
  const shachiR = shachiL.clone();
  shachiR.position.x = 1.3;
  keepGroup.add(shachiL, shachiR);
  group.add(keepGroup);

  obstacles.push({ x: 0, z: -2.5, minY: 14.5, maxY: 28, radius: 3.5 });

  // 5. Instanced Sakura Cherry Blossom Groves around San-no-maru Lawn
  const treeCount = 48;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const trunkMat = materials.track(new THREE.MeshStandardMaterial({ color: 0x3b2a22, roughness: 0.88 }));
  const crownGeo = new THREE.IcosahedronGeometry(1.65, 1);
  crownGeo.translate(0, 3.0, 0);
  const crownMat = materials.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  const sTint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = (i / treeCount) * Math.PI * 2;
    const radius = 32.5 + (i % 4) * 3.4;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius;
    const safeX = Math.abs(tx) < 4.5 && tz > 15 ? tx + (tx >= 0 ? 6 : -6) : tx;
    const s = 0.85 + (i % 4) * 0.12;
    dummy.position.set(safeX, 0.14, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);
    sTint.setHSL(0.94 + (i % 3) * 0.012, 0.62, 0.78 + (i % 4) * 0.03);
    crowns.setColorAt(i, sTint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // 2 Architectural Night Floodlights (PointLight x 2)
  const floodA = new THREE.PointLight(0xffdfb4, 0.25, 36, 1.4);
  floodA.position.set(-9, 17, 7);
  const floodB = new THREE.PointLight(0xffdfb4, 0.25, 36, 1.4);
  floodB.position.set(9, 17, -11);
  group.add(floodA, floodB);

  return {
    id: 'himeji',
    group,
    physics: {
      walkableMeshes,
      obstacles,
      guardrails: [],
      heightFallback: () => 0.14,
    },
    update: (_elapsedTime, nightFactor) => {
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.85);
      floodA.intensity = 0.2 + glow * 9.5;
      floodB.intensity = 0.2 + glow * 9.5;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
