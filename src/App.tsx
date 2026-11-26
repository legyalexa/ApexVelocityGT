import { useCallback, useEffect, useRef, useState } from 'react';
import { DesktopDownloadModal } from './components/DesktopDownloadModal';
import { GarageModal } from './components/GarageModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { PauseModal } from './components/PauseModal';
import { RaceHUD } from './components/RaceHUD';
import { RaceResultsModal } from './components/RaceResultsModal';
import { TitleScreen } from './components/TitleScreen';
import { CAR_PRESETS, computeCarSpecs, TRACKS } from './game/constants';
import { RacingEngine } from './game/RacingEngine';
import {
  loadCredits,
  loadDriverName,
  loadSavedGarage,
  saveCredits,
  saveDriverName,
  saveGarageConfig,
  submitLeaderboardEntry,
} from './services/api';
import { MultiplayerClient } from './services/multiplayer';
import {
  ActiveWeather,
  AppScreen,
  CameraMode,
  CarPresetId,
  GameMode,
  GarageConfig,
  HudTelemetry,
  MultiplayerRoom,
  RacerStanding,
  TrackId,
  UpgradeLevels,
  WeatherType,
} from './types/game';

const UNLOCKED_CARS_KEY = 'apex_velocity_unlocked_cars_v1';

function loadUnlockedCars(): CarPresetId[] {
  try {
    const raw = localStorage.getItem(UNLOCKED_CARS_KEY);
    if (!raw) return ['apex_gtr'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['apex_gtr'];
  } catch {
    return ['apex_gtr'];
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RacingEngine | null>(null);
  const mpRef = useRef<MultiplayerClient | null>(null);

  const [screen, setScreen] = useState<AppScreen>('title');
  const [driverName, setDriverName] = useState<string>(() => loadDriverName());
  const [credits, setCredits] = useState<number>(() => loadCredits());
  const [garageConfig, setGarageConfig] = useState<GarageConfig>(() => loadSavedGarage());
  const [unlockedCars, setUnlockedCars] = useState<CarPresetId[]>(() => loadUnlockedCars());

  const [selectedTrack, setSelectedTrack] = useState<TrackId>('alpine');
  const [selectedWeather, setSelectedWeather] = useState<WeatherType>('clear');
  const [selectedMode, setSelectedMode] = useState<GameMode>('race');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState<boolean>(false);
  const [contextLost, setContextLost] = useState<boolean>(false);

  const [telemetry, setTelemetry] = useState<HudTelemetry | null>(null);
  const [raceResult, setRaceResult] = useState<{
    standings: RacerStanding[];
    bestLapMs: number | null;
    totalRaceMs: number;
    creditsEarned: number;
  } | null>(null);

  // Multiplayer state
  const [mpConnected, setMpConnected] = useState(false);
  const [mpClientId, setMpClientId] = useState<string | null>(null);
  const [mpRooms, setMpRooms] = useState<MultiplayerRoom[]>([]);
  const [currentRoom, setCurrentRoom] = useState<MultiplayerRoom | null>(null);
  const [mpError, setMpError] = useState<string | null>(null);

  // Refs to keep latest state inside engine callbacks without recreating WebGL context
  const stateRef = useRef({
    screen,
    driverName,
    garageConfig,
    selectedTrack,
    selectedWeather,
    selectedMode,
  });
  stateRef.current = {
    screen,
    driverName,
    garageConfig,
    selectedTrack,
    selectedWeather,
    selectedMode,
  };

  // Mount Three.js RacingEngine once
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new RacingEngine(mountEl, {
      onTelemetry: (t) => {
        setTelemetry(t);
      },
      onPauseRequest: () => {
        setScreen((prev) => {
          if (prev === 'racing') {
            engine.setPaused(true);
            return 'paused';
          }
          if (prev === 'paused') {
            engine.setPaused(false);
            return 'racing';
          }
          return prev;
        });
      },
      onLocalStateEmit: (localState) => {
        mpRef.current?.sendPlayerState(localState);
      },
      onContextLostChange: (lost) => {
        setContextLost(lost);
      },
      onRaceFinish: (standings, bestLapMs, totalRaceMs) => {
        const cur = stateRef.current;
        const playerPos = standings.find((s) => s.isPlayer)?.position ?? 1;
        const basePurse = cur.selectedMode === 'timetrial' ? 2200 : [6500, 4200, 2800, 1800][playerPos - 1] || 1500;
        const weatherBonus = cur.selectedWeather === 'rain' || cur.selectedWeather === 'storm' ? 1200 : 0;
        const earned = basePurse + weatherBonus;

        setCredits((prev) => {
          const next = prev + earned;
          saveCredits(next);
          return next;
        });

        setRaceResult({
          standings,
          bestLapMs,
          totalRaceMs,
          creditsEarned: earned,
        });
        setScreen('results');

        if (bestLapMs && bestLapMs >= 15000) {
          const specs = computeCarSpecs(cur.garageConfig);
          const activeWeather: ActiveWeather =
            cur.selectedWeather === 'dynamic' ? 'rain' : cur.selectedWeather;
          void submitLeaderboardEntry({
            driverName: cur.driverName,
            trackId: cur.selectedTrack,
            weather: activeWeather,
            carName: CAR_PRESETS[cur.garageConfig.carPreset].name,
            performanceIndex: specs.performanceIndex,
            bestLapMs,
            totalTimeMs: totalRaceMs,
            mode: cur.selectedMode,
          });
        }
      },
    });

    engineRef.current = engine;

    const mp = new MultiplayerClient({
      onConnectionChange: (connected, clientId) => {
        setMpConnected(connected);
        setMpClientId(clientId);
      },
      onRoomsList: (rooms) => setMpRooms(rooms),
      onRoomJoined: (room) => {
        setCurrentRoom(room);
        setMpError(null);
      },
      onRoomUpdated: (room) => setCurrentRoom(room),
      onRoomLeft: () => setCurrentRoom(null),
      onRemoteStates: (states) => {
        engine.syncRemoteRacers(states);
      },
      onError: (msg) => {
        setMpError(msg);
        window.setTimeout(() => setMpError(null), 3500);
      },
      onRaceStarted: (room, gridOrder) => {
        const myId = mp.getClientId();
        const gridSlot = Math.max(0, gridOrder.indexOf(myId || ''));
        setSelectedTrack(room.trackId);
        setSelectedWeather(room.weather);
        setSelectedMode('multiplayer');
        setRaceResult(null);
        setScreen('racing');
        engine.startRaceSession({
          mode: 'multiplayer',
          trackId: room.trackId,
          weather: room.weather,
          laps: room.laps,
          driverName: stateRef.current.driverName,
          garageConfig: stateRef.current.garageConfig,
          gridOffset: gridSlot,
        });
      },
    });
    mpRef.current = mp;
    mp.connect();

    return () => {
      mp.disconnect();
      engine.dispose();
      engineRef.current = null;
      mpRef.current = null;
    };
  }, []);

  const handleStartPlay = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const trackDef = TRACKS[selectedTrack];
    setRaceResult(null);
    setScreen('racing');
    engine.startRaceSession({
      mode: selectedMode,
      trackId: selectedTrack,
      weather: selectedWeather,
      laps: trackDef.defaultLaps,
      driverName,
      garageConfig,
    });
  }, [selectedTrack, selectedMode, selectedWeather, driverName, garageConfig]);

  // Enter key starts race from Title Screen
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'title') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (e.key === 'Enter') {
        handleStartPlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, handleStartPlay]);

  const handleDriverNameChange = (name: string) => {
    setDriverName(name);
    saveDriverName(name);
  };

  const handleChangeGarageConfig = (next: GarageConfig) => {
    setGarageConfig(next);
    saveGarageConfig(next);
    engineRef.current?.updateGaragePreview(next);
  };

  const handleUnlockCar = (carId: CarPresetId, cost: number): boolean => {
    if (credits < cost) return false;
    const nextCredits = credits - cost;
    setCredits(nextCredits);
    saveCredits(nextCredits);
    const nextUnlocked = [...unlockedCars, carId];
    setUnlockedCars(nextUnlocked);
    try {
      localStorage.setItem(UNLOCKED_CARS_KEY, JSON.stringify(nextUnlocked));
    } catch {
      // Ignore
    }
    handleChangeGarageConfig({ ...garageConfig, carPreset: carId });
    return true;
  };

  const handleBuyUpgrade = (key: keyof UpgradeLevels, nextLevel: number, cost: number): boolean => {
    if (credits < cost) return false;
    const nextCredits = credits - cost;
    setCredits(nextCredits);
    saveCredits(nextCredits);
    handleChangeGarageConfig({
      ...garageConfig,
      upgrades: {
        ...garageConfig.upgrades,
        [key]: nextLevel,
      },
    });
    return true;
  };

  const handleToggleMute = () => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.audio.init();
    setMuted(engine.audio.toggleMute());
  };

  const handleCycleCamera = () => {
    const engine = engineRef.current;
    if (!engine) return;
    setCameraMode(engine.cycleCamera());
  };

  const handleExitToTitle = () => {
    mpRef.current?.leaveRoom();
    setCurrentRoom(null);
    setRaceResult(null);
    setScreen('title');
    engineRef.current?.enterTitleShowcase();
  };

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#090b10]">
      {/* Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#090b10] text-center p-6">
          <div className="max-w-md space-y-2">
            <h2 className="font-display font-bold text-xl text-white">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-400">
              Your GPU context was temporarily suspended. Reloading or restoring hardware acceleration will resume 3D rendering.
            </p>
          </div>
        </div>
      )}

      {screen === 'title' && (
        <TitleScreen
          driverName={driverName}
          onDriverNameChange={handleDriverNameChange}
          selectedTrack={selectedTrack}
          onSelectTrack={setSelectedTrack}
          selectedWeather={selectedWeather}
          onSelectWeather={setSelectedWeather}
          selectedMode={selectedMode}
          onSelectMode={setSelectedMode}
          credits={credits}
          muted={muted}
          onToggleMute={handleToggleMute}
          onStartPlay={handleStartPlay}
          onOpenGarage={() => {
            setScreen('garage');
            engineRef.current?.enterGarageMode(garageConfig);
          }}
          onOpenMultiplayer={() => {
            mpRef.current?.requestRoomList();
            setScreen('multiplayer');
          }}
          onOpenLeaderboard={() => setScreen('leaderboard')}
          onOpenDownload={() => setScreen('download')}
        />
      )}

      {(screen === 'racing' || screen === 'paused') && (
        <RaceHUD
          telemetry={telemetry}
          gameMode={selectedMode}
          cameraMode={cameraMode}
          muted={muted}
          onCycleCamera={handleCycleCamera}
          onToggleMute={handleToggleMute}
          onPause={() => {
            engineRef.current?.setPaused(true);
            setScreen('paused');
          }}
          onTouchControl={(key, pressed) => engineRef.current?.setTouchControl(key, pressed)}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          cameraMode={cameraMode}
          weather={selectedWeather}
          muted={muted}
          allowWeatherChange={selectedMode !== 'multiplayer'}
          onResume={() => {
            engineRef.current?.setPaused(false);
            setScreen('racing');
          }}
          onRestart={() => {
            handleStartPlay();
          }}
          onCycleCamera={handleCycleCamera}
          onChangeWeather={(w) => {
            setSelectedWeather(w);
            engineRef.current?.setWeatherOverride(w);
          }}
          onToggleMute={handleToggleMute}
          onExitToTitle={handleExitToTitle}
        />
      )}

      {screen === 'garage' && (
        <GarageModal
          config={garageConfig}
          credits={credits}
          unlockedCars={unlockedCars}
          onChangeConfig={handleChangeGarageConfig}
          onUnlockCar={handleUnlockCar}
          onBuyUpgrade={handleBuyUpgrade}
          onBack={() => {
            setScreen('title');
            engineRef.current?.enterTitleShowcase();
          }}
          onTestDrive={handleStartPlay}
        />
      )}

      {screen === 'multiplayer' && (
        <MultiplayerModal
          connected={mpConnected}
          clientId={mpClientId}
          driverName={driverName}
          rooms={mpRooms}
          currentRoom={currentRoom}
          errorMsg={mpError}
          onRefreshRooms={() => mpRef.current?.requestRoomList()}
          onCreateRoom={(roomName, trackId, weather, laps) =>
            mpRef.current?.createRoom(roomName, driverName, trackId, weather, laps, garageConfig)
          }
          onJoinRoom={(roomId) => mpRef.current?.joinRoom(roomId, driverName, garageConfig)}
          onLeaveRoom={() => mpRef.current?.leaveRoom()}
          onToggleReady={(ready) => mpRef.current?.setReady(ready, garageConfig)}
          onStartRace={() => mpRef.current?.startRace()}
          onClose={() => setScreen('title')}
        />
      )}

      {screen === 'leaderboard' && (
        <LeaderboardModal initialTrack={selectedTrack} onClose={() => setScreen('title')} />
      )}

      {screen === 'download' && <DesktopDownloadModal onClose={() => setScreen('title')} />}

      {screen === 'results' && raceResult && (
        <RaceResultsModal
          standings={raceResult.standings}
          bestLapMs={raceResult.bestLapMs}
          totalRaceMs={raceResult.totalRaceMs}
          creditsEarned={raceResult.creditsEarned}
          onRestart={handleStartPlay}
          onOpenLeaderboard={() => setScreen('leaderboard')}
          onExitToTitle={handleExitToTitle}
        />
      )}
    </div>
  );
}
