import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle } from '../physics';
import { createCircularBasePlate, createToriiGate, DioramaInstance, disposeGroupResources } from './dioramaBase';

/**
 * Deterministic Mount Misen slope behind Itsukushima Shrine (z <= -1m rising to y = 28.0m at [0, 28, -21]).
 */
export function itsukushimaHeightAt(x: number, z: number): number {
  if (z > 0) return 0.18;
  const distToPeak = Math.hypot(x, z + 21.0);
  if (distToPeak > 29.0) return 0.25;
  const norm = distToPeak / 29.0;
  let h = 28.0 * Math.pow(1 - norm, 1.25);

  // Carved straight-ish pilgrimage stairway corridor from shrine back (0, -2) up to Mount Misen (0, -21)
  if (Math.abs(x) < 2.6 && z <= -1 && z >= -22) {
    const u = (-1 - z) / 20.0;
    const stairH = 1.75 + u * (28.0 - 1.75);
    const blend = 1 - THREE.MathUtils.smoothstep(Math.abs(x), 1.4, 2.6);
    h = THREE.MathUtils.lerp(h, stairH, blend * 0.92);
  }
  return Math.max(0.22, h);
}

export function buildItsukushimaDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'ItsukushimaDiorama';

  const basePlate = createCircularBasePlate(materials, 0xdc2626);
  group.add(basePlate);

  const walkableMeshes: THREE.Object3D[] = [];
  const obstacles: CylinderObstacle[] = [];

  // 1. Seto Inland Sea Tidal Bay Water
  const bayMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0f4c6e),
      roughness: 0.08,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      ior: 1.33,
    }),
  );
  const bayMesh = new THREE.Mesh(new THREE.CylinderGeometry(48.8, 48.8, 0.22, 64), bayMat);
  bayMesh.position.y = 0.14;
  bayMesh.receiveShadow = true;
  bayMesh.userData.surface = 'stone';
  group.add(bayMesh);
  walkableMeshes.push(bayMesh);

  // 2. Mount Misen Forested Backdrop Terrain (northern half z < 2)
  const segs = 80;
  const hillGeo = new THREE.PlaneGeometry(82, 52, segs, 52);
  hillGeo.rotateX(-Math.PI / 2);
  hillGeo.translate(0, 0, -22);

  const pos = hillGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color(0x2d5a36);
  const cMaple = new THREE.Color(0x6e3b2d);
  const cGranite = new THREE.Color(0x7c828b);
  const _tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const y = r > 45 ? 0.1 : itsukushimaHeightAt(x, z);
    pos.setY(i, y);

    if (y > 20) {
      _tmp.copy(cMoss).lerp(cGranite, THREE.MathUtils.smoothstep(y, 19, 27));
    } else {
      _tmp.copy(cMoss).lerp(cMaple, (Math.sin(x * 0.35) * 0.5 + 0.5) * 0.38);
    }
    colors[i * 3] = _tmp.r;
    colors[i * 3 + 1] = _tmp.g;
    colors[i * 3 + 2] = _tmp.b;
  }

  hillGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  hillGeo.computeVertexNormals();

  const hillMat = materials.createMossGraniteMaterial();
  const hillMesh = new THREE.Mesh(hillGeo, hillMat);
  hillMesh.castShadow = true;
  hillMesh.receiveShadow = true;
  hillMesh.userData.surface = 'moss';
  group.add(hillMesh);
  walkableMeshes.push(hillMesh);

  // 3. Iconic "Floating" O-Torii Gate in the Tidal Bay ([0, 0.25, 25.5])
  const lacquerMat = materials.createToriiLacquerMaterial();
  const darkWoodMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x241916, roughness: 0.72, metalness: 0.05 }),
  );
  const stoneMat = materials.createCastleStoneMaterial();

  const oTorii = createToriiGate(lacquerMat, darkWoodMat, stoneMat, 2.25);
  oTorii.position.set(0, 0.22, 25.5);

  // Add Ryobu-torii 4 signature flanking support legs (Chigo-bashira)
  const legGeo = new THREE.CylinderGeometry(0.32, 0.38, 6.4, 8);
  const offsets: [number, number][] = [
    [-3.38, 1.85],
    [-3.38, -1.85],
    [3.38, 1.85],
    [3.38, -1.85],
  ];
  for (const [ox, oz] of offsets) {
    const leg = new THREE.Mesh(legGeo, lacquerMat);
    leg.position.set(ox, 3.2, 25.5 + oz);
    leg.castShadow = true;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 3.9), lacquerMat);
    cross.position.set(ox, 5.1, 25.5);
    group.add(leg, cross);
  }
  group.add(oTorii);
  obstacles.push(
    { x: -3.38, z: 25.5, minY: 0, maxY: 10, radius: 0.9 },
    { x: 3.38, z: 25.5, minY: 0, maxY: 10, radius: 0.9 },
  );

  // 4. Walkable Vermilion Shinden-zukuri Kairo Pier Corridors & Hirabutai Stage (y = 1.75m)
  const pierDeckMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x8b4a2b, roughness: 0.72, metalness: 0.04 }),
  );
  const roofTileMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6, metalness: 0.14 }),
  );

  // Hirabutai front ceremonial stage overlooking O-Torii
  const hirabutai = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 11.0), pierDeckMat);
  hirabutai.position.set(0, 1.68, 10.5);
  hirabutai.castShadow = true;
  hirabutai.receiveShadow = true;
  hirabutai.userData.surface = 'wood';

  // East & West Kairo covered pier wings
  const kairoMain = new THREE.Mesh(new THREE.BoxGeometry(24.0, 0.35, 4.4), pierDeckMat);
  kairoMain.position.set(0, 1.68, 3.2);
  kairoMain.castShadow = true;
  kairoMain.receiveShadow = true;
  kairoMain.userData.surface = 'wood';

  // Connecting timber deck to Mount Misen trailhead
  const shrineBridge = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 6.0), pierDeckMat);
  shrineBridge.position.set(0, 1.68, -1.6);
  shrineBridge.receiveShadow = true;
  shrineBridge.userData.surface = 'wood';

  group.add(hirabutai, kairoMain, shrineBridge);
  walkableMeshes.push(hirabutai, kairoMain, shrineBridge);

  // Honden Main Sanctuary Roof + Vermilion Columns
  const hondenRoof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 2.8, 4), roofTileMat);
  hondenRoof.rotation.y = Math.PI / 4;
  hondenRoof.scale.set(1.5, 1, 0.7);
  hondenRoof.position.set(0, 5.9, 3.2);
  hondenRoof.castShadow = true;
  group.add(hondenRoof);

  for (let kx = -10; kx <= 10; kx += 4) {
    if (Math.abs(kx) < 2) continue;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.2, 8), lacquerMat);
    post.position.set(kx, 3.3, 1.2);
    post.castShadow = true;
    group.add(post);
  }

  // Mount Misen Summit Observatory Pavilion ([0, 28, -21])
  const misenY = itsukushimaHeightAt(0, -21);
  const obsDeck = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.6, 0.4, 12), pierDeckMat);
  obsDeck.position.set(0, misenY + 0.1, -21);
  obsDeck.receiveShadow = true;
  obsDeck.userData.surface = 'wood';
  const obsRoof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.5, 8), roofTileMat);
  obsRoof.position.set(0, misenY + 3.4, -21);
  group.add(obsDeck, obsRoof);
  walkableMeshes.push(obsDeck);

  // 5. Instanced Momiji Crimson Maples & Coastal Pines
  const treeCount = 46;
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 2.2, 6);
  trunkGeo.translate(0, 1.1, 0);
  const crownGeo = new THREE.IcosahedronGeometry(1.55, 1);
  crownGeo.translate(0, 2.9, 0);
  const crownMat = materials.track(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));

  const trunks = new THREE.InstancedMesh(trunkGeo, darkWoodMat, treeCount);
  const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
  trunks.castShadow = true;
  crowns.castShadow = true;
  const dummy = new THREE.Object3D();
  const cTint = new THREE.Color();

  for (let i = 0; i < treeCount; i++) {
    const angle = Math.PI + (i / treeCount) * Math.PI;
    const radius = 12 + (i % 6) * 4.8;
    const tx = Math.cos(angle) * radius;
    const tz = Math.sin(angle) * radius - 3;
    const safeX = Math.abs(tx) < 3.6 ? tx + (tx >= 0 ? 4.5 : -4.5) : tx;
    const ty = itsukushimaHeightAt(safeX, tz);
    const s = 0.82 + (i % 4) * 0.12;

    dummy.position.set(safeX, ty - 0.1, tz);
    dummy.rotation.set(0, angle, 0);
    dummy.scale.setScalar(s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns.setMatrixAt(i, dummy.matrix);

    // Alternate crimson autumn Momiji and deep pine green
    if (i % 3 === 0) {
      cTint.setHSL(0.02 + (i % 3) * 0.02, 0.75, 0.42);
    } else {
      cTint.setHSL(0.35, 0.45, 0.24 + (i % 3) * 0.04);
    }
    crowns.setColorAt(i, cTint);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // 6. Warm Coastal Toro Lanterns + 2 PointLights
  const lanternGlowMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffdf9e,
      emissive: new THREE.Color(0xff8c2b),
      emissiveIntensity: 0.4,
    }),
  );
  const toroPositions: [number, number, number][] = [
    [-4.2, 1.85, 14.5],
    [4.2, 1.85, 14.5],
    [-4.2, 1.85, 7.0],
    [4.2, 1.85, 7.0],
  ];
  for (const [lx, ly, lz] of toroPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 1.2, 6), stoneMat);
    post.position.set(lx, ly + 0.6, lz);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), lanternGlowMat);
    box.position.set(lx, ly + 1.35, lz);
    group.add(post, box);
  }

  const lightShrine = new THREE.PointLight(0xff9f45, 0.3, 28, 1.6);
  lightShrine.position.set(0, 4.5, 10);
  const lightTorii = new THREE.PointLight(0xff8c38, 0.3, 30, 1.5);
  lightTorii.position.set(0, 5.5, 23);
  group.add(lightShrine, lightTorii);

  return {
    id: 'itsukushima',
    group,
    physics: {
      walkableMeshes,
      obstacles,
      guardrails: [],
      heightFallback: itsukushimaHeightAt,
    },
    update: (_elapsedTime, nightFactor) => {
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.2, 0.85);
      lanternGlowMat.emissiveIntensity = 0.4 + glow * 3.4;
      lightShrine.intensity = 0.3 + glow * 7.5;
      lightTorii.intensity = 0.3 + glow * 8.5;
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
