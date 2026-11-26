import * as THREE from 'three';
import { TRACKS } from './constants';
import {
  createAsphaltTextures,
  createCurbTexture,
  createFinishLineTexture,
  createTerrainTexture,
} from './textures';
import { TrackId } from '../types/game';

export interface TrackProjection {
  index: number;
  t: number; // 0..1
  point: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  lateralOffset: number; // signed distance along right vector
  distanceSq: number;
  curvature: number;
}

export interface BuiltTrack {
  id: TrackId;
  group: THREE.Group;
  curve: THREE.CatmullRomCurve3;
  samples: number;
  points: THREE.Vector3[];
  tangents: THREE.Vector3[];
  rights: THREE.Vector3[];
  curvatures: number[];
  roadHalfWidth: number;
  wallHalfWidth: number;
  totalLength: number;
  roadMaterial: THREE.MeshPhysicalMaterial;
  startLightMats: THREE.MeshStandardMaterial[];
  minimapPoints: Array<{ x: number; z: number }>;
  projectToTrack: (x: number, z: number, hintIdx?: number) => TrackProjection;
  getSampleAtT: (t: number) => { point: THREE.Vector3; tangent: THREE.Vector3; right: THREE.Vector3; curvature: number };
  dispose: () => void;
}

function getTrackControlPoints(trackId: TrackId): THREE.Vector3[] {
  if (trackId === 'alpine') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 120),
      new THREE.Vector3(28, 3.5, 220),
      new THREE.Vector3(105, 8.0, 275),
      new THREE.Vector3(195, 11.0, 240),
      new THREE.Vector3(245, 7.5, 155),
      new THREE.Vector3(215, 4.0, 65),
      new THREE.Vector3(280, 6.0, -25),
      new THREE.Vector3(310, 12.0, -120),
      new THREE.Vector3(235, 14.0, -205),
      new THREE.Vector3(120, 9.0, -185),
      new THREE.Vector3(55, 3.5, -245),
      new THREE.Vector3(-45, 1.5, -235),
      new THREE.Vector3(-90, 0.5, -145),
      new THREE.Vector3(-35, 0, -75),
    ];
  }

  if (trackId === 'canyon') {
    return [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 155),
      new THREE.Vector3(-45, 2.5, 270),
      new THREE.Vector3(-155, 6.0, 315),
      new THREE.Vector3(-270, 8.5, 250),
      new THREE.Vector3(-310, 5.0, 125),
      new THREE.Vector3(-225, 2.5, 30),
      new THREE.Vector3(-280, 4.0, -85),
      new THREE.Vector3(-240, 9.0, -210),
      new THREE.Vector3(-120, 10.0, -275),
      new THREE.Vector3(25, 6.0, -245),
      new THREE.Vector3(125, 2.5, -175),
      new THREE.Vector3(95, 1.0, -85),
      new THREE.Vector3(25, 0, -65),
    ];
  }

  // harbor (Neo-Harbor Night GP)
  return [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0, 140),
    new THREE.Vector3(60, 0.4, 215),
    new THREE.Vector3(155, 1.2, 210),
    new THREE.Vector3(210, 1.0, 130),
    new THREE.Vector3(165, 0.5, 45),
    new THREE.Vector3(225, 0.8, -40),
    new THREE.Vector3(215, 2.0, -155),
    new THREE.Vector3(115, 2.2, -215),
    new THREE.Vector3(15, 1.0, -175),
    new THREE.Vector3(-60, 0.5, -215),
    new THREE.Vector3(-135, 0.2, -145),
    new THREE.Vector3(-90, 0, -65),
    new THREE.Vector3(-15, 0, -55),
  ];
}

export function buildTrackEnvironment(
  trackId: TrackId,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): BuiltTrack {
  const def = TRACKS[trackId];
  const group = new THREE.Group();
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTex: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    disposableTex.push(t);
    return t;
  };

  const controlPts = getTrackControlPoints(trackId);
  const curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.45);
  const samples = 640;
  const totalLength = curve.getLength();

  const points: THREE.Vector3[] = [];
  const tangents: THREE.Vector3[] = [];
  const rights: THREE.Vector3[] = [];
  const curvatures: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < samples; i++) {
    const t = i / samples;
    const pt = curve.getPointAt(t);
    const tan = curve.getTangentAt(t).normalize();
    const right = new THREE.Vector3().crossVectors(tan, up).normalize();
    points.push(pt);
    tangents.push(tan);
    rights.push(right);
  }

  for (let i = 0; i < samples; i++) {
    const prev = tangents[(i - 2 + samples) % samples];
    const next = tangents[(i + 2) % samples];
    const dot = Math.max(-1, Math.min(1, prev.x * next.x + prev.z * next.z));
    curvatures.push(Math.acos(dot));
  }

  const roadHalfWidth = def.roadWidth / 2;
  const wallHalfWidth = roadHalfWidth + 4.4;

  // 1. Road ribbon BufferGeometry
  const roadPositions: number[] = [];
  const roadNormals: number[] = [];
  const roadUvs: number[] = [];
  const roadIndices: number[] = [];

  const curbPositions: number[] = [];
  const curbNormals: number[] = [];
  const curbUvs: number[] = [];
  const curbIndices: number[] = [];

  const railPositions: number[] = [];
  const railNormals: number[] = [];
  const railIndices: number[] = [];

  const curbWidth = 1.25;
  const shoulderWidth = wallHalfWidth;

  for (let i = 0; i <= samples; i++) {
    const idx = i % samples;
    const pt = points[idx];
    const r = rights[idx];
    const vCoord = (i / samples) * (totalLength / 14);

    // Road vertices (left, right)
    const lx = pt.x - r.x * roadHalfWidth;
    const ly = pt.y + 0.04;
    const lz = pt.z - r.z * roadHalfWidth;
    const rx = pt.x + r.x * roadHalfWidth;
    const ry = pt.y + 0.04;
    const rz = pt.z + r.z * roadHalfWidth;

    roadPositions.push(lx, ly, lz, rx, ry, rz);
    roadNormals.push(0, 1, 0, 0, 1, 0);
    roadUvs.push(0, vCoord, 1, vCoord);

    // Left & Right FIA curbs (4 vertices per ring: L-outer, L-inner, R-inner, R-outer)
    const lOutX = pt.x - r.x * (roadHalfWidth + curbWidth);
    const lOutZ = pt.z - r.z * (roadHalfWidth + curbWidth);
    const rOutX = pt.x + r.x * (roadHalfWidth + curbWidth);
    const rOutZ = pt.z + r.z * (roadHalfWidth + curbWidth);

    curbPositions.push(
      lOutX, pt.y + 0.055, lOutZ,
      lx, pt.y + 0.055, lz,
      rx, pt.y + 0.055, rz,
      rOutX, pt.y + 0.055, rOutZ
    );
    curbNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    const curbV = (i / samples) * (totalLength / 4);
    curbUvs.push(0, curbV, 1, curbV, 0, curbV, 1, curbV);

    // Guardrail walls (left & right ribbons)
    const wlX = pt.x - r.x * shoulderWidth;
    const wlZ = pt.z - r.z * shoulderWidth;
    const wrX = pt.x + r.x * shoulderWidth;
    const wrZ = pt.z + r.z * shoulderWidth;
    const railBot = pt.y + 0.35;
    const railTop = pt.y + 0.95;

    railPositions.push(
      wlX, railBot, wlZ,
      wlX, railTop, wlZ,
      wrX, railBot, wrZ,
      wrX, railTop, wrZ
    );
    railNormals.push(r.x, 0, r.z, r.x, 0, r.z, -r.x, 0, -r.z, -r.x, 0, -r.z);

    if (i < samples) {
      const rb = i * 2;
      roadIndices.push(rb, rb + 1, rb + 2, rb + 1, rb + 3, rb + 2);

      const cb = i * 4;
      // Left curb quad
      curbIndices.push(cb, cb + 1, cb + 4, cb + 1, cb + 5, cb + 4);
      // Right curb quad
      curbIndices.push(cb + 2, cb + 3, cb + 6, cb + 3, cb + 7, cb + 6);

      // Left rail quad & Right rail quad
      railIndices.push(cb, cb + 1, cb + 4, cb + 1, cb + 5, cb + 4);
      railIndices.push(cb + 2, cb + 6, cb + 3, cb + 3, cb + 6, cb + 7);
    }
  }

  const roadGeo = trackGeo(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadPositions, 3));
  roadGeo.setAttribute('normal', new THREE.Float32BufferAttribute(roadNormals, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
  roadGeo.setIndex(roadIndices);

  const asphalt = createAsphaltTextures(maxAnisotropy, trackId === 'harbor');
  trackTex(asphalt.map);
  trackTex(asphalt.normalMap);
  trackTex(asphalt.roughnessMap);

  const roadMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: asphalt.map,
      normalMap: asphalt.normalMap,
      roughnessMap: asphalt.roughnessMap,
      roughness: 0.78,
      metalness: 0.05,
      clearcoat: 0.05,
      clearcoatRoughness: 0.12,
      envMapIntensity: 1.15,
    })
  );

  const roadMesh = new THREE.Mesh(roadGeo, roadMaterial);
  roadMesh.receiveShadow = true;
  group.add(roadMesh);

  // Curbs mesh
  const curbGeo = trackGeo(new THREE.BufferGeometry());
  curbGeo.setAttribute('position', new THREE.Float32BufferAttribute(curbPositions, 3));
  curbGeo.setAttribute('normal', new THREE.Float32BufferAttribute(curbNormals, 3));
  curbGeo.setAttribute('uv', new THREE.Float32BufferAttribute(curbUvs, 2));
  curbGeo.setIndex(curbIndices);

  const curbTex = trackTex(
    createCurbTexture(
      maxAnisotropy,
      trackId === 'harbor' ? '#06b6d4' : trackId === 'canyon' ? '#ea580c' : '#dc2626'
    )
  );
  const curbMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: curbTex,
      roughness: 0.7,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const curbMesh = new THREE.Mesh(curbGeo, curbMat);
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // Guardrails mesh
  const railGeo = trackGeo(new THREE.BufferGeometry());
  railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railPositions, 3));
  railGeo.setAttribute('normal', new THREE.Float32BufferAttribute(railNormals, 3));
  railGeo.setIndex(railIndices);
  const railMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: trackId === 'harbor' ? 0x334155 : 0x94a3b8,
      roughness: 0.35,
      metalness: 0.8,
      side: THREE.DoubleSide,
    })
  );
  const railMesh = new THREE.Mesh(railGeo, railMat);
  group.add(railMesh);

  // Guardrail support posts via InstancedMesh
  const postCount = Math.floor(samples / 4) * 2;
  const postGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.0, 0.18));
  const postInst = new THREE.InstancedMesh(postGeo, railMat, postCount);
  const dummy = new THREE.Object3D();
  let pIdx = 0;
  for (let i = 0; i < samples; i += 4) {
    const pt = points[i];
    const r = rights[i];
    for (const side of [-1, 1]) {
      if (pIdx >= postCount) break;
      dummy.position.set(pt.x + r.x * side * shoulderWidth, pt.y + 0.45, pt.z + r.z * side * shoulderWidth);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(pIdx++, dummy.matrix);
    }
  }
  postInst.instanceMatrix.needsUpdate = true;
  postInst.computeBoundingSphere();
  group.add(postInst);

  // 2. Start/Finish Line Decal & Gantry
  const finishTex = trackTex(createFinishLineTexture(maxAnisotropy));
  const finishMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: finishTex,
      roughness: 0.6,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );
  const finishLine = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(def.roadWidth, 4.2)),
    finishMat
  );
  finishLine.rotation.x = -Math.PI / 2;
  const startHeading = Math.atan2(tangents[0].x, tangents[0].z);
  finishLine.rotation.z = -startHeading;
  finishLine.position.set(points[0].x, points[0].y + 0.065, points[0].z);
  group.add(finishLine);

  // Start Gantry arch
  const gantryGroup = new THREE.Group();
  gantryGroup.position.copy(points[0]);
  gantryGroup.rotation.y = startHeading;
  const gantryMetal = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.85, roughness: 0.25 })
  );
  const gantryBeam = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(def.roadWidth + 4, 1.3, 1.1)),
    gantryMetal
  );
  gantryBeam.position.set(0, 6.2, 0);
  gantryGroup.add(gantryBeam);

  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.9, 6.5, 1.1)),
      gantryMetal
    );
    pillar.position.set(side * (roadHalfWidth + 1.8), 3.25, 0);
    gantryGroup.add(pillar);
  }

  // 3 Countdown light pods on gantry
  const startLightMats: THREE.MeshStandardMaterial[] = [];
  const podGeo = trackGeo(new THREE.SphereGeometry(0.32, 14, 14));
  for (let i = -1; i <= 1; i++) {
    const lMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x334155,
        emissive: 0x000000,
        emissiveIntensity: 0,
      })
    );
    startLightMats.push(lMat);
    const pod = new THREE.Mesh(podGeo, lMat);
    pod.position.set(i * 1.3, 6.1, -0.58);
    gantryGroup.add(pod);
  }
  group.add(gantryGroup);

  // 3. Sculpted Continuous Terrain Skirt (conforms smoothly around track elevation)
  const terrainSize = 1100;
  const terrainSegs = 90;
  const terrainGeo = trackGeo(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  for (let v = 0; v < posAttr.count; v++) {
    const vx = posAttr.getX(v);
    const vz = posAttr.getZ(v);

    // Find nearest coarse track point
    let minD2 = Infinity;
    let nearestY = 0;
    for (let s = 0; s < samples; s += 8) {
      const dx = vx - points[s].x;
      const dz = vz - points[s].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) {
        minD2 = d2;
        nearestY = points[s].y;
      }
    }
    const dist = Math.sqrt(minD2);
    // Keep terrain slightly below road near track, then roll organically outside wallHalfWidth
    const roadClear = Math.max(0, Math.min(1, (dist - (wallHalfWidth + 6)) / 38));
    const hill =
      trackId === 'harbor'
        ? Math.sin(vx * 0.015) * Math.cos(vz * 0.015) * 0.8
        : (Math.sin(vx * 0.014) * Math.cos(vz * 0.012) * 14 +
            Math.sin(vx * 0.032 + vz * 0.025) * 5.5) *
          roadClear;
    const baseY = nearestY - 0.18 + hill * roadClear;
    posAttr.setY(v, dist < wallHalfWidth + 2 ? nearestY - 0.22 : baseY);
  }
  terrainGeo.computeVertexNormals();

  const terrainTex = trackTex(createTerrainTexture(trackId, maxAnisotropy));
  const terrainMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: terrainTex,
      roughness: trackId === 'harbor' ? 0.45 : 0.92,
      metalness: trackId === 'harbor' ? 0.2 : 0.02,
    })
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // 4. Environment Props via InstancedMesh
  const isNearTrack = (x: number, z: number, minClearance: number) => {
    for (let s = 0; s < samples; s += 6) {
      const dx = x - points[s].x;
      const dz = z - points[s].z;
      if (dx * dx + dz * dz < minClearance * minClearance) return true;
    }
    return false;
  };

  if (trackId === 'alpine') {
    // Pine trees + granite boulders
    const treeCount = 320;
    const trunkGeo = trackGeo(new THREE.CylinderGeometry(0.28, 0.42, 2.2, 7));
    trunkGeo.translate(0, 1.1, 0);
    const trunkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.9 }));

    const crownGeo = trackGeo(new THREE.ConeGeometry(2.1, 7.2, 7));
    crownGeo.translate(0, 5.4, 0);
    const crownMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }));

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, treeCount);
    crowns.castShadow = !isSoftwareGl;

    const treeTint = new THREE.Color();
    let placed = 0;
    let attempts = 0;
    while (placed < treeCount && attempts < 3000) {
      attempts++;
      const angle = Math.random() * Math.PI * 2;
      const rad = 50 + Math.random() * 380;
      const px = Math.cos(angle) * rad;
      const pz = Math.sin(angle) * rad;
      if (isNearTrack(px, pz, wallHalfWidth + 6)) continue;

      const s = 0.78 + Math.random() * 0.55;
      dummy.position.set(px, -0.3, pz);
      dummy.rotation.set(0, Math.random() * Math.PI * 2, 0);
      dummy.scale.set(s, s * (0.9 + Math.random() * 0.3), s);
      dummy.updateMatrix();
      trunks.setMatrixAt(placed, dummy.matrix);
      crowns.setMatrixAt(placed, dummy.matrix);
      treeTint.setHSL(0.32 + (Math.random() - 0.5) * 0.05, 0.42, 0.2 + Math.random() * 0.1);
      crowns.setColorAt(placed, treeTint);
      placed++;
    }
    trunks.count = placed;
    crowns.count = placed;
    trunks.instanceMatrix.needsUpdate = true;
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    group.add(trunks, crowns);

    // Distant Alpine Peaks Ring
    const peakGeo = trackGeo(new THREE.ConeGeometry(48, 75, 6));
    peakGeo.translate(0, 35, 0);
    const peakMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 }));
    const peaks = new THREE.InstancedMesh(peakGeo, peakMat, 28);
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const r = 450 + (i % 3) * 40;
      dummy.position.set(Math.cos(a) * r, -4, Math.sin(a) * r);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1 + (i % 2) * 0.3, 0.8 + (i % 3) * 0.35, 1);
      dummy.updateMatrix();
      peaks.setMatrixAt(i, dummy.matrix);
    }
    peaks.instanceMatrix.needsUpdate = true;
    peaks.computeBoundingSphere();
    group.add(peaks);
  } else if (trackId === 'canyon') {
    // Sandstone mesas & boulders
    const mesaCount = 130;
    const mesaGeo = trackGeo(new THREE.CylinderGeometry(3.2, 6.4, 18, 7));
    mesaGeo.translate(0, 8.5, 0);
    const mesaMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 }));
    const mesas = new THREE.InstancedMesh(mesaGeo, mesaMat, mesaCount);
    mesas.castShadow = !isSoftwareGl;
    const cTint = new THREE.Color();

    let placed = 0;
    let attempts = 0;
    while (placed < mesaCount && attempts < 2500) {
      attempts++;
      const px = (Math.random() - 0.5) * 850;
      const pz = (Math.random() - 0.5) * 850;
      if (isNearTrack(px, pz, wallHalfWidth + 11)) continue;
      const sx = 0.7 + Math.random() * 1.9;
      const sy = 0.5 + Math.random() * 2.1;
      dummy.position.set(px, -0.5, pz);
      dummy.rotation.set(0, Math.random() * Math.PI, 0);
      dummy.scale.set(sx, sy, sx * (0.8 + Math.random() * 0.4));
      dummy.updateMatrix();
      mesas.setMatrixAt(placed, dummy.matrix);
      cTint.setHSL(0.045 + Math.random() * 0.025, 0.58, 0.35 + Math.random() * 0.12);
      mesas.setColorAt(placed, cTint);
      placed++;
    }
    mesas.count = placed;
    mesas.instanceMatrix.needsUpdate = true;
    if (mesas.instanceColor) mesas.instanceColor.needsUpdate = true;
    mesas.computeBoundingSphere();
    group.add(mesas);
  } else {
    // Neo-Harbor Night GP: Floodlight poles along track + illuminated skyline buildings
    const poleCount = Math.floor(samples / 14);
    const poleGeo = trackGeo(new THREE.CylinderGeometry(0.14, 0.2, 8.5, 8));
    poleGeo.translate(0, 4.25, 0);
    const poleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 }));
    const lampGeo = trackGeo(new THREE.BoxGeometry(1.6, 0.25, 0.5));
    const lampMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 2.2,
      })
    );

    const poles = new THREE.InstancedMesh(poleGeo, poleMat, poleCount);
    const lamps = new THREE.InstancedMesh(lampGeo, lampMat, poleCount);
    let idx = 0;
    for (let i = 0; i < samples && idx < poleCount; i += 14) {
      const pt = points[i];
      const r = rights[i];
      const side = idx % 2 === 0 ? 1 : -1;
      const hYaw = Math.atan2(tangents[i].x, tangents[i].z);
      dummy.position.set(pt.x + r.x * side * (wallHalfWidth + 1.2), pt.y, pt.z + r.z * side * (wallHalfWidth + 1.2));
      dummy.rotation.set(0, hYaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poles.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(
        pt.x + r.x * side * (wallHalfWidth + 0.3),
        pt.y + 8.5,
        pt.z + r.z * side * (wallHalfWidth + 0.3)
      );
      dummy.updateMatrix();
      lamps.setMatrixAt(idx, dummy.matrix);
      idx++;
    }
    poles.count = idx;
    lamps.count = idx;
    poles.instanceMatrix.needsUpdate = true;
    lamps.instanceMatrix.needsUpdate = true;
    poles.computeBoundingSphere();
    lamps.computeBoundingSphere();
    group.add(poles, lamps);

    // Harbor Skyline Towers
    const towerCount = 64;
    const towerGeo = trackGeo(new THREE.BoxGeometry(14, 48, 14));
    towerGeo.translate(0, 24, 0);
    const towerMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x0f172a,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.22,
        roughness: 0.35,
        metalness: 0.7,
      })
    );
    const towers = new THREE.InstancedMesh(towerGeo, towerMat, towerCount);
    let tPlaced = 0;
    let attempts = 0;
    while (tPlaced < towerCount && attempts < 2000) {
      attempts++;
      const px = (Math.random() - 0.5) * 650;
      const pz = (Math.random() - 0.5) * 650;
      if (isNearTrack(px, pz, wallHalfWidth + 18)) continue;
      dummy.position.set(px, -0.5, pz);
      dummy.rotation.set(0, Math.floor(Math.random() * 4) * (Math.PI / 2), 0);
      dummy.scale.set(0.8 + Math.random() * 1.1, 0.5 + Math.random() * 1.8, 0.8 + Math.random() * 1.1);
      dummy.updateMatrix();
      towers.setMatrixAt(tPlaced++, dummy.matrix);
    }
    towers.count = tPlaced;
    towers.instanceMatrix.needsUpdate = true;
    towers.computeBoundingSphere();
    group.add(towers);
  }

  // Minimap sampled points (80 points)
  const minimapPoints: Array<{ x: number; z: number }> = [];
  for (let i = 0; i < 80; i++) {
    const idx = Math.floor((i / 80) * samples);
    minimapPoints.push({ x: points[idx].x, z: points[idx].z });
  }

  const projectToTrack = (x: number, z: number, hintIdx?: number): TrackProjection => {
    let bestIdx = 0;
    let bestD2 = Infinity;

    if (hintIdx !== undefined) {
      const windowSize = 36;
      for (let offset = -windowSize; offset <= windowSize; offset++) {
        const idx = (hintIdx + offset + samples) % samples;
        const dx = x - points[idx].x;
        const dz = z - points[idx].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
      // Fallback full scan if too far
      if (bestD2 > 1600) {
        for (let idx = 0; idx < samples; idx++) {
          const dx = x - points[idx].x;
          const dz = z - points[idx].z;
          const d2 = dx * dx + dz * dz;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestIdx = idx;
          }
        }
      }
    } else {
      for (let idx = 0; idx < samples; idx++) {
        const dx = x - points[idx].x;
        const dz = z - points[idx].z;
        const d2 = dx * dx + dz * dz;
        if (d2 < bestD2) {
          bestD2 = d2;
          bestIdx = idx;
        }
      }
    }

    const p = points[bestIdx];
    const r = rights[bestIdx];
    const lateralOffset = (x - p.x) * r.x + (z - p.z) * r.z;

    return {
      index: bestIdx,
      t: bestIdx / samples,
      point: p,
      tangent: tangents[bestIdx],
      right: r,
      lateralOffset,
      distanceSq: bestD2,
      curvature: curvatures[bestIdx],
    };
  };

  const getSampleAtT = (t: number) => {
    const wrapped = ((t % 1) + 1) % 1;
    const idx = Math.floor(wrapped * samples) % samples;
    return {
      point: points[idx],
      tangent: tangents[idx],
      right: rights[idx],
      curvature: curvatures[idx],
    };
  };

  return {
    id: trackId,
    group,
    curve,
    samples,
    points,
    tangents,
    rights,
    curvatures,
    roadHalfWidth,
    wallHalfWidth,
    totalLength,
    roadMaterial,
    startLightMats,
    minimapPoints,
    projectToTrack,
    getSampleAtT,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTex.forEach((t) => t.dispose());
    },
  };
}
