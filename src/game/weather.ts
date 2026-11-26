import * as THREE from 'three';
import { WEATHER_PROFILES } from './constants';
import { createSoftParticleTexture } from './textures';
import { ActiveWeather, TrackId, WeatherType } from '../types/game';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  r: number;
  g: number;
  b: number;
}

export class WeatherSystem {
  private rainLines: THREE.LineSegments;
  private rainPositions: Float32Array;
  private rainMat: THREE.LineBasicMaterial;
  private readonly rainCount = 900;

  private particlePoints: THREE.Points;
  private particlePos: Float32Array;
  private particleCol: Float32Array;
  private particleMat: THREE.PointsMaterial;
  private particleTex: THREE.CanvasTexture;
  private slots: ParticleSlot[] = [];
  private readonly maxParticles = 240;
  private nextSlot = 0;

  public currentWeather: ActiveWeather = 'clear';
  private dynamicTimer = 0;
  private lightningTimer = 7;
  private lightningFlash = 0;
  private currentFogDensity = 0.0012;
  private currentRainIntensity = 0;
  private thunderCallback?: () => void;

  private readonly weatherSequence: ActiveWeather[] = ['clear', 'fog', 'rain', 'storm'];

  constructor(scene: THREE.Scene, onThunder?: () => void) {
    this.thunderCallback = onThunder;

    // 1. Pooled 3D Rain Streaks
    this.rainPositions = new Float32Array(this.rainCount * 6);
    for (let i = 0; i < this.rainCount; i++) {
      const rx = (Math.random() - 0.5) * 90;
      const ry = Math.random() * 34;
      const rz = (Math.random() - 0.5) * 90;
      const i6 = i * 6;
      this.rainPositions[i6] = rx;
      this.rainPositions[i6 + 1] = ry;
      this.rainPositions[i6 + 2] = rz;
      this.rainPositions[i6 + 3] = rx - 0.25;
      this.rainPositions[i6 + 4] = ry - 1.35;
      this.rainPositions[i6 + 5] = rz - 0.2;
    }
    const rainGeo = new THREE.BufferGeometry();
    rainGeo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    this.rainMat = new THREE.LineBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    this.rainLines = new THREE.LineSegments(rainGeo, this.rainMat);
    this.rainLines.frustumCulled = false;
    this.rainLines.visible = false;
    scene.add(this.rainLines);

    // 2. Pooled Drift Smoke / Tire Water Spray / Spark Particles
    this.particlePos = new Float32Array(this.maxParticles * 3);
    this.particleCol = new Float32Array(this.maxParticles * 3);
    for (let i = 0; i < this.maxParticles; i++) {
      this.slots.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        r: 1,
        g: 1,
        b: 1,
      });
      this.particlePos[i * 3 + 1] = -999;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.particlePos, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(this.particleCol, 3));
    this.particleTex = createSoftParticleTexture();
    this.particleMat = new THREE.PointsMaterial({
      size: 1.15,
      map: this.particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      sizeAttenuation: true,
    });
    this.particlePoints = new THREE.Points(pGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    scene.add(this.particlePoints);
  }

  public setMode(mode: WeatherType): void {
    if (mode === 'dynamic') {
      this.currentWeather = 'clear';
      this.dynamicTimer = 0;
    } else {
      this.currentWeather = mode;
    }
  }

  public emitParticle(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    maxLife = 0.55
  ): void {
    const s = this.slots[this.nextSlot];
    this.nextSlot = (this.nextSlot + 1) % this.maxParticles;
    s.active = true;
    s.x = x;
    s.y = y;
    s.z = z;
    s.vx = vx;
    s.vy = vy;
    s.vz = vz;
    s.life = 0;
    s.maxLife = maxLife;
    s.r = r;
    s.g = g;
    s.b = b;
  }

  public emitSparks(x: number, y: number, z: number, count = 14): void {
    for (let i = 0; i < count; i++) {
      this.emitParticle(
        x + (Math.random() - 0.5) * 0.5,
        y + 0.4,
        z + (Math.random() - 0.5) * 0.5,
        (Math.random() - 0.5) * 14,
        2 + Math.random() * 6,
        (Math.random() - 0.5) * 14,
        1.0,
        0.72,
        0.25,
        0.35 + Math.random() * 0.25
      );
    }
  }

  public update(
    dt: number,
    configuredMode: WeatherType,
    trackId: TrackId,
    scene: THREE.Scene,
    sunLight: THREE.DirectionalLight,
    hemiLight: THREE.HemisphereLight,
    roadMaterial: THREE.MeshPhysicalMaterial,
    cameraPos: THREE.Vector3
  ): { rainIntensity: number; headlightsOn: boolean } {
    if (configuredMode === 'dynamic') {
      this.dynamicTimer += dt;
      if (this.dynamicTimer > 32) {
        this.dynamicTimer = 0;
        const idx = this.weatherSequence.indexOf(this.currentWeather);
        this.currentWeather = this.weatherSequence[(idx + 1) % this.weatherSequence.length];
      }
    } else {
      this.currentWeather = configuredMode;
    }

    const prof = WEATHER_PROFILES[this.currentWeather];
    const smooth = 1 - Math.exp(-1.5 * dt);

    this.currentFogDensity += (prof.fogDensity - this.currentFogDensity) * smooth;
    this.currentRainIntensity += (prof.rainIntensity - this.currentRainIntensity) * smooth;

    // Road wetness interpolation
    roadMaterial.roughness += (prof.roadRoughness - roadMaterial.roughness) * smooth;
    roadMaterial.clearcoat += (prof.roadClearcoat - roadMaterial.clearcoat) * smooth;

    // Lightning during storm
    if (this.currentWeather === 'storm') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 1.0;
        this.lightningTimer = 5 + Math.random() * 9;
        this.thunderCallback?.();
      }
    }
    this.lightningFlash = Math.max(0, this.lightningFlash - dt * 3.8);

    // Base sky & lighting palette per track + weather
    let targetSkyHex = 0x7db7e8;
    let targetSunInt = 2.0;
    let targetHemiInt = 0.85;

    if (trackId === 'canyon') {
      targetSkyHex = 0xe8a87c;
      targetSunInt = 2.4;
      targetHemiInt = 0.9;
    } else if (trackId === 'harbor') {
      targetSkyHex = 0x0b1222;
      targetSunInt = 0.75;
      targetHemiInt = 0.65;
    }

    if (this.currentWeather === 'fog') {
      targetSkyHex = trackId === 'harbor' ? 0x162033 : 0x9aa8b8;
      targetSunInt *= 0.58;
    } else if (this.currentWeather === 'rain') {
      targetSkyHex = trackId === 'harbor' ? 0x0a101d : 0x475569;
      targetSunInt *= 0.45;
      targetHemiInt *= 0.78;
    } else if (this.currentWeather === 'storm') {
      targetSkyHex = trackId === 'harbor' ? 0x060911 : 0x1e293b;
      targetSunInt *= 0.32;
      targetHemiInt *= 0.65;
    }

    const targetBg = new THREE.Color(targetSkyHex);
    if (this.lightningFlash > 0.05) {
      targetBg.lerp(new THREE.Color(0xe2e8f0), this.lightningFlash * 0.65);
    }

    if (scene.background instanceof THREE.Color) {
      scene.background.lerp(targetBg, smooth);
    } else {
      scene.background = targetBg;
    }

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(scene.background);
      scene.fog.density = this.currentFogDensity;
    } else {
      scene.fog = new THREE.FogExp2(scene.background.getHex(), this.currentFogDensity);
    }

    sunLight.intensity += (targetSunInt + this.lightningFlash * 4.5 - sunLight.intensity) * smooth;
    hemiLight.intensity += (targetHemiInt + this.lightningFlash * 1.4 - hemiLight.intensity) * smooth;

    // Update 3D Rain streaks centered around camera
    if (this.currentRainIntensity > 0.03) {
      this.rainLines.visible = true;
      this.rainMat.opacity = Math.min(0.6, this.currentRainIntensity * 0.55);
      const activeCount = Math.floor(this.rainCount * this.currentRainIntensity);
      this.rainLines.geometry.setDrawRange(0, activeCount * 2);

      const fallSpeed = 38 + this.currentRainIntensity * 18;
      const windX = this.currentWeather === 'storm' ? -7.5 : -2.2;

      for (let i = 0; i < activeCount; i++) {
        const i6 = i * 6;
        let x = this.rainPositions[i6] + windX * dt;
        let y = this.rainPositions[i6 + 1] - fallSpeed * dt;
        let z = this.rainPositions[i6 + 2];

        if (y < cameraPos.y - 4) {
          x = cameraPos.x + (Math.random() - 0.5) * 85;
          y = cameraPos.y + 22 + Math.random() * 14;
          z = cameraPos.z + (Math.random() - 0.5) * 85;
        }
        // Keep streaks inside horizontal box around camera
        if (x - cameraPos.x > 45) x -= 90;
        if (x - cameraPos.x < -45) x += 90;
        if (z - cameraPos.z > 45) z -= 90;
        if (z - cameraPos.z < -45) z += 90;

        this.rainPositions[i6] = x;
        this.rainPositions[i6 + 1] = y;
        this.rainPositions[i6 + 2] = z;
        this.rainPositions[i6 + 3] = x + windX * 0.032;
        this.rainPositions[i6 + 4] = y - 1.45;
        this.rainPositions[i6 + 5] = z;
      }
      this.rainLines.geometry.attributes.position.needsUpdate = true;
    } else {
      this.rainLines.visible = false;
    }

    // Update pooled drift/spray/spark particles
    for (let i = 0; i < this.maxParticles; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.particlePos[i * 3 + 1] = -999;
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      s.vx *= 1 - 2.2 * dt;
      s.vz *= 1 - 2.2 * dt;
      const fade = 1 - s.life / s.maxLife;
      this.particlePos[i * 3] = s.x;
      this.particlePos[i * 3 + 1] = s.y;
      this.particlePos[i * 3 + 2] = s.z;
      this.particleCol[i * 3] = s.r * fade;
      this.particleCol[i * 3 + 1] = s.g * fade;
      this.particleCol[i * 3 + 2] = s.b * fade;
    }
    this.particlePoints.geometry.attributes.position.needsUpdate = true;
    this.particlePoints.geometry.attributes.color.needsUpdate = true;

    return {
      rainIntensity: this.currentRainIntensity,
      headlightsOn: prof.headlightsOn || trackId === 'harbor',
    };
  }

  public dispose(): void {
    this.rainLines.geometry.dispose();
    this.rainMat.dispose();
    this.particlePoints.geometry.dispose();
    this.particleMat.dispose();
    this.particleTex.dispose();
  }
}
