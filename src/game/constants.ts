import {
  ActiveWeather,
  CarBaseStats,
  CarPresetId,
  ComputedCarSpecs,
  GarageConfig,
  TrackDefinition,
  TrackId,
  UpgradeLevels,
} from '../types/game';

export const CAR_PRESETS: Record<CarPresetId, CarBaseStats> = {
  apex_gtr: {
    id: 'apex_gtr',
    name: 'Apex GT-R',
    tagline: 'Balanced twin-turbo grand tourer with crisp turn-in',
    basePower: 1.0,
    baseTopSpeedKmh: 288,
    baseGrip: 1.0,
    baseMassKg: 1380,
    baseBraking: 1.0,
    bodyLength: 4.55,
    bodyWidth: 1.96,
    bodyHeight: 1.18,
    cabinScale: 1.0,
    cost: 0,
  },
  stradale_v10: {
    id: 'stradale_v10',
    name: 'Stradale V10',
    tagline: 'Mid-engine atmospheric screamer built for apex agility',
    basePower: 1.06,
    baseTopSpeedKmh: 302,
    baseGrip: 1.05,
    baseMassKg: 1310,
    baseBraking: 1.06,
    bodyLength: 4.48,
    bodyWidth: 2.0,
    bodyHeight: 1.12,
    cabinScale: 0.94,
    cost: 12000,
  },
  cyclone_rs: {
    id: 'cyclone_rs',
    name: 'Cyclone RS',
    tagline: 'All-wheel-drive rally-bred tarmac rocket for wet conditions',
    basePower: 1.03,
    baseTopSpeedKmh: 282,
    baseGrip: 1.14,
    baseMassKg: 1420,
    baseBraking: 1.08,
    bodyLength: 4.42,
    bodyWidth: 1.95,
    bodyHeight: 1.24,
    cabinScale: 1.06,
    cost: 18000,
  },
  hyperion_gt: {
    id: 'hyperion_gt',
    name: 'Hyperion GT',
    tagline: 'Carbon-monocoque endurance prototype with extreme straight-line pace',
    basePower: 1.15,
    baseTopSpeedKmh: 324,
    baseGrip: 1.1,
    baseMassKg: 1240,
    baseBraking: 1.14,
    bodyLength: 4.68,
    bodyWidth: 2.04,
    bodyHeight: 1.06,
    cabinScale: 0.9,
    cost: 28000,
  },
};

export const PAINT_SWATCHES = [
  { name: 'Rosso Corsa', hex: '#d92626' },
  { name: 'Midnight Sapphire', hex: '#1d4ed8' },
  { name: 'Solar Amber', hex: '#ea580c' },
  { name: 'British Emerald', hex: '#059669' },
  { name: 'Glacier Pearl', hex: '#e2e8f0' },
  { name: 'Obsidian Carbon', hex: '#1e293b' },
  { name: 'Electric Cyan', hex: '#0891b2' },
  { name: 'Titanium Silver', hex: '#64748b' },
];

export const RIM_SWATCHES = [
  { name: 'Brushed Alloy', hex: '#cbd5e1' },
  { name: 'Satin Gold', hex: '#d4af37' },
  { name: 'Stealth Black', hex: '#1e293b' },
  { name: 'Bronze Forged', hex: '#92400e' },
];

export interface UpgradeCategoryMeta {
  key: keyof UpgradeLevels;
  name: string;
  description: string;
  tierNames: string[];
  costs: number[];
}

export const UPGRADE_CATALOG: UpgradeCategoryMeta[] = [
  {
    key: 'engine',
    name: 'Engine & Twin-Turbo',
    description: 'Increases peak horsepower, torque delivery, and top speed.',
    tierNames: ['Stock ECU', 'Stage 1 Remap', 'Twin-Scroll Turbo', 'Forged Race Block'],
    costs: [0, 3500, 7500, 14000],
  },
  {
    key: 'tires',
    name: 'Tires & Compound',
    description: 'Improves cornering lateral grip and wet-asphalt traction.',
    tierNames: ['Street Sport', 'Semi-Slick R', 'Soft Endurance', 'Pro Track Compound'],
    costs: [0, 3000, 6500, 12000],
  },
  {
    key: 'suspension',
    name: 'Suspension & Brakes',
    description: 'Sharpens turn-in, reduces body roll, and shortens braking zones.',
    tierNames: ['Factory Dampers', 'Lowering Springs', '2-Way Coilovers', 'Carbon-Ceramic Pro'],
    costs: [0, 2800, 6000, 11500],
  },
  {
    key: 'aero',
    name: 'Aero & GT Wing',
    description: 'Adds high-speed downforce stability and upgrades the rear wing.',
    tierNames: ['Flush Lip', 'Carbon Ducktail', 'GT Clubsport Wing', 'FIA Swan-Neck Wing'],
    costs: [0, 3200, 6800, 13000],
  },
  {
    key: 'nitro',
    name: 'Nitrous Boost',
    description: 'Expands boost tank capacity, recharge rate, and thrust output.',
    tierNames: ['Standard Purge', 'Single-Shot 75', 'Dual-Stage 150', 'Cryo-Cooled Pro'],
    costs: [0, 2500, 5500, 10500],
  },
];

export const DEFAULT_GARAGE_CONFIG: GarageConfig = {
  carPreset: 'apex_gtr',
  paintColor: '#d92626',
  accentColor: '#f59e0b',
  paintFinish: 'metallic',
  rimColor: '#cbd5e1',
  upgrades: {
    engine: 1,
    tires: 1,
    suspension: 0,
    aero: 1,
    nitro: 0,
  },
};

export function computeCarSpecs(config: GarageConfig): ComputedCarSpecs {
  const base = CAR_PRESETS[config.carPreset] || CAR_PRESETS.apex_gtr;
  const u = config.upgrades;

  const topSpeedKmh = Math.round(base.baseTopSpeedKmh + u.engine * 14 + u.aero * 2);
  const topSpeedMs = topSpeedKmh / 3.6;
  const engineForce = (15200 * base.basePower) * (1 + u.engine * 0.14);
  const lateralGrip = base.baseGrip * (1 + u.tires * 0.11 + u.suspension * 0.04);
  const brakeForce = 24000 * base.baseBraking * (1 + u.suspension * 0.12 + u.tires * 0.05);
  const downforceFactor = 0.014 + u.aero * 0.008;
  const bodyRollResistance = 1 + u.suspension * 0.22;
  const nitroCapacity = 100 + u.nitro * 25;
  const nitroThrust = 1.28 + u.nitro * 0.11;
  const massKg = Math.round(base.baseMassKg - u.suspension * 18 - u.aero * 10);

  const totalUpgradeLevels = u.engine + u.tires + u.suspension + u.aero + u.nitro;
  const performanceIndex = Math.round(
    620 + (base.basePower - 1) * 320 + (base.baseGrip - 1) * 260 + totalUpgradeLevels * 22
  );

  return {
    topSpeedMs,
    topSpeedKmh,
    engineForce,
    lateralGrip,
    brakeForce,
    downforceFactor,
    bodyRollResistance,
    nitroCapacity,
    nitroThrust,
    massKg,
    performanceIndex,
    ratings: {
      speed: Math.min(100, Math.round(((topSpeedKmh - 250) / 120) * 100)),
      acceleration: Math.min(100, Math.round(52 + (base.basePower - 1) * 120 + u.engine * 11 + u.nitro * 4)),
      handling: Math.min(100, Math.round(54 + (base.baseGrip - 1) * 140 + u.tires * 9 + u.suspension * 8 + u.aero * 6)),
      braking: Math.min(100, Math.round(55 + (base.baseBraking - 1) * 130 + u.suspension * 11 + u.tires * 5)),
      wetGrip: Math.min(100, Math.round(48 + (base.baseGrip - 1) * 150 + u.tires * 13 + u.aero * 4)),
    },
  };
}

export const TRACKS: Record<TrackId, TrackDefinition> = {
  alpine: {
    id: 'alpine',
    name: 'Alpine Summit Circuit',
    location: 'Swiss Alps',
    description: 'High-elevation mountain pass with flowing S-bends, pine-lined hairpins, and sweeping straights.',
    lengthMeters: 2150,
    defaultLaps: 3,
    roadWidth: 16,
    difficulty: 'Technical',
    defaultWeather: 'clear',
  },
  canyon: {
    id: 'canyon',
    name: 'Redrock Canyon Loop',
    location: 'Utah Badlands',
    description: 'Sun-baked sandstone canyons featuring wide high-speed sweepers and late-apex braking zones.',
    lengthMeters: 2480,
    defaultLaps: 3,
    roadWidth: 17.5,
    difficulty: 'High Speed',
    defaultWeather: 'clear',
  },
  harbor: {
    id: 'harbor',
    name: 'Neo-Harbor Night GP',
    location: 'Tokyo Bay',
    description: 'Floodlit port-side street circuit with technical chicanes, dockside straightaways, and reflective asphalt.',
    lengthMeters: 1980,
    defaultLaps: 3,
    roadWidth: 15.5,
    difficulty: 'Precision',
    defaultWeather: 'rain',
  },
};

export interface WeatherPhysicsProfile {
  id: ActiveWeather;
  label: string;
  gripMultiplier: number;
  brakeMultiplier: number;
  dragMultiplier: number;
  windStrength: number;
  fogDensity: number;
  rainIntensity: number;
  roadRoughness: number;
  roadClearcoat: number;
  headlightsOn: boolean;
}

export const WEATHER_PROFILES: Record<ActiveWeather, WeatherPhysicsProfile> = {
  clear: {
    id: 'clear',
    label: 'Clear',
    gripMultiplier: 1.0,
    brakeMultiplier: 1.0,
    dragMultiplier: 1.0,
    windStrength: 0,
    fogDensity: 0.0012,
    rainIntensity: 0,
    roadRoughness: 0.78,
    roadClearcoat: 0.05,
    headlightsOn: false,
  },
  fog: {
    id: 'fog',
    label: 'Dense Fog',
    gripMultiplier: 0.93,
    brakeMultiplier: 0.95,
    dragMultiplier: 1.02,
    windStrength: 0.15,
    fogDensity: 0.0115,
    rainIntensity: 0,
    roadRoughness: 0.62,
    roadClearcoat: 0.2,
    headlightsOn: true,
  },
  rain: {
    id: 'rain',
    label: 'Heavy Rain',
    gripMultiplier: 0.76,
    brakeMultiplier: 0.82,
    dragMultiplier: 1.05,
    windStrength: 0.35,
    fogDensity: 0.0055,
    rainIntensity: 0.72,
    roadRoughness: 0.18,
    roadClearcoat: 0.92,
    headlightsOn: true,
  },
  storm: {
    id: 'storm',
    label: 'Thunderstorm',
    gripMultiplier: 0.67,
    brakeMultiplier: 0.74,
    dragMultiplier: 1.08,
    windStrength: 0.85,
    fogDensity: 0.0082,
    rainIntensity: 1.0,
    roadRoughness: 0.12,
    roadClearcoat: 1.0,
    headlightsOn: true,
  },
};

export const AI_RIVALS = [
  { name: 'K. Takahashi', color: '#f59e0b', skill: 0.97, lane: -3.2 },
  { name: 'M. Leclerc', color: '#06b6d4', skill: 0.93, lane: 3.2 },
  { name: 'S. Lindqvist', color: '#e2e8f0', skill: 0.89, lane: -1.8 },
];
