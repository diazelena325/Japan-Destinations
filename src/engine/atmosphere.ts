import * as THREE from 'three';

const SKY_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const SKY_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vWorldDir;
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunDir;
  uniform vec3 uSunColor;
  uniform float uSunIntensity;
  uniform float uStarIntensity;
  uniform float uTime;

  float hash31(vec3 p) {
    p = fract(p * vec3(443.897, 441.423, 437.195));
    p += dot(p, p.yzx + 19.19);
    return fract((p.x + p.y) * p.z);
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    vec3 skyCol = mix(uHorizonColor, uZenithColor, pow(max(h, 0.0), 0.55));
    if (h < 0.0) {
      skyCol = mix(uHorizonColor, uGroundColor, clamp(-h * 3.0, 0.0, 1.0));
    }

    // Atmospheric sun scatter & disc
    float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
    float sunHalo = pow(sunDot, 12.0) * 0.42 * uSunIntensity;
    float sunDisc = smoothstep(0.9985, 0.9996, sunDot) * 1.6 * uSunIntensity;
    skyCol += uSunColor * (sunHalo + sunDisc);

    // Procedural starry night & Milky Way band
    if (uStarIntensity > 0.01 && h > -0.05) {
      vec3 starGrid = floor(dir * 210.0);
      float starRand = hash31(starGrid);
      float twinkle = 0.78 + 0.22 * sin(uTime * 2.4 + starRand * 40.0);
      float star = smoothstep(0.992, 0.999, starRand) * twinkle;

      // Subtle diagonal Milky Way glow
      float band = exp(-pow((dir.y * 0.65 - dir.x * 0.55 + 0.12) * 3.4, 2.0));
      vec3 milkyColor = vec3(0.16, 0.22, 0.38) * band * 0.55;
      float horizonFade = smoothstep(-0.02, 0.22, h);
      skyCol += (vec3(0.88, 0.93, 1.0) * star * 1.35 + milkyColor) * uStarIntensity * horizonFade;
    }

    gl_FragColor = vec4(skyCol, 1.0);
  }
`;

export class EnvironmentRig {
  readonly group = new THREE.Group();
  readonly keyLight: THREE.DirectionalLight;
  readonly moonLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly fog: THREE.FogExp2;
  private readonly skyMesh: THREE.Mesh;
  private readonly skyMat: THREE.ShaderMaterial;

  private nightFactor = 0;

  // Pre-allocated scratch colors
  private readonly _cZenith = new THREE.Color();
  private readonly _cHorizon = new THREE.Color();
  private readonly _cGround = new THREE.Color();
  private readonly _cSun = new THREE.Color();
  private readonly _cFog = new THREE.Color();
  private readonly _cHemiSky = new THREE.Color();
  private readonly _cHemiGround = new THREE.Color();

  constructor(scene: THREE.Scene, isSoftwareGl: boolean) {
    this.group.name = 'EnvironmentRig';

    this.fog = new THREE.FogExp2(0x8bb6db, 0.0038);
    scene.fog = this.fog;

    // Sky dome
    const skyGeo = new THREE.SphereGeometry(280, 32, 20);
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: {
        uZenithColor: { value: new THREE.Color(0x2d68b8) },
        uHorizonColor: { value: new THREE.Color(0xa6cbe8) },
        uGroundColor: { value: new THREE.Color(0x182233) },
        uSunDir: { value: new THREE.Vector3(0.6, 0.5, -0.6).normalize() },
        uSunColor: { value: new THREE.Color(0xfff1d6) },
        uSunIntensity: { value: 1.0 },
        uStarIntensity: { value: 0.0 },
        uTime: { value: 0.0 },
      },
      vertexShader: SKY_VERTEX_SHADER,
      fragmentShader: SKY_FRAGMENT_SHADER,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(skyGeo, this.skyMat);
    this.skyMesh.renderOrder = -10;
    this.group.add(this.skyMesh);

    // Warm key directional light (sun)
    this.keyLight = new THREE.DirectionalLight(0xfff2dc, 2.4);
    this.keyLight.position.set(55, 48, -40);
    this.keyLight.castShadow = !isSoftwareGl;
    this.keyLight.shadow.mapSize.width = 2048;
    this.keyLight.shadow.mapSize.height = 2048;
    this.keyLight.shadow.camera.near = 10;
    this.keyLight.shadow.camera.far = 210;
    const d = 54;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.03;
    this.group.add(this.keyLight);

    // Cool moonlight (active during night)
    this.moonLight = new THREE.DirectionalLight(0x7090c0, 0.0);
    this.moonLight.position.set(-45, 55, 38);
    this.group.add(this.moonLight);

    // Hemisphere ambient fill
    this.hemiLight = new THREE.HemisphereLight(0x9ac6ef, 0x2f3b49, 0.78);
    this.group.add(this.hemiLight);

    scene.add(this.group);
    this.updateTimeOfDay(0.25, 0);
  }

  getNightFactor(): number {
    return this.nightFactor;
  }

  /**
   * Modulates lighting, sky dome, and fog across t in [0, 1]:
   * 0.00 = Clear Daylight, 0.25 = Golden Hour (Goraiko), 0.60 = Twilight, 1.00 = Night Light-Up
   */
  updateTimeOfDay(t: number, elapsedTime: number): void {
    const clamped = THREE.MathUtils.clamp(t, 0, 1);
    this.skyMat.uniforms.uTime.value = elapsedTime;

    // Keyframe stops
    // Stop 0: Daylight (0.00)
    // Stop 1: Golden Hour (0.25)
    // Stop 2: Twilight (0.60)
    // Stop 3: Night Light-Up (1.00)
    let sunElevDeg: number;
    let sunAzimuthRad: number;
    let sunIntensity: number;
    let starIntensity: number;
    let fogDensity: number;
    let moonIntensity: number;
    let hemiIntensity: number;

    if (clamped <= 0.25) {
      const a = clamped / 0.25;
      sunElevDeg = THREE.MathUtils.lerp(48, 15, a);
      sunAzimuthRad = THREE.MathUtils.lerp(-0.9, -0.45, a);
      this._cZenith.setHex(0x2866b5).lerp(new THREE.Color(0x36528c), a);
      this._cHorizon.setHex(0xa8cde8).lerp(new THREE.Color(0xff9a52), a);
      this._cGround.setHex(0x202b3c).lerp(new THREE.Color(0x2b2029), a);
      this._cSun.setHex(0xfff5e4).lerp(new THREE.Color(0xffb066), a);
      this._cFog.setHex(0x9bc4e2).lerp(new THREE.Color(0xff8e54), a);
      this._cHemiSky.setHex(0xa7d0f5).lerp(new THREE.Color(0xffb982), a);
      this._cHemiGround.setHex(0x323d4d).lerp(new THREE.Color(0x3c2b2c), a);
      sunIntensity = THREE.MathUtils.lerp(2.4, 3.2, a);
      hemiIntensity = THREE.MathUtils.lerp(0.82, 0.72, a);
      moonIntensity = 0.0;
      starIntensity = 0.0;
      fogDensity = THREE.MathUtils.lerp(0.003, 0.0044, a);
      this.nightFactor = a * 0.1;
    } else if (clamped <= 0.6) {
      const a = (clamped - 0.25) / 0.35;
      sunElevDeg = THREE.MathUtils.lerp(15, 2, a);
      sunAzimuthRad = THREE.MathUtils.lerp(-0.45, -0.15, a);
      this._cZenith.setHex(0x36528c).lerp(new THREE.Color(0x161b38), a);
      this._cHorizon.setHex(0xff9a52).lerp(new THREE.Color(0x6e4774), a);
      this._cGround.setHex(0x2b2029).lerp(new THREE.Color(0x141624), a);
      this._cSun.setHex(0xffb066).lerp(new THREE.Color(0xff6b45), a);
      this._cFog.setHex(0xff8e54).lerp(new THREE.Color(0x4a3b5c), a);
      this._cHemiSky.setHex(0xffb982).lerp(new THREE.Color(0x4a527a), a);
      this._cHemiGround.setHex(0x3c2b2c).lerp(new THREE.Color(0x1a1c2b), a);
      sunIntensity = THREE.MathUtils.lerp(3.2, 1.05, a);
      hemiIntensity = THREE.MathUtils.lerp(0.72, 0.56, a);
      moonIntensity = THREE.MathUtils.lerp(0.0, 0.25, a);
      starIntensity = THREE.MathUtils.smoothstep(a, 0.35, 1.0) * 0.55;
      fogDensity = THREE.MathUtils.lerp(0.0044, 0.0052, a);
      this.nightFactor = THREE.MathUtils.lerp(0.1, 0.65, a);
    } else {
      const a = (clamped - 0.6) / 0.4;
      sunElevDeg = THREE.MathUtils.lerp(2, -14, a);
      sunAzimuthRad = THREE.MathUtils.lerp(-0.15, 0.1, a);
      this._cZenith.setHex(0x161b38).lerp(new THREE.Color(0x050814), a);
      this._cHorizon.setHex(0x6e4774).lerp(new THREE.Color(0x131d36), a);
      this._cGround.setHex(0x141624).lerp(new THREE.Color(0x060911), a);
      this._cSun.setHex(0xff6b45).lerp(new THREE.Color(0x4a334f), a);
      this._cFog.setHex(0x4a3b5c).lerp(new THREE.Color(0x0e1629), a);
      this._cHemiSky.setHex(0x4a527a).lerp(new THREE.Color(0x28385c), a);
      this._cHemiGround.setHex(0x1a1c2b).lerp(new THREE.Color(0x0b0f1a), a);
      sunIntensity = THREE.MathUtils.lerp(1.05, 0.0, Math.min(1, a * 1.4));
      hemiIntensity = THREE.MathUtils.lerp(0.56, 0.42, a);
      moonIntensity = THREE.MathUtils.lerp(0.25, 0.52, a);
      starIntensity = THREE.MathUtils.lerp(0.55, 1.0, a);
      fogDensity = THREE.MathUtils.lerp(0.0052, 0.0042, a);
      this.nightFactor = THREE.MathUtils.lerp(0.65, 1.0, a);
    }

    const elevRad = THREE.MathUtils.degToRad(sunElevDeg);
    const r = 95;
    const cosE = Math.cos(elevRad);
    const sx = Math.sin(sunAzimuthRad) * cosE * r;
    const sy = Math.sin(elevRad) * r;
    const sz = -Math.cos(sunAzimuthRad) * cosE * r;

    this.keyLight.position.set(sx, Math.max(8, sy), sz);
    this.keyLight.color.copy(this._cSun);
    this.keyLight.intensity = sunIntensity;

    this.moonLight.intensity = moonIntensity;

    this.hemiLight.color.copy(this._cHemiSky);
    this.hemiLight.groundColor.copy(this._cHemiGround);
    this.hemiLight.intensity = hemiIntensity;

    this.fog.color.copy(this._cFog);
    this.fog.density = fogDensity;

    this.skyMat.uniforms.uZenithColor.value.copy(this._cZenith);
    this.skyMat.uniforms.uHorizonColor.value.copy(this._cHorizon);
    this.skyMat.uniforms.uGroundColor.value.copy(this._cGround);
    this.skyMat.uniforms.uSunDir.value.set(sx, sy, sz).normalize();
    this.skyMat.uniforms.uSunColor.value.copy(this._cSun);
    this.skyMat.uniforms.uSunIntensity.value = THREE.MathUtils.clamp(sunIntensity / 2.2, 0, 1.2);
    this.skyMat.uniforms.uStarIntensity.value = starIntensity;
  }

  dispose(): void {
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
  }
}
