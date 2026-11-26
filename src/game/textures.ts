import * as THREE from 'three';
import { TrackId } from '../types/game';

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

export function createAsphaltTextures(maxAnisotropy: number, isNight = false): RoadTextureSet {
  const size = 512;
  const [colorCanvas, cCtx] = makeCanvas(size, size);
  const [normCanvas, nCtx] = makeCanvas(size, size);
  const [roughCanvas, rCtx] = makeCanvas(size, size);

  // Base dark asphalt
  cCtx.fillStyle = isNight ? '#1b1f27' : '#262a33';
  cCtx.fillRect(0, 0, size, size);

  // Normal neutral base (128, 128, 255)
  nCtx.fillStyle = 'rgb(128,128,255)';
  nCtx.fillRect(0, 0, size, size);

  // Roughness base (mid-high grey)
  rCtx.fillStyle = 'rgb(205,205,205)';
  rCtx.fillRect(0, 0, size, size);

  // Mineral aggregate speckle
  for (let i = 0; i < 16000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * 2;
    const v = Math.floor(28 + Math.random() * 38);
    cCtx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    cCtx.fillRect(x, y, w, w);

    const nx = Math.floor(114 + Math.random() * 28);
    const ny = Math.floor(114 + Math.random() * 28);
    nCtx.fillStyle = `rgb(${nx},${ny},255)`;
    nCtx.fillRect(x, y, w, w);

    const rv = Math.floor(170 + Math.random() * 75);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.fillRect(x, y, w, w);
  }

  // Subtle dual racing-line rubber tracks
  const gradLeft = cCtx.createLinearGradient(size * 0.25, 0, size * 0.42, 0);
  gradLeft.addColorStop(0, 'rgba(10,12,16,0)');
  gradLeft.addColorStop(0.5, 'rgba(10,12,16,0.34)');
  gradLeft.addColorStop(1, 'rgba(10,12,16,0)');
  cCtx.fillStyle = gradLeft;
  cCtx.fillRect(size * 0.25, 0, size * 0.17, size);

  const gradRight = cCtx.createLinearGradient(size * 0.58, 0, size * 0.75, 0);
  gradRight.addColorStop(0, 'rgba(10,12,16,0)');
  gradRight.addColorStop(0.5, 'rgba(10,12,16,0.34)');
  gradRight.addColorStop(1, 'rgba(10,12,16,0)');
  cCtx.fillStyle = gradRight;
  cCtx.fillRect(size * 0.58, 0, size * 0.17, size);

  // Polished rubber reduces roughness slightly along racing groove
  rCtx.fillStyle = 'rgba(130,130,130,0.35)';
  rCtx.fillRect(size * 0.3, 0, size * 0.08, size);
  rCtx.fillRect(size * 0.62, 0, size * 0.08, size);

  // Crisp white track edge lines
  cCtx.fillStyle = '#e2e8f0';
  cCtx.fillRect(14, 0, 10, size);
  cCtx.fillRect(size - 24, 0, 10, size);

  // Subtle dashed centerline
  cCtx.fillStyle = isNight ? 'rgba(250, 204, 21, 0.75)' : 'rgba(226, 232, 240, 0.48)';
  for (let y = 16; y < size; y += 64) {
    cCtx.fillRect(size * 0.5 - 3, y, 6, 32);
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = maxAnisotropy;

  const normalMap = new THREE.CanvasTexture(normCanvas);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.anisotropy = maxAnisotropy;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  return { map, normalMap, roughnessMap };
}

export function createCurbTexture(maxAnisotropy: number, accentHex = '#dc2626'): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 128, 128, 128);

  // Subtle concrete wear
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 128, Math.random() * 256, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createFinishLineTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  const cols = 16;
  const rows = 4;
  const cw = 512 / cols;
  const ch = 128 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#0f172a';
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createCarbonFiberTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  ctx.fillStyle = '#14171f';
  ctx.fillRect(0, 0, 64, 64);
  for (let y = 0; y < 64; y += 8) {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? '#272c38' : '#1b1f29';
      ctx.fillRect(x, y, 6, 4);
      ctx.fillStyle = '#0d1017';
      ctx.fillRect(x + 2, y + 4, 6, 4);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTireTreadTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(128, 128);
  ctx.fillStyle = '#181a1f';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#0c0d10';
  for (let y = 0; y < 128; y += 16) {
    ctx.fillRect(18, y, 22, 8);
    ctx.fillRect(88, y + 8, 22, 8);
    ctx.fillRect(58, y, 12, 12);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createTerrainTexture(trackId: TrackId, maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = makeCanvas(size, size);

  if (trackId === 'alpine') {
    ctx.fillStyle = '#2c462e';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const shade = Math.random();
      ctx.fillStyle = shade > 0.65 ? '#3b5c38' : shade > 0.25 ? '#243a27' : '#4a5548';
      ctx.fillRect(x, y, 3, 3);
    }
  } else if (trackId === 'canyon') {
    ctx.fillStyle = '#9c5233';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const shade = Math.random();
      ctx.fillStyle = shade > 0.65 ? '#b86843' : shade > 0.25 ? '#7e3f25' : '#69402e';
      ctx.fillRect(x, y, 3, 2);
    }
  } else {
    // harbor wet industrial ground
    ctx.fillStyle = '#151a24';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let g = 0; g < size; g += 32) {
      ctx.beginPath();
      ctx.moveTo(g, 0);
      ctx.lineTo(g, size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, g);
      ctx.lineTo(size, g);
      ctx.stroke();
    }
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.03)';
      ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(45, 45);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 24, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.78)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
