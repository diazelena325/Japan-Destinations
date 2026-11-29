import * as THREE from 'three';
import { createNanoBananaTextureSet, NanoBananaTextureId, NanoBananaTextureSet } from './textures';

export interface OpenPBRMaterialLibrary {
  textureSets: NanoBananaTextureSet[];
  dispose: () => void;
}

export class MaterialFactory {
  private readonly maxAnisotropy: number;
  private readonly isSoftwareGl: boolean;
  private readonly sets = new Map<NanoBananaTextureId, NanoBananaTextureSet>();
  private readonly materials: THREE.Material[] = [];

  constructor(maxAnisotropy: number, isSoftwareGl: boolean) {
    this.maxAnisotropy = maxAnisotropy;
    this.isSoftwareGl = isSoftwareGl;
  }

  getTextureSet(id: NanoBananaTextureId, repeat = 4): NanoBananaTextureSet {
    const key = id;
    let existing = this.sets.get(key);
    if (!existing) {
      existing = createNanoBananaTextureSet(id, this.maxAnisotropy, repeat);
      this.sets.set(key, existing);
    }
    return existing;
  }

  preloadAll(): void {
    const specs: [NanoBananaTextureId, number][] = [
      ['nb_urban_ground', 8],
      ['nb_fuji_basalt', 12],
      ['nb_fuji_snow', 8],
      ['nb_torii_lacquer', 2],
      ['nb_tower_steel', 3],
      ['nb_skytree_panel', 4],
      ['nb_unkai_cloud', 3],
      ['nb_moss_granite', 10],
      ['nb_castle_stone', 6],
    ];
    for (const [id, repeat] of specs) {
      this.getTextureSet(id, repeat);
    }
  }

  track<T extends THREE.Material>(mat: T): T {
    this.materials.push(mat);
    return mat;
  }

  createDioramaBaseMaterial(): THREE.MeshPhysicalMaterial {
    const tex = this.getTextureSet('nb_urban_ground', 8);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x28313f),
        map: tex.map,
        normalMap: tex.normalMap,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: tex.roughnessMap,
        roughness: 0.78,
        metalness: 0.08,
        clearcoat: 0.12,
        clearcoatRoughness: 0.65,
      }),
    );
  }

  createFujiTerrainMaterial(): THREE.MeshPhysicalMaterial {
    const basalt = this.getTextureSet('nb_fuji_basalt', 12);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        map: basalt.map,
        normalMap: basalt.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: basalt.roughnessMap,
        roughness: 0.82,
        metalness: 0.0,
        ior: 1.45,
        sheen: 0.25,
        sheenColor: new THREE.Color(0xdbeafe),
        sheenRoughness: 0.7,
      }),
    );
  }

  createSnowMaterial(): THREE.MeshPhysicalMaterial {
    const snow = this.getTextureSet('nb_fuji_snow', 8);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xf2f6fb),
        map: snow.map,
        normalMap: snow.normalMap,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughnessMap: snow.roughnessMap,
        roughness: 0.65,
        metalness: 0.0,
        ior: 1.31,
        sheen: 0.45,
        sheenColor: new THREE.Color(0xfff1e6),
        sheenRoughness: 0.55,
      }),
    );
  }

  createToriiLacquerMaterial(): THREE.MeshPhysicalMaterial {
    const lacquer = this.getTextureSet('nb_torii_lacquer', 2);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xd11f14),
        map: lacquer.map,
        normalMap: lacquer.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: lacquer.roughnessMap,
        roughness: 0.25,
        metalness: 0.0,
        ior: 1.52,
        clearcoat: 0.85,
        clearcoatRoughness: 0.1,
      }),
    );
  }

  createTowerSteelMaterial(tintHex: number): THREE.MeshPhysicalMaterial {
    const steel = this.getTextureSet('nb_tower_steel', 3);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(tintHex),
        map: steel.map,
        normalMap: steel.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: steel.roughnessMap,
        roughness: 0.35,
        metalness: 0.85,
        ior: 1.5,
        specularColor: new THREE.Color(0xffd8cc),
      }),
    );
  }

  createSkytreeStructureMaterial(): THREE.MeshPhysicalMaterial {
    const panel = this.getTextureSet('nb_skytree_panel', 4);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xdbe7f2),
        map: panel.map,
        normalMap: panel.normalMap,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughnessMap: panel.roughnessMap,
        roughness: 0.2,
        metalness: 0.3,
        ior: 1.5,
        clearcoat: 0.4,
        clearcoatRoughness: 0.25,
      }),
    );
  }

  createMossGraniteMaterial(): THREE.MeshPhysicalMaterial {
    const moss = this.getTextureSet('nb_moss_granite', 10);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        map: moss.map,
        normalMap: moss.normalMap,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughnessMap: moss.roughnessMap,
        roughness: 0.82,
        metalness: 0.0,
        sheen: 0.3,
        sheenColor: new THREE.Color(0x86efac),
        sheenRoughness: 0.75,
      }),
    );
  }

  createCastleStoneMaterial(): THREE.MeshPhysicalMaterial {
    const stone = this.getTextureSet('nb_castle_stone', 6);
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xb8b5ad),
        map: stone.map,
        normalMap: stone.normalMap,
        normalScale: new THREE.Vector2(0.95, 0.95),
        roughnessMap: stone.roughnessMap,
        roughness: 0.78,
        metalness: 0.04,
      }),
    );
  }

  createGoldLeafMaterial(): THREE.MeshPhysicalMaterial {
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xf6c445),
        metalness: 0.94,
        roughness: 0.18,
        anisotropy: 0.65,
        clearcoat: 0.55,
        clearcoatRoughness: 0.12,
        ior: 1.5,
      }),
    );
  }

  createSkywalkGlassMaterial(): THREE.MeshPhysicalMaterial {
    return this.track(
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xdff4ff),
        metalness: 0.0,
        roughness: 0.05,
        ior: 1.52,
        transmission: this.isSoftwareGl ? 0 : 0.92,
        transparent: true,
        opacity: this.isSoftwareGl ? 0.44 : 1.0,
        thickness: 0.5,
        attenuationDistance: 2.0,
        attenuationColor: new THREE.Color(0xbbe6ff),
        clearcoat: 1.0,
        clearcoatRoughness: 0.04,
        depthWrite: false,
      }),
    );
  }

  createUnkaiCloudMaterial(timeUniform: { value: number }): THREE.MeshPhysicalMaterial {
    const cloud = this.getTextureSet('nb_unkai_cloud', 3);
    const mat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xeef3fa),
      map: cloud.map,
      roughness: 0.9,
      metalness: 0.0,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
      side: THREE.DoubleSide,
      sheen: 0.35,
      sheenColor: new THREE.Color(0xffcfa8),
    });

    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = timeUniform;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
           float wave1 = sin(position.x * 0.14 + uTime * 0.35) * cos(position.z * 0.12 - uTime * 0.28);
           float wave2 = sin((position.x + position.z) * 0.08 + uTime * 0.22);
           transformed.y += wave1 * 0.7 + wave2 * 0.45;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
           uniform float uTime;`,
        )
        .replace(
          '#include <map_fragment>',
          `#ifdef USE_MAP
             vec2 driftUv = vMapUv + vec2(uTime * 0.012, -uTime * 0.007);
             vec4 sampledDiffuseColor = texture2D( map, driftUv );
             diffuseColor *= sampledDiffuseColor;
           #endif`,
        );
    };

    return this.track(mat);
  }

  dispose(): void {
    this.materials.forEach((m) => m.dispose());
    this.materials.length = 0;
    this.sets.forEach((set) => {
      set.map.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
    });
    this.sets.clear();
  }
}
