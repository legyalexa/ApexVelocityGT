export type TrackId = 'alpine' | 'canyon' | 'harbor';

export type WeatherType = 'clear' | 'fog' | 'rain' | 'storm' | 'dynamic';
export type ActiveWeather = 'clear' | 'fog' | 'rain' | 'storm';

export type GameMode = 'race' | 'timetrial' | 'freeroam' | 'multiplayer';

export type CameraMode = 'chase' | 'hood' | 'helicopter';

export type CarPresetId = 'apex_gtr' | 'stradale_v10' | 'cyclone_rs' | 'hyperion_gt';

export type PaintFinish = 'metallic' | 'matte' | 'pearl';

export interface UpgradeLevels {
  engine: number; // 0..3
  tires: number; // 0..3
  suspension: number; // 0..3
  aero: number; // 0..3
  nitro: number; // 0..3
}

export interface GarageConfig {
  carPreset: CarPresetId;
  paintColor: string;
  accentColor: string;
  paintFinish: PaintFinish;
  rimColor: string;
  upgrades: UpgradeLevels;
}

export interface CarBaseStats {
  id: CarPresetId;
  name: string;
  tagline: string;
  basePower: number; // kW equivalent multiplier
  baseTopSpeedKmh: number;
  baseGrip: number;
  baseMassKg: number;
  baseBraking: number;
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  cabinScale: number;
  cost: number;
}

export interface ComputedCarSpecs {
  topSpeedMs: number;
  topSpeedKmh: number;
  engineForce: number;
  lateralGrip: number;
  brakeForce: number;
  downforceFactor: number;
  bodyRollResistance: number;
  nitroCapacity: number;
  nitroThrust: number;
  massKg: number;
  performanceIndex: number; // PI score for leaderboards
  ratings: {
    speed: number; // 0..100
    acceleration: number; // 0..100
    handling: number; // 0..100
    braking: number; // 0..100
    wetGrip: number; // 0..100
  };
}

export interface TrackDefinition {
  id: TrackId;
  name: string;
  location: string;
  description: string;
  lengthMeters: number;
  defaultLaps: number;
  roadWidth: number;
  difficulty: 'Technical' | 'High Speed' | 'Precision';
  defaultWeather: WeatherType;
}

export interface CarPhysicsState {
  id: string;
  name: string;
  isPlayer: boolean;
  isAI: boolean;
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = +Z or -Z depending on tangent convention
  vx: number;
  vz: number;
  angularVelocity: number;
  speedMs: number;
  forwardSpeedMs: number;
  lateralSpeedMs: number;
  steerAngle: number;
  wheelSpin: number;
  rpm: number;
  gear: number;
  nitro: number; // 0..100
  isBoosting: boolean;
  isBraking: boolean;
  isDrifting: boolean;
  driftIntensity: number; // 0..1
  offTrack: boolean;
  bodyPitch: number;
  bodyRoll: number;
  // Progress & lap tracking
  splineT: number; // 0..1 normalized position along track
  lap: number; // 1-indexed current lap
  maxSplineTThisLap: number;
  lapStartTimeMs: number;
  currentLapMs: number;
  bestLapMs: number | null;
  totalRaceMs: number;
  finished: boolean;
  totalProgress: number; // lap + splineT
  lateralOffset: number;
  aiLaneOffset: number;
  aiSkill: number;
}

export interface RacerStanding {
  id: string;
  name: string;
  isPlayer: boolean;
  position: number;
  lap: number;
  bestLapMs: number | null;
  totalRaceMs: number;
  finished: boolean;
  gapSeconds: number;
  color: string;
}

export interface HudTelemetry {
  speedKmh: number;
  rpm: number;
  gear: number;
  nitro: number;
  isBoosting: boolean;
  isDrifting: boolean;
  offTrack: boolean;
  lap: number;
  totalLaps: number;
  position: number;
  totalRacers: number;
  currentLapMs: number;
  bestLapMs: number | null;
  totalRaceMs: number;
  countdownValue: number; // 3, 2, 1, 0 (GO), -1 (racing)
  activeWeather: ActiveWeather;
  weatherLabel: string;
  gripPercent: number;
  standings: RacerStanding[];
  minimapPoints: Array<{ x: number; z: number }>;
  racerDots: Array<{ id: string; x: number; z: number; isPlayer: boolean; color: string }>;
}

export interface LeaderboardEntry {
  id: string;
  driverName: string;
  trackId: TrackId;
  weather: ActiveWeather;
  carName: string;
  performanceIndex: number;
  bestLapMs: number;
  totalTimeMs: number | null;
  mode: GameMode;
  createdAt: string;
}

export interface MultiplayerPlayerInfo {
  id: string;
  name: string;
  ready: boolean;
  carConfig: GarageConfig;
  isHost: boolean;
}

export interface RemoteRacerState {
  id: string;
  name: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speedMs: number;
  steerAngle: number;
  isBraking: boolean;
  isBoosting: boolean;
  isDrifting: boolean;
  lap: number;
  splineT: number;
  totalProgress: number;
  finished: boolean;
  totalRaceMs: number;
  bestLapMs: number | null;
  carConfig: GarageConfig;
}

export interface MultiplayerRoom {
  id: string;
  name: string;
  trackId: TrackId;
  weather: WeatherType;
  laps: number;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  players: MultiplayerPlayerInfo[];
  maxPlayers: number;
}

export type AppScreen =
  | 'title'
  | 'racing'
  | 'paused'
  | 'garage'
  | 'multiplayer'
  | 'leaderboard'
  | 'results'
  | 'download';
