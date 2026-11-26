import 'dotenv/config';
import * as asar from '@electron/asar';
import express from 'express';
import fs from 'fs';
import http from 'http';
import JSZip from 'jszip';
import os from 'os';
import path from 'path';
import { inject } from 'postject';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboards.json');

const VALID_TRACKS = new Set(['alpine', 'canyon', 'harbor']);
const VALID_WEATHERS = new Set(['clear', 'fog', 'rain', 'storm', 'dynamic']);
const VALID_ACTIVE_WEATHERS = new Set(['clear', 'fog', 'rain', 'storm']);
const VALID_MODES = new Set(['race', 'timetrial', 'freeroam', 'multiplayer']);

interface LeaderboardRecord {
  id: string;
  driverName: string;
  trackId: 'alpine' | 'canyon' | 'harbor';
  weather: 'clear' | 'fog' | 'rain' | 'storm';
  carName: string;
  performanceIndex: number;
  bestLapMs: number;
  totalTimeMs: number | null;
  mode: string;
  createdAt: string;
}

const SEED_LEADERBOARDS: LeaderboardRecord[] = [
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
    id: 'seed_2',
    driverName: 'M. Leclerc',
    trackId: 'alpine',
    weather: 'rain',
    carName: 'Cyclone RS',
    performanceIndex: 718,
    bestLapMs: 45120,
    totalTimeMs: 138910,
    mode: 'timetrial',
    createdAt: '2026-11-21T09:15:00.000Z',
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
    id: 'seed_5',
    driverName: 'E. Vance',
    trackId: 'harbor',
    weather: 'storm',
    carName: 'Cyclone RS',
    performanceIndex: 734,
    bestLapMs: 43950,
    totalTimeMs: 134700,
    mode: 'race',
    createdAt: '2026-11-25T19:05:00.000Z',
  },
];

function ensureLeaderboards(): LeaderboardRecord[] {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(LEADERBOARD_FILE)) {
    fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(SEED_LEADERBOARDS, null, 2), 'utf-8');
    return [...SEED_LEADERBOARDS];
  }
  try {
    const raw = fs.readFileSync(LEADERBOARD_FILE, 'utf-8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...SEED_LEADERBOARDS];
  } catch {
    return [...SEED_LEADERBOARDS];
  }
}

function saveLeaderboards(records: LeaderboardRecord[]): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(records.slice(0, 200), null, 2), 'utf-8');
}

// --- Multiplayer Room Registry ---
interface RoomPlayer {
  id: string;
  name: string;
  ready: boolean;
  isHost: boolean;
  carConfig: Record<string, unknown>;
  ws: WebSocket;
  latestState?: Record<string, unknown>;
}

interface RoomState {
  id: string;
  name: string;
  trackId: 'alpine' | 'canyon' | 'harbor';
  weather: 'clear' | 'fog' | 'rain' | 'storm' | 'dynamic';
  laps: number;
  status: 'waiting' | 'countdown' | 'racing' | 'finished';
  maxPlayers: number;
  players: Map<string, RoomPlayer>;
}

const rooms = new Map<string, RoomState>();
const clientToRoom = new Map<string, string>();

function serializeRoom(room: RoomState) {
  return {
    id: room.id,
    name: room.name,
    trackId: room.trackId,
    weather: room.weather,
    laps: room.laps,
    status: room.status,
    maxPlayers: room.maxPlayers,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      ready: p.ready,
      isHost: p.isHost,
      carConfig: p.carConfig,
    })),
  };
}

function broadcastToRoom(room: RoomState, payload: unknown, excludeId?: string) {
  const msg = JSON.stringify(payload);
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      p.ws.send(msg);
    }
  }
}

function broadcastRoomList(wss: WebSocketServer) {
  const list = Array.from(rooms.values())
    .filter((r) => r.status === 'waiting')
    .map(serializeRoom);
  const msg = JSON.stringify({ type: 'room:list', rooms: list });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

let cachedExeZip: { mtimeMs: number; buffer: Buffer } | null = null;

async function buildDesktopBundleZip(): Promise<Buffer> {
  const distDir = path.resolve(__dirname, 'dist');
  const distIndex = path.join(distDir, 'index.html');
  const winTemplateExe = path.resolve(__dirname, 'desktop-bin', 'neutralino-win_x64.exe');

  if (!fs.existsSync(distIndex)) {
    throw new Error('dist/index.html is missing. Run npm run build first.');
  }
  if (!fs.existsSync(winTemplateExe)) {
    throw new Error('desktop-bin/neutralino-win_x64.exe template is missing.');
  }

  const stat = fs.statSync(distIndex);
  if (cachedExeZip && cachedExeZip.mtimeMs === stat.mtimeMs) {
    return cachedExeZip.buffer;
  }

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'apex-exe-'));
  try {
    const pkgDir = path.join(tmpRoot, 'pkg');
    const resourcesDir = path.join(pkgDir, 'resources');
    fs.mkdirSync(resourcesDir, { recursive: true });
    fs.cpSync(distDir, resourcesDir, { recursive: true });

    const neuConfig = {
      $schema:
        'https://raw.githubusercontent.com/neutralinojs/neutralinojs/main/schemas/neutralino.config.schema.json',
      applicationId: 'com.apexvelocity.gt',
      version: '1.0.0',
      defaultMode: 'window',
      port: 0,
      documentRoot: '/resources/',
      url: '/',
      enableServer: true,
      enableNativeAPI: false,
      singlePageServe: true,
      logging: {
        enabled: false,
        writeToLogFile: false,
      },
      modes: {
        window: {
          title: 'Apex Velocity GT',
          width: 1440,
          height: 900,
          minWidth: 900,
          minHeight: 600,
          center: true,
          fullScreen: false,
          alwaysOnTop: false,
          enableInspector: false,
          borderless: false,
          maximize: true,
          hidden: false,
          resizable: true,
          exitProcessOnClose: true,
        },
      },
      cli: {
        binaryName: 'ApexVelocityGT',
        resourcesPath: '/resources/',
      },
    };

    fs.writeFileSync(
      path.join(pkgDir, 'neutralino.config.json'),
      JSON.stringify(neuConfig, null, 2),
      'utf-8'
    );

    const resNeuPath = path.join(tmpRoot, 'resources.neu');
    await asar.createPackage(pkgDir, resNeuPath);

    const outExePath = path.join(tmpRoot, 'ApexVelocityGT.exe');
    fs.copyFileSync(winTemplateExe, outExePath);

    const resourceData = fs.readFileSync(resNeuPath);
    await inject(outExePath, 'NEUTRALINOJS_RESOURCES_NEU', resourceData, {
      overwrite: true,
      sentinelFuse: 'POSTJECT_SENTINEL_fce680ab2cc467b6e072b8b5df1996b2',
    });

    const zip = new JSZip();
    const folder = zip.folder('ApexVelocityGT')!;
    folder.file('ApexVelocityGT.exe', fs.readFileSync(outExePath));
    folder.file(
      'README.txt',
      `APEX VELOCITY GT — STANDALONE WINDOWS EDITION
==============================================

1. Extract this entire ZIP folder anywhere on your Windows 10 or 11 PC.
2. Double-click ApexVelocityGT.exe to launch and play immediately offline!

Controls:
- W / A / S / D or Arrow Keys: Drive & Steer
- Space: Handbrake Drift
- Shift / N: Nitrous Boost
- C: Switch Camera (Chase / Hood / Helicopter)
- R: Reset Car to Track
- M: Mute / Unmute Audio
- Esc: Pause Menu (also lets you change Weather live)
`
    );

    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 },
    });

    cachedExeZip = { mtimeMs: stat.mtimeMs, buffer };
    return buffer;
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Leaderboard GET
  app.get('/api/leaderboards', (req, res) => {
    const trackId = typeof req.query.trackId === 'string' ? req.query.trackId : '';
    const weather = typeof req.query.weather === 'string' ? req.query.weather : '';

    let records = ensureLeaderboards();
    if (trackId && VALID_TRACKS.has(trackId)) {
      records = records.filter((r) => r.trackId === trackId);
    }
    if (weather && VALID_ACTIVE_WEATHERS.has(weather)) {
      records = records.filter((r) => r.weather === weather);
    }
    records.sort((a, b) => a.bestLapMs - b.bestLapMs);
    res.json({ entries: records.slice(0, 50) });
  });

  // Leaderboard POST
  app.post('/api/leaderboards', (req, res) => {
    const body = req.body || {};
    const driverName = typeof body.driverName === 'string' ? body.driverName.trim().slice(0, 24) : '';
    const trackId = typeof body.trackId === 'string' ? body.trackId : '';
    const weather = typeof body.weather === 'string' ? body.weather : '';
    const carName = typeof body.carName === 'string' ? body.carName.trim().slice(0, 32) : 'Apex GT-R';
    const mode = typeof body.mode === 'string' && VALID_MODES.has(body.mode) ? body.mode : 'race';
    const performanceIndex = Number(body.performanceIndex);
    const bestLapMs = Number(body.bestLapMs);
    const totalTimeMs = body.totalTimeMs !== null && body.totalTimeMs !== undefined ? Number(body.totalTimeMs) : null;

    if (!driverName || !VALID_TRACKS.has(trackId) || !VALID_ACTIVE_WEATHERS.has(weather)) {
      return res.status(400).json({ error: 'Invalid leaderboard submission parameters.' });
    }
    if (!Number.isFinite(bestLapMs) || bestLapMs < 15000 || bestLapMs > 900000) {
      return res.status(400).json({ error: 'Invalid lap time range.' });
    }

    const record: LeaderboardRecord = {
      id: `lb_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      driverName,
      trackId: trackId as LeaderboardRecord['trackId'],
      weather: weather as LeaderboardRecord['weather'],
      carName,
      performanceIndex: Number.isFinite(performanceIndex) ? Math.round(performanceIndex) : 650,
      bestLapMs: Math.round(bestLapMs),
      totalTimeMs: totalTimeMs && Number.isFinite(totalTimeMs) ? Math.round(totalTimeMs) : null,
      mode,
      createdAt: new Date().toISOString(),
    };

    const records = ensureLeaderboards();
    records.push(record);
    records.sort((a, b) => a.bestLapMs - b.bestLapMs);
    saveLeaderboards(records);

    res.status(201).json({ entry: record });
  });

  // Downloadable Offline Desktop Folder & EXE Builder ZIP
  app.get('/api/download-desktop-bundle', async (_req, res) => {
    try {
      const zipBuffer = await buildDesktopBundleZip();
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="ApexVelocityGT-Windows.zip"');
      res.setHeader('Content-Length', zipBuffer.length);
      res.send(zipBuffer);
    } catch (err) {
      console.error('Desktop bundle export error:', err);
      res.status(500).json({ error: 'Failed to generate offline desktop bundle.' });
    }
  });

  const server = http.createServer(app);

  // WebSocket Multiplayer Server
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const clientId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    ws.send(JSON.stringify({ type: 'welcome', clientId }));

    const leaveCurrentRoom = () => {
      const roomId = clientToRoom.get(clientId);
      if (!roomId) return;
      clientToRoom.delete(clientId);
      const room = rooms.get(roomId);
      if (!room) return;
      room.players.delete(clientId);
      if (room.players.size === 0) {
        rooms.delete(roomId);
      } else {
        const hasHost = Array.from(room.players.values()).some((p) => p.isHost);
        if (!hasHost) {
          const first = room.players.values().next().value;
          if (first) first.isHost = true;
        }
        broadcastToRoom(room, { type: 'room:updated', room: serializeRoom(room) });
      }
      broadcastRoomList(wss);
    };

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (!msg || typeof msg.type !== 'string') return;

        if (msg.type === 'room:list') {
          const list = Array.from(rooms.values())
            .filter((r) => r.status === 'waiting')
            .map(serializeRoom);
          ws.send(JSON.stringify({ type: 'room:list', rooms: list }));
          return;
        }

        if (msg.type === 'room:create') {
          leaveCurrentRoom();
          const roomName = typeof msg.roomName === 'string' ? msg.roomName.trim().slice(0, 28) : 'Grand Prix Lobby';
          const driverName = typeof msg.driverName === 'string' ? msg.driverName.trim().slice(0, 20) : 'Driver';
          const trackId = VALID_TRACKS.has(msg.trackId) ? msg.trackId : 'alpine';
          const weather = VALID_WEATHERS.has(msg.weather) ? msg.weather : 'clear';
          const laps = Math.max(1, Math.min(8, Number(msg.laps) || 3));
          const roomId = Math.random().toString(36).slice(2, 7).toUpperCase();

          const room: RoomState = {
            id: roomId,
            name: roomName || `Room ${roomId}`,
            trackId,
            weather,
            laps,
            status: 'waiting',
            maxPlayers: 6,
            players: new Map(),
          };
          room.players.set(clientId, {
            id: clientId,
            name: driverName || 'Driver',
            ready: true,
            isHost: true,
            carConfig: msg.carConfig && typeof msg.carConfig === 'object' ? msg.carConfig : {},
            ws,
          });
          rooms.set(roomId, room);
          clientToRoom.set(clientId, roomId);
          ws.send(JSON.stringify({ type: 'room:joined', room: serializeRoom(room) }));
          broadcastRoomList(wss);
          return;
        }

        if (msg.type === 'room:join') {
          const roomId = typeof msg.roomId === 'string' ? msg.roomId.trim().toUpperCase() : '';
          const room = rooms.get(roomId);
          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room not found.' }));
            return;
          }
          if (room.status !== 'waiting') {
            ws.send(JSON.stringify({ type: 'error', message: 'Race already in progress.' }));
            return;
          }
          if (room.players.size >= room.maxPlayers) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room is full.' }));
            return;
          }
          leaveCurrentRoom();
          const driverName = typeof msg.driverName === 'string' ? msg.driverName.trim().slice(0, 20) : 'Driver';
          room.players.set(clientId, {
            id: clientId,
            name: driverName || 'Driver',
            ready: false,
            isHost: false,
            carConfig: msg.carConfig && typeof msg.carConfig === 'object' ? msg.carConfig : {},
            ws,
          });
          clientToRoom.set(clientId, roomId);
          ws.send(JSON.stringify({ type: 'room:joined', room: serializeRoom(room) }));
          broadcastToRoom(room, { type: 'room:updated', room: serializeRoom(room) }, clientId);
          broadcastRoomList(wss);
          return;
        }

        if (msg.type === 'room:leave') {
          leaveCurrentRoom();
          ws.send(JSON.stringify({ type: 'room:left' }));
          return;
        }

        if (msg.type === 'room:ready') {
          const roomId = clientToRoom.get(clientId);
          const room = roomId ? rooms.get(roomId) : undefined;
          const player = room?.players.get(clientId);
          if (room && player) {
            player.ready = Boolean(msg.ready);
            if (msg.carConfig && typeof msg.carConfig === 'object') {
              player.carConfig = msg.carConfig;
            }
            broadcastToRoom(room, { type: 'room:updated', room: serializeRoom(room) });
          }
          return;
        }

        if (msg.type === 'room:start') {
          const roomId = clientToRoom.get(clientId);
          const room = roomId ? rooms.get(roomId) : undefined;
          const player = room?.players.get(clientId);
          if (room && player?.isHost && room.status === 'waiting') {
            room.status = 'racing';
            const gridOrder = Array.from(room.players.keys());
            broadcastToRoom(room, {
              type: 'room:started',
              room: serializeRoom(room),
              gridOrder,
            });
            broadcastRoomList(wss);
          }
          return;
        }

        if (msg.type === 'player:state') {
          const roomId = clientToRoom.get(clientId);
          const room = roomId ? rooms.get(roomId) : undefined;
          const player = room?.players.get(clientId);
          if (!room || !player || !msg.state || typeof msg.state !== 'object') return;

          player.latestState = {
            id: clientId,
            name: player.name,
            carConfig: player.carConfig,
            x: Number(msg.state.x) || 0,
            y: Number(msg.state.y) || 0,
            z: Number(msg.state.z) || 0,
            heading: Number(msg.state.heading) || 0,
            speedMs: Number(msg.state.speedMs) || 0,
            steerAngle: Number(msg.state.steerAngle) || 0,
            isBraking: Boolean(msg.state.isBraking),
            isBoosting: Boolean(msg.state.isBoosting),
            isDrifting: Boolean(msg.state.isDrifting),
            lap: Number(msg.state.lap) || 1,
            splineT: Number(msg.state.splineT) || 0,
            totalProgress: Number(msg.state.totalProgress) || 0,
            finished: Boolean(msg.state.finished),
            totalRaceMs: Number(msg.state.totalRaceMs) || 0,
            bestLapMs: msg.state.bestLapMs ? Number(msg.state.bestLapMs) : null,
          };

          const states = Array.from(room.players.values())
            .filter((p) => p.latestState)
            .map((p) => p.latestState);
          broadcastToRoom(room, { type: 'room:states', states }, clientId);
        }
      } catch {
        // Ignore malformed packets
      }
    });

    ws.on('close', () => {
      leaveCurrentRoom();
    });
  });

  // Vite dev middleware vs static production serving
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Apex Velocity GT server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
