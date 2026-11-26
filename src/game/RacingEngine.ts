import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import {
  AI_RIVALS,
  CAR_PRESETS,
  computeCarSpecs,
  DEFAULT_GARAGE_CONFIG,
  WEATHER_PROFILES,
} from './constants';
import { RacingAudioEngine } from './audio';
import { applyGarageConfigToRig, buildCarMesh, CarMeshRig, updateCarRigDynamicState } from './carModel';
import {
  computeAIInput,
  createInitialCarState,
  DriverInput,
  resolveCarToCarCollisions,
  stepCarPhysics,
} from './physics';
import { BuiltTrack, buildTrackEnvironment } from './tracks';
import { WeatherSystem } from './weather';
import {
  CameraMode,
  CarPhysicsState,
  GameMode,
  GarageConfig,
  HudTelemetry,
  RacerStanding,
  RemoteRacerState,
  TrackId,
  WeatherType,
} from '../types/game';

export type EngineSceneMode = 'title' | 'garage' | 'play';

export interface RaceSessionConfig {
  mode: GameMode;
  trackId: TrackId;
  weather: WeatherType;
  laps: number;
  driverName: string;
  garageConfig: GarageConfig;
  gridOffset?: number;
}

export interface EngineCallbacks {
  onTelemetry: (telemetry: HudTelemetry) => void;
  onRaceFinish: (standings: RacerStanding[], bestLapMs: number | null, totalRaceMs: number) => void;
  onPauseRequest: () => void;
  onLocalStateEmit?: (state: {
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
  }) => void;
  onContextLostChange?: (lost: boolean) => void;
}

const _camTarget = new THREE.Vector3();
const _camDesiredPos = new THREE.Vector3();
const _lookAtPt = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class RacingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private maxAnisotropy: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private garageSoftboxes: THREE.RectAreaLight[] = [];
  private garageGroup: THREE.Group;

  private weatherSystem: WeatherSystem;
  public audio: RacingAudioEngine;

  private track: BuiltTrack | null = null;
  private currentTrackId: TrackId = 'alpine';
  private configuredWeather: WeatherType = 'clear';
  private sceneMode: EngineSceneMode = 'title';
  private gameMode: GameMode = 'race';
  private totalLaps = 3;
  private paused = false;
  private cameraMode: CameraMode = 'chase';

  private garageConfig: GarageConfig = DEFAULT_GARAGE_CONFIG;
  private playerCarState: CarPhysicsState | null = null;
  private playerRig: CarMeshRig | null = null;
  private aiCars: Array<{ state: CarPhysicsState; rig: CarMeshRig; trackIdx: number }> = [];
  private remoteRacers = new Map<
    string,
    { rig: CarMeshRig; target: RemoteRacerState; curX: number; curY: number; curZ: number; curHeading: number; wheelSpin: number }
  >();

  private playerTrackIdx = 0;
  private countdownTimer = -1;
  private lastCountdownBeep = 99;
  private raceElapsedMs = 0;
  private raceEnded = false;
  private hitstopTimer = 0;
  private shakeIntensity = 0;
  private currentFov = 62;
  private cameraRoll = 0;

  // Title & Garage Orbit camera state
  private orbitYaw = 0.65;
  private orbitPitch = 0.24;
  private orbitDist = 6.8;
  private isDraggingOrbit = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private heldKeys = new Set<string>();
  private touchControls = { left: false, right: false, gas: false, brake: false, boost: false, drift: false };

  private callbacks: EngineCallbacks;
  private frameId = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  private mpEmitAccum = 0;
  private disposed = false;

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();
    this.audio = new RacingAudioEngine();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.maxAnisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy() || 1);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1222);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 950);

    // Studio Environment Reflection Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(0xbfdbfe, 0x334155, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff4e0, 2.0);
    this.sunLight.position.set(45, 70, 35);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 160;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.65);
    this.rimLight.position.set(-40, 25, -45);
    this.scene.add(this.rimLight);

    // Garage Showroom Plinth Group
    this.garageGroup = this.buildGarageShowroom();
    this.garageGroup.visible = false;
    this.scene.add(this.garageGroup);

    // Weather & Particle System
    this.weatherSystem = new WeatherSystem(this.scene, () => this.audio.playThunder());

    // Initial Track & Title Showcase Car
    this.loadTrack('alpine');
    this.rebuildPlayerCar(DEFAULT_GARAGE_CONFIG);
    this.enterTitleShowcase();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTime = performance.now();
    this.tick();
  }

  private buildGarageShowroom(): THREE.Group {
    const g = new THREE.Group();
    const plinthGeo = new THREE.CylinderGeometry(4.4, 4.7, 0.36, 48);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      metalness: 0.78,
      roughness: 0.24,
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.18;
    plinth.receiveShadow = true;
    g.add(plinth);

    const ringGeo = new THREE.RingGeometry(4.25, 4.45, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.015;
    g.add(ring);

    const floorGeo = new THREE.CircleGeometry(24, 48);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x090d16,
      metalness: 0.45,
      roughness: 0.32,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.36;
    floor.receiveShadow = true;
    g.add(floor);

    if (!this.isSoftwareGl) {
      RectAreaLightUniformsLib.init();
      const soft1 = new THREE.RectAreaLight(0xffffff, 4.2, 6, 2.2);
      soft1.position.set(0, 4.8, 2.5);
      soft1.lookAt(0, 0.5, 0);
      g.add(soft1);

      const soft2 = new THREE.RectAreaLight(0x93c5fd, 3.0, 5, 2.0);
      soft2.position.set(-4.5, 3.2, -3.5);
      soft2.lookAt(0, 0.5, 0);
      g.add(soft2);

      this.garageSoftboxes.push(soft1, soft2);
    }

    return g;
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLostChange?.(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLostChange?.(false);
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    const code = e.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code) && this.sceneMode === 'play') {
      e.preventDefault();
    }

    if (!this.heldKeys.has(code)) {
      if (code === 'Escape' && this.sceneMode === 'play') {
        this.callbacks.onPauseRequest();
      } else if (code === 'KeyC' && this.sceneMode === 'play') {
        this.cycleCamera();
      } else if (code === 'KeyM') {
        this.audio.toggleMute();
      } else if (code === 'KeyR' && this.sceneMode === 'play' && !this.paused) {
        this.resetPlayerToTrack();
      }
    }

    this.heldKeys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleBlur = (): void => {
    this.heldKeys.clear();
    this.touchControls = { left: false, right: false, gas: false, brake: false, boost: false, drift: false };
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.sceneMode !== 'garage' && this.sceneMode !== 'title') return;
    this.isDraggingOrbit = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDraggingOrbit) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.orbitYaw -= dx * 0.008;
    this.orbitPitch = Math.max(0.08, Math.min(0.75, this.orbitPitch + dy * 0.006));
  };

  private handlePointerUp = (): void => {
    this.isDraggingOrbit = false;
  };

  public setTouchControl(key: keyof typeof this.touchControls, pressed: boolean): void {
    this.touchControls[key] = pressed;
  }

  public cycleCamera(): CameraMode {
    const order: CameraMode[] = ['chase', 'hood', 'helicopter'];
    const next = order[(order.indexOf(this.cameraMode) + 1) % order.length];
    this.cameraMode = next;
    return next;
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.heldKeys.clear();
      this.audio.updateTelemetry(false, 1100, 1, false, 0, false, 0);
    }
  }

  public setWeatherOverride(weather: WeatherType): void {
    this.configuredWeather = weather;
    this.weatherSystem.setMode(weather);
  }

  private loadTrack(trackId: TrackId): void {
    if (this.track && this.currentTrackId === trackId) return;
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
      this.track = null;
    }
    this.currentTrackId = trackId;
    this.track = buildTrackEnvironment(trackId, this.maxAnisotropy, this.isSoftwareGl);
    this.scene.add(this.track.group);
  }

  private clearOpponents(): void {
    for (const ai of this.aiCars) {
      this.scene.remove(ai.rig.root);
      ai.rig.dispose();
    }
    this.aiCars = [];

    for (const remote of this.remoteRacers.values()) {
      this.scene.remove(remote.rig.root);
      remote.rig.dispose();
    }
    this.remoteRacers.clear();
  }

  private rebuildPlayerCar(config: GarageConfig): void {
    const prevPreset = this.garageConfig.carPreset;
    this.garageConfig = config;

    if (this.playerRig && prevPreset === config.carPreset) {
      applyGarageConfigToRig(this.playerRig, config, this.isSoftwareGl);
      return;
    }

    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    this.playerRig = buildCarMesh(config, this.maxAnisotropy, true, this.isSoftwareGl);
    this.scene.add(this.playerRig.root);
  }

  public updateGaragePreview(config: GarageConfig): void {
    this.rebuildPlayerCar(config);
  }

  public enterTitleShowcase(): void {
    this.sceneMode = 'title';
    this.paused = false;
    this.clearOpponents();
    this.garageGroup.visible = false;
    this.loadTrack(this.currentTrackId);
    if (this.track) this.track.group.visible = true;
    this.configuredWeather = 'clear';
    this.weatherSystem.setMode('clear');

    if (this.playerRig && this.track) {
      const sample = this.track.getSampleAtT(0.04);
      this.playerRig.root.position.copy(sample.point);
      this.playerRig.root.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0);
      this.playerRig.root.visible = true;
      updateCarRigDynamicState(this.playerRig, 0.14, 0, 0, 0, false, false, true);
    }
    this.audio.updateTelemetry(false, 1100, 1, false, 0, false, 0);
  }

  public enterGarageMode(config: GarageConfig): void {
    this.sceneMode = 'garage';
    this.paused = false;
    this.clearOpponents();
    if (this.track) this.track.group.visible = false;
    this.garageGroup.visible = true;
    this.garageGroup.position.set(0, 0, 0);

    this.configuredWeather = 'clear';
    this.weatherSystem.setMode('clear');
    this.scene.background = new THREE.Color(0x0b0f19);
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = 0.008;
      this.scene.fog.color.set(0x0b0f19);
    }

    this.rebuildPlayerCar(config);
    if (this.playerRig) {
      this.playerRig.root.position.set(0, 0, 0);
      this.playerRig.root.rotation.set(0, 0.35, 0);
      this.playerRig.root.visible = true;
      updateCarRigDynamicState(this.playerRig, 0.22, 0, 0, 0, false, false, true);
    }
    this.orbitYaw = 0.68;
    this.orbitPitch = 0.22;
    this.orbitDist = 6.6;
    this.audio.updateTelemetry(false, 1100, 1, false, 0, false, 0);
  }

  public startRaceSession(session: RaceSessionConfig): void {
    this.audio.init();
    this.sceneMode = 'play';
    this.gameMode = session.mode;
    this.totalLaps = session.laps;
    this.paused = false;
    this.raceEnded = false;
    this.raceElapsedMs = 0;
    this.hitstopTimer = 0;
    this.shakeIntensity = 0;

    this.garageGroup.visible = false;
    this.loadTrack(session.trackId);
    if (!this.track) return;
    this.track.group.visible = true;

    this.configuredWeather = session.weather;
    this.weatherSystem.setMode(session.weather);

    this.clearOpponents();
    this.rebuildPlayerCar(session.garageConfig);

    const gridIdx = session.gridOffset ?? (session.mode === 'race' ? 3 : 0);
    this.playerCarState = createInitialCarState(
      'player',
      session.driverName || 'You',
      true,
      false,
      this.track,
      gridIdx
    );
    this.playerTrackIdx = Math.floor(this.playerCarState.splineT * this.track.samples);

    if (this.playerRig) {
      this.playerRig.root.position.set(this.playerCarState.x, this.playerCarState.y, this.playerCarState.z);
      this.playerRig.root.rotation.set(0, this.playerCarState.heading, 0);
    }

    // Spawn AI Rivals in single-player Race mode
    if (session.mode === 'race') {
      AI_RIVALS.forEach((rival, idx) => {
        const aiState = createInitialCarState(
          `ai_${idx}`,
          rival.name,
          false,
          true,
          this.track!,
          idx,
          rival.lane,
          rival.skill
        );
        const aiConfig: GarageConfig = {
          carPreset: idx === 0 ? 'stradale_v10' : idx === 1 ? 'hyperion_gt' : 'cyclone_rs',
          paintColor: rival.color,
          accentColor: '#f8fafc',
          paintFinish: 'metallic',
          rimColor: '#cbd5e1',
          upgrades: { engine: 2, tires: 2, suspension: 1, aero: 2, nitro: 1 },
        };
        const aiRig = buildCarMesh(aiConfig, this.maxAnisotropy, false, this.isSoftwareGl);
        aiRig.root.position.set(aiState.x, aiState.y, aiState.z);
        aiRig.root.rotation.set(0, aiState.heading, 0);
        this.scene.add(aiRig.root);
        this.aiCars.push({
          state: aiState,
          rig: aiRig,
          trackIdx: Math.floor(aiState.splineT * this.track!.samples),
        });
      });
    }

    // Free roam skips countdown; competitive modes run 3..2..1..GO
    if (session.mode === 'freeroam') {
      this.countdownTimer = -1;
      this.updateStartLights(-1);
    } else {
      this.countdownTimer = 3.2;
      this.lastCountdownBeep = 99;
    }

    // Snap camera immediately behind player car at session start
    const sinH = Math.sin(this.playerCarState.heading);
    const cosH = Math.cos(this.playerCarState.heading);
    this.camera.position.set(
      this.playerCarState.x - sinH * 8.5,
      this.playerCarState.y + 3.6,
      this.playerCarState.z - cosH * 8.5
    );
    this.camera.lookAt(this.playerCarState.x, this.playerCarState.y + 1.0, this.playerCarState.z);
  }

  public syncRemoteRacers(remotes: RemoteRacerState[]): void {
    if (this.sceneMode !== 'play' || this.gameMode !== 'multiplayer') return;
    const seen = new Set<string>();

    for (const r of remotes) {
      seen.add(r.id);
      const existing = this.remoteRacers.get(r.id);
      if (existing) {
        existing.target = r;
      } else {
        const rig = buildCarMesh(r.carConfig, this.maxAnisotropy, false, this.isSoftwareGl);
        rig.root.position.set(r.x, r.y, r.z);
        rig.root.rotation.set(0, r.heading, 0);
        this.scene.add(rig.root);
        this.remoteRacers.set(r.id, {
          rig,
          target: r,
          curX: r.x,
          curY: r.y,
          curZ: r.z,
          curHeading: r.heading,
          wheelSpin: 0,
        });
      }
    }

    for (const [id, entry] of this.remoteRacers.entries()) {
      if (!seen.has(id)) {
        this.scene.remove(entry.rig.root);
        entry.rig.dispose();
        this.remoteRacers.delete(id);
      }
    }
  }

  public resetPlayerToTrack(): void {
    if (!this.playerCarState || !this.track) return;
    const sample = this.track.getSampleAtT(this.playerCarState.splineT);
    this.playerCarState.x = sample.point.x;
    this.playerCarState.y = sample.point.y;
    this.playerCarState.z = sample.point.z;
    this.playerCarState.heading = Math.atan2(sample.tangent.x, sample.tangent.z);
    this.playerCarState.vx = 0;
    this.playerCarState.vz = 0;
    this.playerCarState.angularVelocity = 0;
  }

  private getPlayerInput(): DriverInput {
    const k = this.heldKeys;
    const t = this.touchControls;
    const throttle = k.has('KeyW') || k.has('ArrowUp') || t.gas ? 1 : 0;
    const brake = k.has('KeyS') || k.has('ArrowDown') || t.brake ? 1 : 0;
    let steer = 0;
    if (k.has('KeyA') || k.has('ArrowLeft') || t.left) steer += 1;
    if (k.has('KeyD') || k.has('ArrowRight') || t.right) steer -= 1;
    const handbrake = k.has('Space') || t.drift;
    const boost = k.has('ShiftLeft') || k.has('ShiftRight') || k.has('KeyN') || t.boost;
    return { throttle, brake, steer, handbrake, boost };
  }

  private updateStartLights(countdownVal: number): void {
    if (!this.track) return;
    const mats = this.track.startLightMats;
    if (countdownVal > 2) {
      mats[0].emissive.setHex(0xef4444);
      mats[0].emissiveIntensity = 3;
      mats[1].emissiveIntensity = 0;
      mats[2].emissiveIntensity = 0;
    } else if (countdownVal > 1) {
      mats[0].emissive.setHex(0xef4444);
      mats[0].emissiveIntensity = 3;
      mats[1].emissive.setHex(0xef4444);
      mats[1].emissiveIntensity = 3;
      mats[2].emissiveIntensity = 0;
    } else if (countdownVal > 0) {
      mats.forEach((m) => {
        m.emissive.setHex(0xf59e0b);
        m.emissiveIntensity = 3;
      });
    } else {
      mats.forEach((m) => {
        m.emissive.setHex(0x10b981);
        m.emissiveIntensity = countdownVal > -1.5 ? 3.5 : 0.4;
      });
    }
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

    if (this.sceneMode === 'title') {
      this.stepTitleShowcase(dt);
    } else if (this.sceneMode === 'garage') {
      this.stepGarageShowcase(dt);
    } else if (this.sceneMode === 'play') {
      this.stepGameplay(dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepTitleShowcase(dt: number): void {
    if (!this.isDraggingOrbit) {
      this.orbitYaw += dt * 0.16;
    }
    if (this.playerRig && this.track) {
      const target = this.playerRig.root.position;
      this.camera.position.set(
        target.x + Math.sin(this.orbitYaw) * 7.6,
        target.y + 2.35,
        target.z + Math.cos(this.orbitYaw) * 7.6
      );
      this.camera.lookAt(target.x, target.y + 0.72, target.z);
      this.weatherSystem.update(
        dt,
        'clear',
        this.currentTrackId,
        this.scene,
        this.sunLight,
        this.hemiLight,
        this.track.roadMaterial,
        this.camera.position
      );
      this.sunLight.position.set(target.x + 35, target.y + 55, target.z + 25);
      this.sunLight.target.position.copy(target);
    }
  }

  private stepGarageShowcase(dt: number): void {
    if (!this.isDraggingOrbit) {
      this.orbitYaw += dt * 0.24;
    }
    if (this.playerRig) {
      const cx = Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      const cy = 0.8 + Math.sin(this.orbitPitch) * this.orbitDist;
      const cz = Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * this.orbitDist;
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(0, 0.65, 0);
      this.sunLight.position.set(10, 18, 12);
      this.sunLight.target.position.set(0, 0.5, 0);
      this.sunLight.intensity = 1.6;
      this.hemiLight.intensity = 0.9;
    }
  }

  private stepGameplay(dt: number): void {
    if (!this.track || !this.playerCarState || !this.playerRig) return;

    const weatherRes = this.weatherSystem.update(
      dt,
      this.configuredWeather,
      this.currentTrackId,
      this.scene,
      this.sunLight,
      this.hemiLight,
      this.track.roadMaterial,
      this.camera.position
    );

    if (this.paused) return;

    // Brief 45ms simulation hitstop on heavy wall/car collision
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
      this.updatePlayCamera(dt);
      return;
    }

    // Countdown handling
    let countdownInt = -1;
    if (this.countdownTimer > 0) {
      this.countdownTimer -= dt;
      countdownInt = Math.ceil(this.countdownTimer);
      this.updateStartLights(this.countdownTimer);
      if (countdownInt !== this.lastCountdownBeep && countdownInt >= 1 && countdownInt <= 3) {
        this.lastCountdownBeep = countdownInt;
        this.audio.playCountdownBeep(false);
      }
      if (this.countdownTimer <= 0) {
        this.countdownTimer = -0.01;
        this.audio.playCountdownBeep(true);
        this.updateStartLights(0);
      }
    } else {
      this.raceElapsedMs += dt * 1000;
      if (this.countdownTimer > -1.5) {
        this.countdownTimer -= dt;
        this.updateStartLights(this.countdownTimer);
      }
    }

    const canDrive = this.countdownTimer <= 0;
    const isFreeRoam = this.gameMode === 'freeroam';
    const playerSpecs = computeCarSpecs(this.garageConfig);
    const input = canDrive ? this.getPlayerInput() : { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };

    // Run 2 physics substeps for sharp high-speed stability
    const subSteps = 2;
    const subDt = dt / subSteps;
    let totalImpact = 0;

    for (let s = 0; s < subSteps; s++) {
      const pStep = stepCarPhysics(
        this.playerCarState,
        input,
        playerSpecs,
        this.track,
        this.weatherSystem.currentWeather,
        subDt,
        this.raceElapsedMs,
        this.totalLaps,
        isFreeRoam,
        this.playerTrackIdx
      );
      this.playerTrackIdx = pStep.projection.index;
      totalImpact = Math.max(totalImpact, pStep.result.wallImpact);

      for (const ai of this.aiCars) {
        const aiInput = canDrive
          ? computeAIInput(ai.state, this.track, this.weatherSystem.currentWeather)
          : { throttle: 0, brake: 0, steer: 0, handbrake: false, boost: false };
        const aiSpecs = computeCarSpecs({
          ...DEFAULT_GARAGE_CONFIG,
          upgrades: { engine: 2, tires: 2, suspension: 1, aero: 2, nitro: 1 },
        });
        const aiStep = stepCarPhysics(
          ai.state,
          aiInput,
          aiSpecs,
          this.track,
          this.weatherSystem.currentWeather,
          subDt,
          this.raceElapsedMs,
          this.totalLaps,
          false,
          ai.trackIdx
        );
        ai.trackIdx = aiStep.projection.index;
      }

      if (this.aiCars.length > 0) {
        const allCars = [this.playerCarState, ...this.aiCars.map((a) => a.state)];
        const carImpact = resolveCarToCarCollisions(allCars);
        totalImpact = Math.max(totalImpact, carImpact);
      }
    }

    // Impact feedback (audio, camera shake, hitstop, sparks)
    if (totalImpact > 0.14) {
      this.shakeIntensity = Math.min(0.95, this.shakeIntensity + totalImpact * 0.75);
      this.audio.playCollision(totalImpact);
      this.weatherSystem.emitSparks(this.playerCarState.x, this.playerCarState.y, this.playerCarState.z, 12);
      if (totalImpact > 0.48) {
        this.hitstopTimer = 0.045;
      }
    }

    // Tire smoke / wet spray particles
    if (this.playerCarState.isDrifting || (weatherRes.rainIntensity > 0.3 && this.playerCarState.speedMs > 18)) {
      const sinH = Math.sin(this.playerCarState.heading);
      const cosH = Math.cos(this.playerCarState.heading);
      const rearX = this.playerCarState.x - sinH * 1.7;
      const rearZ = this.playerCarState.z - cosH * 1.7;
      const isWet = weatherRes.rainIntensity > 0.3;
      this.weatherSystem.emitParticle(
        rearX + (Math.random() - 0.5) * 1.1,
        this.playerCarState.y + 0.25,
        rearZ + (Math.random() - 0.5) * 1.1,
        (Math.random() - 0.5) * 2.5,
        1.1 + Math.random() * 1.5,
        (Math.random() - 0.5) * 2.5,
        isWet ? 0.78 : 0.9,
        isWet ? 0.86 : 0.9,
        isWet ? 0.96 : 0.9,
        isWet ? 0.35 : 0.65
      );
    }

    // Sync player 3D car rig
    this.playerRig.root.position.set(this.playerCarState.x, this.playerCarState.y, this.playerCarState.z);
    this.playerRig.root.rotation.set(0, this.playerCarState.heading, 0);
    updateCarRigDynamicState(
      this.playerRig,
      this.playerCarState.steerAngle,
      this.playerCarState.wheelSpin,
      this.playerCarState.bodyPitch,
      this.playerCarState.bodyRoll,
      this.playerCarState.isBraking,
      this.playerCarState.isBoosting,
      weatherRes.headlightsOn
    );

    // Sync AI rigs
    for (const ai of this.aiCars) {
      ai.rig.root.position.set(ai.state.x, ai.state.y, ai.state.z);
      ai.rig.root.rotation.set(0, ai.state.heading, 0);
      updateCarRigDynamicState(
        ai.rig,
        ai.state.steerAngle,
        ai.state.wheelSpin,
        ai.state.bodyPitch,
        ai.state.bodyRoll,
        ai.state.isBraking,
        ai.state.isBoosting,
        weatherRes.headlightsOn
      );
    }

    // Interpolate Remote Multiplayer Racers
    const remoteLerp = 1 - Math.exp(-14 * dt);
    for (const remote of this.remoteRacers.values()) {
      const t = remote.target;
      remote.curX += (t.x - remote.curX) * remoteLerp;
      remote.curY += (t.y - remote.curY) * remoteLerp;
      remote.curZ += (t.z - remote.curZ) * remoteLerp;
      let diffH = t.heading - remote.curHeading;
      while (diffH > Math.PI) diffH -= Math.PI * 2;
      while (diffH < -Math.PI) diffH += Math.PI * 2;
      remote.curHeading += diffH * remoteLerp;
      remote.wheelSpin += (t.speedMs / 0.36) * dt;

      remote.rig.root.position.set(remote.curX, remote.curY, remote.curZ);
      remote.rig.root.rotation.set(0, remote.curHeading, 0);
      updateCarRigDynamicState(
        remote.rig,
        t.steerAngle,
        remote.wheelSpin,
        0,
        0,
        t.isBraking,
        t.isBoosting,
        weatherRes.headlightsOn
      );
    }

    // Keep shadow camera tightly centered around player car
    this.sunLight.position.set(
      this.playerCarState.x + 35,
      this.playerCarState.y + 58,
      this.playerCarState.z + 28
    );
    this.sunLight.target.position.set(this.playerCarState.x, this.playerCarState.y, this.playerCarState.z);

    // Update Camera & Audio
    this.updatePlayCamera(dt);
    this.audio.updateTelemetry(
      true,
      this.playerCarState.rpm,
      this.playerCarState.gear,
      input.throttle > 0.1,
      this.playerCarState.driftIntensity,
      this.playerCarState.isBoosting,
      weatherRes.rainIntensity
    );

    // Compute live standings
    const standings = this.computeStandings();
    const playerStanding = standings.find((s) => s.isPlayer);

    // Emit Multiplayer state at 20Hz
    if (this.gameMode === 'multiplayer' && this.callbacks.onLocalStateEmit) {
      this.mpEmitAccum += dt;
      if (this.mpEmitAccum >= 0.05) {
        this.mpEmitAccum = 0;
        const p = this.playerCarState;
        this.callbacks.onLocalStateEmit({
          x: p.x,
          y: p.y,
          z: p.z,
          heading: p.heading,
          speedMs: p.speedMs,
          steerAngle: p.steerAngle,
          isBraking: p.isBraking,
          isBoosting: p.isBoosting,
          isDrifting: p.isDrifting,
          lap: p.lap,
          splineT: p.splineT,
          totalProgress: p.totalProgress,
          finished: p.finished,
          totalRaceMs: p.totalRaceMs,
          bestLapMs: p.bestLapMs,
        });
      }
    }

    // Check race completion
    if (!isFreeRoam && this.playerCarState.finished && !this.raceEnded) {
      this.raceEnded = true;
      this.audio.updateTelemetry(false, 1100, 1, false, 0, false, weatherRes.rainIntensity);
      this.callbacks.onRaceFinish(
        standings,
        this.playerCarState.bestLapMs,
        this.playerCarState.totalRaceMs
      );
    }

    // Emit throttled HUD telemetry (~20Hz)
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.05) {
      this.hudEmitAccum = 0;
      const p = this.playerCarState;
      const wProf = WEATHER_PROFILES[this.weatherSystem.currentWeather];
      const dots = [
        { id: 'player', x: p.x, z: p.z, isPlayer: true, color: this.garageConfig.paintColor },
        ...this.aiCars.map((a) => ({ id: a.state.id, x: a.state.x, z: a.state.z, isPlayer: false, color: '#94a3b8' })),
        ...Array.from(this.remoteRacers.values()).map((r) => ({
          id: r.target.id,
          x: r.curX,
          z: r.curZ,
          isPlayer: false,
          color: r.target.carConfig.paintColor,
        })),
      ];

      this.callbacks.onTelemetry({
        speedKmh: Math.round(p.speedMs * 3.6),
        rpm: Math.round(p.rpm),
        gear: p.gear,
        nitro: Math.round((p.nitro / playerSpecs.nitroCapacity) * 100),
        isBoosting: p.isBoosting,
        isDrifting: p.isDrifting,
        offTrack: p.offTrack,
        lap: Math.min(p.lap, this.totalLaps),
        totalLaps: this.totalLaps,
        position: playerStanding?.position ?? 1,
        totalRacers: standings.length,
        currentLapMs: p.currentLapMs,
        bestLapMs: p.bestLapMs,
        totalRaceMs: p.totalRaceMs,
        countdownValue: this.countdownTimer > 0 ? Math.ceil(this.countdownTimer) : this.countdownTimer > -0.7 ? 0 : -1,
        activeWeather: this.weatherSystem.currentWeather,
        weatherLabel: wProf.label,
        gripPercent: Math.round(wProf.gripMultiplier * 100),
        standings,
        minimapPoints: this.track.minimapPoints,
        racerDots: dots,
      });
    }
  }

  private computeStandings(): RacerStanding[] {
    const p = this.playerCarState!;
    const list: Array<{
      id: string;
      name: string;
      isPlayer: boolean;
      lap: number;
      progress: number;
      bestLapMs: number | null;
      totalRaceMs: number;
      finished: boolean;
      color: string;
    }> = [
      {
        id: p.id,
        name: p.name,
        isPlayer: true,
        lap: p.lap,
        progress: p.totalProgress,
        bestLapMs: p.bestLapMs,
        totalRaceMs: p.totalRaceMs,
        finished: p.finished,
        color: this.garageConfig.paintColor,
      },
    ];

    for (const ai of this.aiCars) {
      list.push({
        id: ai.state.id,
        name: ai.state.name,
        isPlayer: false,
        lap: ai.state.lap,
        progress: ai.state.totalProgress,
        bestLapMs: ai.state.bestLapMs,
        totalRaceMs: ai.state.totalRaceMs,
        finished: ai.state.finished,
        color: '#f59e0b',
      });
    }

    for (const remote of this.remoteRacers.values()) {
      const t = remote.target;
      list.push({
        id: t.id,
        name: t.name,
        isPlayer: false,
        lap: t.lap,
        progress: t.totalProgress,
        bestLapMs: t.bestLapMs,
        totalRaceMs: t.totalRaceMs,
        finished: t.finished,
        color: t.carConfig.paintColor,
      });
    }

    list.sort((a, b) => {
      if (a.finished && b.finished) return a.totalRaceMs - b.totalRaceMs;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });

    const leaderProgress = list[0]?.progress ?? 0;
    return list.map((item, idx) => ({
      id: item.id,
      name: item.name,
      isPlayer: item.isPlayer,
      position: idx + 1,
      lap: item.lap,
      bestLapMs: item.bestLapMs,
      totalRaceMs: item.totalRaceMs,
      finished: item.finished,
      gapSeconds: idx === 0 ? 0 : Math.max(0, (leaderProgress - item.progress) * 28),
      color: item.color,
    }));
  }

  private updatePlayCamera(dt: number): void {
    const car = this.playerCarState!;
    const sinH = Math.sin(car.heading);
    const cosH = Math.cos(car.heading);

    // Speed-based dynamic FOV widening
    const targetFov = 60 + Math.min(18, (car.speedMs / 85) * 16) + (car.isBoosting ? 5 : 0);
    this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 6, dt);
    if (Math.abs(this.camera.fov - this.currentFov) > 0.05) {
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    // Decaying impact camera shake
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
    const shakeX = (Math.random() - 0.5) * this.shakeIntensity * 0.65;
    const shakeY = (Math.random() - 0.5) * this.shakeIntensity * 0.45;

    if (this.cameraMode === 'hood') {
      _camDesiredPos.set(car.x + sinH * 0.55 + shakeX, car.y + 1.28 + shakeY, car.z + cosH * 0.55);
      _lookAtPt.set(car.x + sinH * 28, car.y + 1.05, car.z + cosH * 28);
      this.camera.position.lerp(_camDesiredPos, 1 - Math.exp(-24 * dt));
      this.camera.lookAt(_lookAtPt);
    } else if (this.cameraMode === 'helicopter') {
      _camDesiredPos.set(car.x - sinH * 14 + shakeX, car.y + 14.5 + shakeY, car.z - cosH * 14);
      _lookAtPt.set(car.x + sinH * 8, car.y + 0.5, car.z + cosH * 8);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesiredPos.x, 5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesiredPos.y, 5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesiredPos.z, 5, dt);
      this.camera.lookAt(_lookAtPt);
    } else {
      // Chase cam with smooth damping + subtle turn roll
      const followDist = 7.4 + Math.min(2.0, car.speedMs * 0.025);
      _camDesiredPos.set(
        car.x - sinH * followDist + shakeX,
        car.y + 2.75 + shakeY,
        car.z - cosH * followDist
      );
      _camTarget.set(car.x + sinH * 6.5, car.y + 1.05, car.z + cosH * 6.5);

      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camDesiredPos.x, 8.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camDesiredPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camDesiredPos.z, 8.5, dt);
      this.camera.lookAt(_camTarget);

      const targetRoll = -car.steerAngle * Math.min(1, car.speedMs / 35) * 0.045;
      this.cameraRoll = THREE.MathUtils.damp(this.cameraRoll, targetRoll, 7, dt);
      this.camera.rotation.z += this.cameraRoll;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.clearOpponents();
    if (this.playerRig) {
      this.scene.remove(this.playerRig.root);
      this.playerRig.dispose();
    }
    if (this.track) {
      this.scene.remove(this.track.group);
      this.track.dispose();
    }
    this.weatherSystem.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
