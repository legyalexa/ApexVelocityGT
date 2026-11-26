import * as THREE from 'three';
import { CAR_PRESETS } from './constants';
import { createCarbonFiberTexture, createContactShadowTexture, createTireTreadTexture } from './textures';
import { GarageConfig } from '../types/game';

export interface CarMeshRig {
  root: THREE.Group;
  chassisGroup: THREE.Group;
  bodyMaterial: THREE.MeshPhysicalMaterial;
  accentMaterial: THREE.MeshStandardMaterial;
  rimMaterial: THREE.MeshStandardMaterial;
  tailLightMaterial: THREE.MeshStandardMaterial;
  headLightMaterial: THREE.MeshStandardMaterial;
  wingGroup: THREE.Group;
  wingTierMeshes: THREE.Object3D[];
  steerPivots: [THREE.Group, THREE.Group]; // FL, FR
  wheelSpinGroups: [THREE.Group, THREE.Group, THREE.Group, THREE.Group]; // FL, FR, RL, RR
  headSpotLights: THREE.SpotLight[];
  headlightBeams: THREE.Mesh[];
  exhaustFlames: THREE.Mesh[];
  dispose: () => void;
}

let sharedCarbonTex: THREE.CanvasTexture | null = null;
let sharedTreadTex: THREE.CanvasTexture | null = null;
let sharedShadowTex: THREE.CanvasTexture | null = null;

function ensureSharedTextures(maxAnisotropy: number) {
  if (!sharedCarbonTex) sharedCarbonTex = createCarbonFiberTexture(maxAnisotropy);
  if (!sharedTreadTex) sharedTreadTex = createTireTreadTexture(maxAnisotropy);
  if (!sharedShadowTex) sharedShadowTex = createContactShadowTexture();
}

export function buildCarMesh(
  config: GarageConfig,
  maxAnisotropy: number,
  enableSpotLights: boolean,
  isSoftwareGl: boolean
): CarMeshRig {
  ensureSharedTextures(maxAnisotropy);
  const preset = CAR_PRESETS[config.carPreset] || CAR_PRESETS.apex_gtr;

  const root = new THREE.Group();
  const chassisGroup = new THREE.Group();
  root.add(chassisGroup);

  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Contact shadow grounding plane
  const shadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: sharedShadowTex!,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    })
  );
  const shadowPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(preset.bodyWidth * 1.48, preset.bodyLength * 1.3)),
    shadowMat
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.025;
  root.add(shadowPlane);

  // Main car paint material
  const isMatte = config.paintFinish === 'matte';
  const isPearl = config.paintFinish === 'pearl';
  const bodyMaterial = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(config.paintColor),
      metalness: isMatte ? 0.35 : isPearl ? 0.72 : 0.85,
      roughness: isMatte ? 0.62 : isPearl ? 0.16 : 0.2,
      clearcoat: isMatte ? 0.08 : 1.0,
      clearcoatRoughness: isMatte ? 0.6 : 0.07,
      iridescence: isPearl && !isSoftwareGl ? 0.65 : 0,
      iridescenceIOR: 1.35,
      envMapIntensity: 1.25,
    })
  );

  const carbonMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedCarbonTex!,
      color: 0x383e4a,
      roughness: 0.42,
      metalness: 0.25,
    })
  );

  const accentMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.accentColor),
      roughness: 0.28,
      metalness: 0.65,
    })
  );

  const glassMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0x0b1220,
      metalness: 0.1,
      roughness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      envMapIntensity: 1.6,
    })
  );

  const darkTrimMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x11151d,
      roughness: 0.72,
      metalness: 0.15,
    })
  );

  const rimMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(config.rimColor),
      metalness: 0.92,
      roughness: 0.18,
    })
  );

  const tireMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      map: sharedTreadTex!,
      color: 0x20232a,
      roughness: 0.88,
      metalness: 0.05,
    })
  );

  const caliperMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      roughness: 0.35,
      metalness: 0.4,
    })
  );

  const headLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe0f2fe,
      emissiveIntensity: 1.2,
      roughness: 0.15,
    })
  );

  const tailLightMaterial = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0xef4444,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    })
  );

  const L = preset.bodyLength;
  const W = preset.bodyWidth;
  const H = preset.bodyHeight;

  // 1. Primary sculpted body silhouette via ExtrudeGeometry (side profile extruded across width)
  const profile = new THREE.Shape();
  const halfL = L * 0.5;
  profile.moveTo(-halfL, 0.28);
  profile.lineTo(-halfL + 0.12, H * 0.58);
  profile.lineTo(-halfL * 0.62, H * 0.65);
  profile.lineTo(-halfL * 0.26, H * 0.98 * preset.cabinScale);
  profile.lineTo(halfL * 0.14, H * 0.96 * preset.cabinScale);
  profile.lineTo(halfL * 0.54, H * 0.56);
  profile.lineTo(halfL - 0.08, H * 0.42);
  profile.lineTo(halfL, 0.24);
  profile.lineTo(halfL - 0.14, 0.18);
  profile.lineTo(-halfL + 0.16, 0.18);
  profile.closePath();

  const bodyExtrudeGeo = trackGeo(
    new THREE.ExtrudeGeometry(profile, {
      depth: W * 0.78,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.09,
      bevelSegments: 3,
      steps: 1,
    })
  );
  // Rotate so profile Z -> +Z forward, extrusion depth along X centered at 0
  bodyExtrudeGeo.rotateY(-Math.PI / 2);
  bodyExtrudeGeo.translate((W * 0.78) / 2, 0, 0);
  bodyExtrudeGeo.computeVertexNormals();

  const mainBody = new THREE.Mesh(bodyExtrudeGeo, bodyMaterial);
  mainBody.castShadow = !isSoftwareGl;
  mainBody.receiveShadow = true;
  chassisGroup.add(mainBody);

  // 2. Sculpted wide wheel-arch haunches (Front & Rear)
  const archGeo = trackGeo(new THREE.BoxGeometry(W * 0.98, H * 0.34, L * 0.26));
  const frontHaunch = new THREE.Mesh(archGeo, bodyMaterial);
  frontHaunch.position.set(0, 0.42, halfL * 0.56);
  frontHaunch.castShadow = !isSoftwareGl;
  chassisGroup.add(frontHaunch);

  const rearHaunch = new THREE.Mesh(archGeo, bodyMaterial);
  rearHaunch.position.set(0, 0.45, -halfL * 0.58);
  rearHaunch.castShadow = !isSoftwareGl;
  chassisGroup.add(rearHaunch);

  // 3. Tinted glass cabin canopy & sloped windshield
  const cabinGeo = trackGeo(new THREE.BoxGeometry(W * 0.72, H * 0.34 * preset.cabinScale, L * 0.42));
  const cabin = new THREE.Mesh(cabinGeo, glassMat);
  cabin.position.set(0, H * 0.74 * preset.cabinScale, -L * 0.03);
  chassisGroup.add(cabin);

  // Roof paint cap
  const roofCap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.68, 0.07, L * 0.24)),
    bodyMaterial
  );
  roofCap.position.set(0, H * 0.94 * preset.cabinScale, -L * 0.05);
  chassisGroup.add(roofCap);

  // 4. Front carbon splitter, grille & side skirts
  const splitter = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.99, 0.06, 0.42)),
    carbonMat
  );
  splitter.position.set(0, 0.17, halfL - 0.02);
  chassisGroup.add(splitter);

  const frontGrille = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.58, 0.18, 0.1)),
    darkTrimMat
  );
  frontGrille.position.set(0, 0.28, halfL + 0.04);
  chassisGroup.add(frontGrille);

  const skirtGeo = trackGeo(new THREE.BoxGeometry(W * 0.98, 0.08, L * 0.54));
  const skirts = new THREE.Mesh(skirtGeo, carbonMat);
  skirts.position.set(0, 0.18, 0);
  chassisGroup.add(skirts);

  // 5. Rear carbon diffuser & twin titanium exhausts
  const diffuser = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.86, 0.16, 0.32)),
    carbonMat
  );
  diffuser.position.set(0, 0.22, -halfL + 0.02);
  chassisGroup.add(diffuser);

  const exhaustGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.072, 0.22, 12));
  exhaustGeo.rotateX(Math.PI / 2);
  const flameGeo = trackGeo(new THREE.ConeGeometry(0.075, 0.55, 10));
  flameGeo.rotateX(-Math.PI / 2);
  const flameMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const exhaustFlames: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    const pipe = new THREE.Mesh(exhaustGeo, rimMaterial);
    pipe.position.set(side * 0.36, 0.23, -halfL - 0.08);
    chassisGroup.add(pipe);

    const flame = new THREE.Mesh(flameGeo, flameMat);
    flame.position.set(side * 0.36, 0.23, -halfL - 0.38);
    flame.visible = false;
    chassisGroup.add(flame);
    exhaustFlames.push(flame);
  }

  // 6. Side mirrors & accent racing stripe
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.18, 0.09, 0.14)),
      carbonMat
    );
    mirror.position.set(side * (W * 0.46), H * 0.64, halfL * 0.22);
    chassisGroup.add(mirror);
  }

  const stripe = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.24, 0.02, L * 0.82)),
    accentMaterial
  );
  stripe.position.set(0, H * 0.57, 0.08);
  chassisGroup.add(stripe);

  // 7. LED Headlights + Volumetric Cones + Tail Light Bar
  const headGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.09, 0.1));
  const beamGeo = trackGeo(new THREE.ConeGeometry(1.3, 12, 16, 1, true));
  beamGeo.translate(0, -6, 0);
  beamGeo.rotateX(-Math.PI / 2);
  const beamMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );

  const headSpotLights: THREE.SpotLight[] = [];
  const headlightBeams: THREE.Mesh[] = [];

  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(headGeo, headLightMaterial);
    hl.position.set(side * (W * 0.34), 0.44, halfL + 0.02);
    chassisGroup.add(hl);

    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(side * (W * 0.34), 0.44, halfL + 0.05);
    beam.visible = false;
    chassisGroup.add(beam);
    headlightBeams.push(beam);

    if (enableSpotLights && !isSoftwareGl) {
      const spot = new THREE.SpotLight(0xe0f2fe, 0, 55, Math.PI / 5, 0.65, 1.5);
      spot.position.set(side * (W * 0.34), 0.52, halfL + 0.1);
      spot.target.position.set(side * (W * 0.25), 0.0, halfL + 22);
      chassisGroup.add(spot);
      chassisGroup.add(spot.target);
      headSpotLights.push(spot);
    }
  }

  const tailBar = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.84, 0.085, 0.08)),
    tailLightMaterial
  );
  tailBar.position.set(0, 0.56, -halfL - 0.02);
  chassisGroup.add(tailBar);

  // 8. Dynamic Rear GT Wing (3 upgrade tiers)
  const wingGroup = new THREE.Group();
  wingGroup.position.set(0, H * 0.64, -halfL + 0.22);
  chassisGroup.add(wingGroup);

  // Tier 1: Carbon ducktail lip
  const tier1Wing = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.78, 0.06, 0.18)),
    carbonMat
  );
  tier1Wing.position.set(0, 0.05, 0);
  wingGroup.add(tier1Wing);

  // Tier 2: Clubsport GT Wing
  const tier2Wing = new THREE.Group();
  const t2Blade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 0.96, 0.05, 0.26)),
    carbonMat
  );
  t2Blade.position.set(0, 0.24, -0.04);
  tier2Wing.add(t2Blade);
  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.04, 0.24, 0.14)), darkTrimMat);
    strut.position.set(s * 0.42, 0.12, -0.02);
    tier2Wing.add(strut);
    const endplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.03, 0.16, 0.32)), accentMaterial);
    endplate.position.set(s * (W * 0.48), 0.23, -0.04);
    tier2Wing.add(endplate);
  }
  wingGroup.add(tier2Wing);

  // Tier 3: FIA Swan-Neck Pro Wing
  const tier3Wing = new THREE.Group();
  const t3Blade = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(W * 1.08, 0.055, 0.34)),
    carbonMat
  );
  t3Blade.position.set(0, 0.34, -0.08);
  t3Blade.rotation.x = 0.08;
  tier3Wing.add(t3Blade);
  for (const s of [-1, 1]) {
    const swanStrut = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.045, 0.36, 0.16)), rimMaterial);
    swanStrut.position.set(s * 0.45, 0.18, -0.05);
    swanStrut.rotation.x = -0.18;
    tier3Wing.add(swanStrut);
    const endplate = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.035, 0.24, 0.42)), accentMaterial);
    endplate.position.set(s * (W * 0.54), 0.32, -0.08);
    tier3Wing.add(endplate);
  }
  wingGroup.add(tier3Wing);

  const wingTierMeshes = [tier1Wing, tier2Wing, tier3Wing];

  // 9. 4 Independent Wheel Assemblies (Tire + 5-spoke Rim + Brake Disc + Caliper)
  const wheelRadius = 0.36;
  const wheelWidth = 0.28;
  const wheelGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, 24));
  wheelGeo.rotateZ(Math.PI / 2);
  const rimHubGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius * 0.62, wheelRadius * 0.62, wheelWidth + 0.015, 16));
  rimHubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = trackGeo(new THREE.BoxGeometry(wheelWidth + 0.025, wheelRadius * 1.15, 0.055));
  const discGeo = trackGeo(new THREE.CylinderGeometry(wheelRadius * 0.54, wheelRadius * 0.54, 0.04, 16));
  discGeo.rotateZ(Math.PI / 2);
  const caliperGeo = trackGeo(new THREE.BoxGeometry(0.11, 0.14, 0.09));

  const wheelPositions: Array<[number, number, number]> = [
    [W * 0.46, wheelRadius, halfL * 0.58], // FL (+X is left)
    [-W * 0.46, wheelRadius, halfL * 0.58], // FR
    [W * 0.47, wheelRadius, -halfL * 0.58], // RL
    [-W * 0.47, wheelRadius, -halfL * 0.58], // RR
  ];

  const steerPivots: THREE.Group[] = [];
  const wheelSpinGroups: THREE.Group[] = [];

  wheelPositions.forEach(([wx, wy, wz], idx) => {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(wx, wy, wz);
    root.add(steerPivot);
    if (idx < 2) steerPivots.push(steerPivot);

    // Non-spinning brake caliper attached to steer pivot
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(wx > 0 ? -0.05 : 0.05, 0.05, -0.14);
    steerPivot.add(caliper);

    const spinGroup = new THREE.Group();
    steerPivot.add(spinGroup);
    wheelSpinGroups.push(spinGroup);

    const tire = new THREE.Mesh(wheelGeo, tireMaterial);
    tire.castShadow = !isSoftwareGl;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimHubGeo, darkTrimMat);
    spinGroup.add(rim);

    const disc = new THREE.Mesh(discGeo, rimMaterial);
    spinGroup.add(disc);

    // 5-spoke metallic alloy pattern
    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMaterial);
      spoke.rotation.x = (s * Math.PI) / 5;
      spinGroup.add(spoke);
    }
  });

  const rig: CarMeshRig = {
    root,
    chassisGroup,
    bodyMaterial,
    accentMaterial,
    rimMaterial,
    tailLightMaterial,
    headLightMaterial,
    wingGroup,
    wingTierMeshes,
    steerPivots: [steerPivots[0], steerPivots[1]],
    wheelSpinGroups: [
      wheelSpinGroups[0],
      wheelSpinGroups[1],
      wheelSpinGroups[2],
      wheelSpinGroups[3],
    ],
    headSpotLights,
    headlightBeams,
    exhaustFlames,
    dispose: () => {
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
    },
  };

  applyGarageConfigToRig(rig, config, isSoftwareGl);
  return rig;
}

export function applyGarageConfigToRig(
  rig: CarMeshRig,
  config: GarageConfig,
  isSoftwareGl: boolean
): void {
  const isMatte = config.paintFinish === 'matte';
  const isPearl = config.paintFinish === 'pearl';

  rig.bodyMaterial.color.set(config.paintColor);
  rig.bodyMaterial.metalness = isMatte ? 0.35 : isPearl ? 0.72 : 0.85;
  rig.bodyMaterial.roughness = isMatte ? 0.62 : isPearl ? 0.16 : 0.2;
  rig.bodyMaterial.clearcoat = isMatte ? 0.08 : 1.0;
  rig.bodyMaterial.clearcoatRoughness = isMatte ? 0.6 : 0.07;
  rig.bodyMaterial.iridescence = isPearl && !isSoftwareGl ? 0.65 : 0;
  rig.bodyMaterial.needsUpdate = true;

  rig.accentMaterial.color.set(config.accentColor);
  rig.rimMaterial.color.set(config.rimColor);

  const aeroLevel = config.upgrades.aero;
  rig.wingTierMeshes[0].visible = aeroLevel === 1;
  rig.wingTierMeshes[1].visible = aeroLevel === 2;
  rig.wingTierMeshes[2].visible = aeroLevel >= 3;
}

export function updateCarRigDynamicState(
  rig: CarMeshRig,
  steerAngle: number,
  wheelSpin: number,
  pitch: number,
  roll: number,
  isBraking: boolean,
  isBoosting: boolean,
  headlightsOn: boolean
): void {
  rig.steerPivots[0].rotation.y = steerAngle;
  rig.steerPivots[1].rotation.y = steerAngle;

  for (let i = 0; i < 4; i++) {
    rig.wheelSpinGroups[i].rotation.x = wheelSpin;
  }

  rig.chassisGroup.rotation.x = pitch;
  rig.chassisGroup.rotation.z = roll;

  rig.tailLightMaterial.emissiveIntensity = isBraking ? 4.2 : 1.1;

  for (const flame of rig.exhaustFlames) {
    flame.visible = isBoosting;
    if (isBoosting) {
      flame.scale.set(1, 1, 0.85 + Math.random() * 0.45);
    }
  }

  rig.headLightMaterial.emissiveIntensity = headlightsOn ? 2.6 : 0.9;
  for (const beam of rig.headlightBeams) {
    beam.visible = headlightsOn;
  }
  for (const spot of rig.headSpotLights) {
    spot.intensity = headlightsOn ? 18 : 0;
  }
}
