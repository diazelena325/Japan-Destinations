export type DestinationId =
  | 'fuji'
  | 'tokyo-tower'
  | 'skytree'
  | 'yakushima'
  | 'itsukushima'
  | 'himeji'
  | 'kinkakuji';

export type CameraPreset = 'chase' | 'fpv' | 'orbit';

export type DifficultyMode = 'beginner' | 'standard' | 'pro';

export type SkytreeTheme = 'iki' | 'miyabi';

export type SurfaceKind = 'basalt' | 'snow' | 'wood' | 'steel' | 'glass' | 'pavement' | 'moss' | 'stone';

export interface MilestoneDef {
  id: string;
  title: string;
  subtitle: string;
  altitudeMeters: number;
  /** Optional world position hint for Beginner waypoint compass */
  worldHint?: [number, number, number];
}

export interface DestinationConfig {
  id: DestinationId;
  name: string;
  subtitle: string;
  regionLabel: string;
  maxAltitudeMeters: number;
  modelSummitY: number;
  startPosition: [number, number, number];
  startYaw: number;
  orbitTarget: [number, number, number];
  orbitDistance: number;
  milestones: MilestoneDef[];
}

export interface DifficultyConfig {
  id: DifficultyMode;
  label: string;
  description: string;
  subSteps: number;
  maxSlopeDeg: number;
  dampingTime: number;
  moveSpeed: number;
  sprintMultiplier: number;
  edgeForgiveness: 'soft-repel' | 'cushion' | 'tight';
  windStrength: number;
  showCompass: boolean;
}

export interface TelemetryState {
  destinationId: DestinationId;
  altitudeMeters: number;
  maxAltitudeMeters: number;
  slopeDeg: number;
  surface: SurfaceKind;
  speedMps: number;
  isGrounded: boolean;
  isSlipping: boolean;
  isShuttleActive: boolean;
  nearShuttlePad: boolean;
  nextMilestone: MilestoneDef | null;
  compassBearingDeg: number | null;
  unlockedMilestones: string[];
}

export interface ActiveMilestoneToast {
  id: string;
  title: string;
  subtitle: string;
  altitudeMeters: number;
  timestamp: number;
}

export interface ShinkansenTransitState {
  active: boolean;
  fromId: DestinationId;
  toId: DestinationId;
  phase: 'departing' | 'riding' | 'arriving';
  progress: number;
  speedKmh: number;
}
