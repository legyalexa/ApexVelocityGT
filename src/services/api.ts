import { DEFAULT_GARAGE_CONFIG } from '../game/constants';
import {
  ActiveWeather,
  GameMode,
  GarageConfig,
  LeaderboardEntry,
  TrackId,
} from '../types/game';

const STORAGE_GARAGE_KEY = 'apex_velocity_garage_v1';
const STORAGE_CREDITS_KEY = 'apex_velocity_credits_v1';
const STORAGE_DRIVER_KEY = 'apex_velocity_driver_v1';
const STORAGE_LOCAL_LB_KEY = 'apex_velocity_local_lb_v1';

export function loadSavedGarage(): GarageConfig {
  try {
    const raw = localStorage.getItem(STORAGE_GARAGE_KEY);
    if (!raw) return DEFAULT_GARAGE_CONFIG;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_GARAGE_CONFIG,
      ...parsed,
      upgrades: {
        ...DEFAULT_GARAGE_CONFIG.upgrades,
        ...(parsed?.upgrades || {}),
      },
    };
  } catch {
    return DEFAULT_GARAGE_CONFIG;
  }
}

export function saveGarageConfig(config: GarageConfig): void {
  try {
    localStorage.setItem(STORAGE_GARAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCredits(): number {
  try {
    const raw = localStorage.getItem(STORAGE_CREDITS_KEY);
    if (raw === null) return 22500; // generous starting bankroll for immediate customization
    const n = Number(raw);
    return Number.isFinite(n) ? n : 22500;
  } catch {
    return 22500;
  }
}

export function saveCredits(credits: number): void {
  try {
    localStorage.setItem(STORAGE_CREDITS_KEY, String(Math.max(0, Math.round(credits))));
  } catch {
    // Ignore
  }
}

export function loadDriverName(): string {
  try {
    return localStorage.getItem(STORAGE_DRIVER_KEY) || 'Driver 01';
  } catch {
    return 'Driver 01';
  }
}

export function saveDriverName(name: string): void {
  try {
    localStorage.setItem(STORAGE_DRIVER_KEY, name.trim().slice(0, 24) || 'Driver 01');
  } catch {
    // Ignore
  }
}

const OFFLINE_SEED_ENTRIES: LeaderboardEntry[] = [
  {
    id: 'seed_4',
    driverName: 'A. Rossi',
    trackId: 'harbor',
    weather: 'rain',
    carName: 'Apex GT-R',
    performanceIndex: 694,
    bestLapMs: 40680,
    totalTimeMs: 124550,
    mode: 'timetrial',
    createdAt: '2026-11-24T21:10:00.000Z',
  },
  {
    id: 'seed_1',
    driverName: 'K. Takahashi',
    trackId: 'alpine',
    weather: 'clear',
    carName: 'Stradale V10',
    performanceIndex: 742,
    bestLapMs: 41840,
    totalTimeMs: 127420,
    mode: 'race',
    createdAt: '2026-11-20T14:22:00.000Z',
  },
  {
    id: 'seed_3',
    driverName: 'S. Lindqvist',
    trackId: 'canyon',
    weather: 'clear',
    carName: 'Hyperion GT',
    performanceIndex: 786,
    bestLapMs: 43290,
    totalTimeMs: 132180,
    mode: 'race',
    createdAt: '2026-11-22T17:45:00.000Z',
  },
];

function loadLocalLeaderboards(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_LOCAL_LB_KEY);
    if (!raw) return [...OFFLINE_SEED_ENTRIES];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [...OFFLINE_SEED_ENTRIES];
  } catch {
    return [...OFFLINE_SEED_ENTRIES];
  }
}

function saveLocalLeaderboard(entry: LeaderboardEntry): void {
  try {
    const list = loadLocalLeaderboards();
    list.push(entry);
    list.sort((a, b) => a.bestLapMs - b.bestLapMs);
    localStorage.setItem(STORAGE_LOCAL_LB_KEY, JSON.stringify(list.slice(0, 100)));
  } catch {
    // Ignore
  }
}

export async function fetchLeaderboards(
  trackId?: TrackId | 'all',
  weather?: ActiveWeather | 'all'
): Promise<LeaderboardEntry[]> {
  const params = new URLSearchParams();
  if (trackId && trackId !== 'all') params.set('trackId', trackId);
  if (weather && weather !== 'all') params.set('weather', weather);

  try {
    const res = await fetch(`/api/leaderboards?${params.toString()}`);
    if (!res.ok) throw new Error('HTTP error');
    const data = await res.json();
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    // Offline desktop fallback
    let local = loadLocalLeaderboards();
    if (trackId && trackId !== 'all') local = local.filter((e) => e.trackId === trackId);
    if (weather && weather !== 'all') local = local.filter((e) => e.weather === weather);
    return local.sort((a, b) => a.bestLapMs - b.bestLapMs);
  }
}

export async function submitLeaderboardEntry(payload: {
  driverName: string;
  trackId: TrackId;
  weather: ActiveWeather;
  carName: string;
  performanceIndex: number;
  bestLapMs: number;
  totalTimeMs: number | null;
  mode: GameMode;
}): Promise<LeaderboardEntry | null> {
  const localEntry: LeaderboardEntry = {
    id: `local_${Date.now()}`,
    ...payload,
    createdAt: new Date().toISOString(),
  };
  saveLocalLeaderboard(localEntry);

  try {
    const res = await fetch('/api/leaderboards', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) return localEntry;
    const data = await res.json();
    return data.entry || localEntry;
  } catch {
    return localEntry;
  }
}

export function formatLapTime(ms: number | null | undefined): string {
  if (ms === null || ms === undefined || !Number.isFinite(ms) || ms <= 0) return '--:--.---';
  const totalMs = Math.round(ms);
  const mins = Math.floor(totalMs / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
