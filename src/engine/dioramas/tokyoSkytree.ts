import * as THREE from 'three';
import { MaterialFactory } from '../materials';
import { CylinderObstacle, RingGuardrail } from '../physics';
import { SkytreeTheme } from '../../types/explorer';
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

export function buildTokyoSkytreeDiorama(materials: MaterialFactory): DioramaInstance {
  const group = new THREE.Group();
  group.name = 'TokyoSkytreeDiorama';

  const basePlate = createCircularBasePlate(materials, 0x0284c7);
  group.add(basePlate);

  const walkableMeshes: THREE.Object3D[] = [];
  const obstacles: CylinderObstacle[] = [];
  const guardrails: RingGuardrail[] = [];

  // 1. Sumida Urban Base Plaza + Sumida River
  const plazaGeo = new THREE.CylinderGeometry(48.8, 48.8, 0.14, 64);
  const plazaMat = materials.createDioramaBaseMaterial();
  const plaza = new THREE.Mesh(plazaGeo, plazaMat);
  plaza.position.y = 0.07;
  plaza.receiveShadow = true;
  plaza.userData.surface = 'pavement';
  group.add(plaza);
  walkableMeshes.push(plaza);

  // Sumida River waterway along northern/western side of diorama
  const riverMat = materials.track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0x0f3b57),
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      ior: 1.33,
    }),
  );
  const river = new THREE.Mesh(new THREE.BoxGeometry(88, 0.08, 12.5), riverMat);
  river.position.set(0, 0.15, -26);
  river.receiveShadow = true;
  group.add(river);

  // Azumabashi Truss Bridge spanning Sumida River
  const bridgeDeckMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.45, metalness: 0.65 }),
  );
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.4, 15.5), bridgeDeckMat);
  bridge.position.set(-14, 0.45, -26);
  bridge.castShadow = true;
  bridge.userData.surface = 'steel';
  group.add(bridge);
  walkableMeshes.push(bridge);

  // 2. Neo-Futuristic Aijiro White Spire (63.4m model height -> 634m)
  const skytreeMat = materials.createSkytreeStructureMaterial();
  const coreMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x8ea6bd, roughness: 0.35, metalness: 0.55 }),
  );

  // Central shaft core
  const coreShaft = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.4, 49, 18), coreMat);
  coreShaft.position.y = 24.5;
  coreShaft.castShadow = true;
  group.add(coreShaft);
  obstacles.push({ x: 0, z: 0, minY: 0, maxY: 49, radius: 2.4 });

  // Broadcast mast (49m to 63.4m)
  const mastLower = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.35, 9.0, 12), skytreeMat);
  mastLower.position.y = 53.5;
  const mastUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.55, 5.4, 10), skytreeMat);
  mastUpper.position.y = 60.7;
  group.add(mastLower, mastUpper);

  // Instanced Diagrid Steel Framework (morphing from triangular tripod at base to circular at top)
  const beamMatrices: THREE.Matrix4[] = [];
  const dummy = new THREE.Object3D();
  const ringCount = 24;
  const nodesPerRing = 12;

  const getDiagridRadius = (y: number, angle: number): number => {
    const t = THREE.MathUtils.clamp(y / 45.0, 0, 1);
    const baseR = THREE.MathUtils.lerp(9.8, 3.1, Math.pow(t, 0.72));
    // Triangular tripod lobing strongest near base (y=0..18)
    const triFade = 1 - THREE.MathUtils.smoothstep(y, 4, 24);
    const triMod = 1 + 0.24 * triFade * Math.cos(3 * angle);
    return baseR * triMod;
  };

  for (let r = 0; r < ringCount; r++) {
    const y0 = (r / ringCount) * 44.0;
    const y1 = ((r + 1) / ringCount) * 44.0;
    const thick = THREE.MathUtils.lerp(0.32, 0.14, r / ringCount);

    for (let n = 0; n < nodesPerRing; n++) {
      const a0 = (n / nodesPerRing) * Math.PI * 2;
      const a0Next = ((n + 1) / nodesPerRing) * Math.PI * 2;
      const a1 = ((n + 0.5) / nodesPerRing) * Math.PI * 2;
      const a1Prev = ((n - 0.5) / nodesPerRing) * Math.PI * 2;

      const p0 = new THREE.Vector3(Math.cos(a0) * getDiagridRadius(y0, a0), y0, Math.sin(a0) * getDiagridRadius(y0, a0));
      const p0Next = new THREE.Vector3(
        Math.cos(a0Next) * getDiagridRadius(y0, a0Next),
        y0,
        Math.sin(a0Next) * getDiagridRadius(y0, a0Next),
      );
      const p1 = new THREE.Vector3(Math.cos(a1) * getDiagridRadius(y1, a1), y1, Math.sin(a1) * getDiagridRadius(y1, a1));
      const p1Prev = new THREE.Vector3(
        Math.cos(a1Prev) * getDiagridRadius(y1, a1Prev),
        y1,
        Math.sin(a1Prev) * getDiagridRadius(y1, a1Prev),
      );

      orientBeam(dummy, p0, p1, thick);
      beamMatrices.push(dummy.matrix.clone());
      orientBeam(dummy, p0, p1Prev, thick);
      beamMatrices.push(dummy.matrix.clone());

      if (r % 2 === 0) {
        orientBeam(dummy, p0, p0Next, thick * 0.72);
        beamMatrices.push(dummy.matrix.clone());
      }
    }
  }

  const beamGeo = new THREE.BoxGeometry(1, 1, 1);
  const diagridMesh = new THREE.InstancedMesh(beamGeo, skytreeMat, beamMatrices.length);
  diagridMesh.castShadow = true;
  beamMatrices.forEach((m, i) => diagridMesh.setMatrixAt(i, m));
  diagridMesh.instanceMatrix.needsUpdate = true;
  diagridMesh.computeBoundingSphere();
  group.add(diagridMesh);

  // 3. Tembo Deck (y = 35.0m -> 350m)
  const temboDeck = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 4.9, 2.4, 24), skytreeMat);
  temboDeck.position.y = 35.0;
  temboDeck.castShadow = true;
  group.add(temboDeck);

  // 4. Walkable Tembo Galleria Spiraling Glass Skywalk (440m -> 451.2m Sorakara Point!)
  const glassMat = materials.createSkywalkGlassMaterial();
  const galleriaDeckMat = materials.track(
    new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.38, metalness: 0.5, side: THREE.DoubleSide }),
  );

  // Entry shuttle landing platform at y = 44.0m (440m)
  const entryDeckGeo = new THREE.RingGeometry(2.3, 5.4, 28);
  entryDeckGeo.rotateX(-Math.PI / 2);
  const entryDeck = new THREE.Mesh(entryDeckGeo, galleriaDeckMat);
  entryDeck.position.y = 44.0;
  entryDeck.receiveShadow = true;
  entryDeck.userData.surface = 'glass';
  group.add(entryDeck);
  walkableMeshes.push(entryDeck);

  // Spiraling Tembo Galleria Ramp from y = 44.0m (angle = PI/2) up to Sorakara Point y = 45.12m (451.2m)
  const rampVerts: number[] = [];
  const rampIndices: number[] = [];
  const rampSegments = 48;
  const rInner = 3.0;
  const rOuter = 5.35;

  for (let i = 0; i <= rampSegments; i++) {
    const t = i / rampSegments;
    const y = THREE.MathUtils.lerp(44.02, 45.12, t);
    const theta = Math.PI * 0.5 + t * Math.PI * 1.75;
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);

    rampVerts.push(cos * rInner, y, sin * rInner);
    rampVerts.push(cos * rOuter, y, sin * rOuter);

    if (i < rampSegments) {
      const b = i * 2;
      rampIndices.push(b, b + 1, b + 2);
      rampIndices.push(b + 1, b + 3, b + 2);
    }
  }

  const galleriaGeo = new THREE.BufferGeometry();
  galleriaGeo.setAttribute('position', new THREE.Float32BufferAttribute(rampVerts, 3));
  galleriaGeo.setIndex(rampIndices);
  galleriaGeo.computeVertexNormals();

  const galleriaFloor = new THREE.Mesh(galleriaGeo, galleriaDeckMat);
  galleriaFloor.receiveShadow = true;
  galleriaFloor.userData.surface = 'glass';
  group.add(galleriaFloor);
  walkableMeshes.push(galleriaFloor);

  // Transparent Glass Outer Enclosure around Tembo Galleria
  const galleriaGlassShell = new THREE.Mesh(
    new THREE.CylinderGeometry(5.45, 5.45, 3.1, 28, 1, true),
    glassMat,
  );
  galleriaGlassShell.position.y = 45.2;
  galleriaGlassShell.renderOrder = 3;
  group.add(galleriaGlassShell);

  const galleriaRoof = new THREE.Mesh(new THREE.CylinderGeometry(4.9, 5.5, 0.8, 28), skytreeMat);
  galleriaRoof.position.y = 47.0;
  group.add(galleriaRoof);

  guardrails.push({
    centerX: 0,
    centerZ: 0,
    minY: 43.5,
    maxY: 46.8,
    innerRadius: 2.5,
    outerRadius: 5.25,
  });

  // 5. Tembo Shuttle Pad at Ground Plaza (y = 0.16) + Upper Pad (y = 44.05)
  const shuttleGlowMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 1.4,
      roughness: 0.25,
    }),
  );
  const lowerPad = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 2.0, 0.12, 24), shuttleGlowMat);
  lowerPad.position.set(0, 0.18, 11.5);
  const upperPad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.1, 20), shuttleGlowMat);
  upperPad.position.set(0, 44.05, 4.1);
  group.add(lowerPad, upperPad);

  // 6. Procedural Sumida Cityscape (`InstancedMesh`)
  const cityCount = 135;
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  bldgGeo.translate(0, 0.5, 0);
  const cityMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.25,
    }),
  );
  const cityMesh = new THREE.InstancedMesh(bldgGeo, cityMat, cityCount);
  cityMesh.castShadow = true;
  cityMesh.receiveShadow = true;
  const bldgColor = new THREE.Color();

  for (let i = 0; i < cityCount; i++) {
    const angle = (i / cityCount) * Math.PI * 2 + (i % 7) * 0.11;
    const radius = 18 + (i % 6) * 4.8;
    const bx = Math.cos(angle) * radius;
    const bz = Math.sin(angle) * radius;
    // Keep clear of Sumida river & approach plaza
    const inRiver = bz < -18.5 && bz > -33.5;
    const inFront = Math.abs(bx) < 6 && bz > 6 && bz < 26;
    const finalZ = inRiver ? bz + 16 : inFront ? bz + 12 : bz;

    const w = 1.8 + (i % 4) * 0.7;
    const d = 1.8 + ((i + 2) % 4) * 0.7;
    const h = 2.0 + ((i * 19) % 10) * 0.85;
    dummy.position.set(bx, 0.14, finalZ);
    dummy.rotation.set(0, (i % 4) * 0.15, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    cityMesh.setMatrixAt(i, dummy.matrix);

    bldgColor.setHSL(0.6, 0.16, 0.22 + (i % 5) * 0.04);
    cityMesh.setColorAt(i, bldgColor);
  }
  cityMesh.instanceMatrix.needsUpdate = true;
  if (cityMesh.instanceColor) cityMesh.instanceColor.needsUpdate = true;
  cityMesh.computeBoundingSphere();
  group.add(cityMesh);

  // 7. Distant Mount Fuji Silhouette on the Western Horizon
  const fujiHorizonGeo = new THREE.ConeGeometry(46, 26, 24);
  const fujiHorizonMat = materials.track(
    new THREE.MeshBasicMaterial({ color: 0x3b4863, transparent: true, opacity: 0.55 }),
  );
  const fujiHorizon = new THREE.Mesh(fujiHorizonGeo, fujiHorizonMat);
  fujiHorizon.position.set(-155, -2, -95);
  group.add(fujiHorizon);

  // 8. Iki (Pale Cyan) & Miyabi (Elegant Purple) Illumination Strips
  const ledStripMat = materials.track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: new THREE.Color(0x38bdf8),
      emissiveIntensity: 0.3,
      roughness: 0.2,
    }),
  );
  const stripRing = new THREE.Mesh(new THREE.TorusGeometry(5.62, 0.14, 8, 32), ledStripMat);
  stripRing.rotation.x = Math.PI / 2;
  stripRing.position.y = 35.0;
  const galleriaRing = new THREE.Mesh(new THREE.TorusGeometry(5.48, 0.12, 8, 32), ledStripMat);
  galleriaRing.rotation.x = Math.PI / 2;
  galleriaRing.position.y = 44.0;
  const spireRing = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 46, 10), ledStripMat);
  spireRing.position.y = 24;
  group.add(stripRing, galleriaRing, spireRing);

  const themeLight = new THREE.PointLight(0x38bdf8, 0, 42, 1.4);
  themeLight.position.set(0, 38, 0);
  const themeLightBase = new THREE.PointLight(0x38bdf8, 0, 34, 1.5);
  themeLightBase.position.set(0, 10, 0);
  group.add(themeLight, themeLightBase);

  const ikiColor = new THREE.Color(0x38bdf8);
  const miyabiColor = new THREE.Color(0xa855f7);

  return {
    id: 'skytree',
    group,
    physics: {
      walkableMeshes,
      obstacles,
      guardrails,
      heightFallback: () => 0.14,
      shuttlePad: {
        lowerPos: new THREE.Vector3(0, 0.2, 11.5),
        upperPos: new THREE.Vector3(0, 44.05, 4.1),
        triggerRadius: 2.1,
      },
    },
    update: (elapsedTime, nightFactor, skytreeTheme: SkytreeTheme) => {
      const targetColor = skytreeTheme === 'iki' ? ikiColor : miyabiColor;
      const glow = THREE.MathUtils.smoothstep(nightFactor, 0.15, 0.85);
      const pulse = 0.92 + 0.08 * Math.sin(elapsedTime * 2.2);

      ledStripMat.emissive.copy(targetColor);
      ledStripMat.emissiveIntensity = (0.3 + glow * 4.5) * pulse;
      shuttleGlowMat.emissive.copy(targetColor);
      themeLight.color.copy(targetColor);
      themeLight.intensity = glow * 11.0;
      themeLightBase.color.copy(targetColor);
      themeLightBase.intensity = glow * 6.5;

      // Subtle horizon silhouette fading at deep night
      fujiHorizonMat.opacity = THREE.MathUtils.lerp(0.55, 0.25, nightFactor);
    },
    dispose: () => {
      disposeGroupResources(group);
    },
  };
}
