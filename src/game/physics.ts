import { WEATHER_PROFILES } from './constants';
import { BuiltTrack, TrackProjection } from './tracks';
import { ActiveWeather, ComputedCarSpecs, CarPhysicsState } from '../types/game';

export interface DriverInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (+1 left, -1 right)
  handbrake: boolean;
  boost: boolean;
}

export interface PhysicsStepResult {
  wallImpact: number; // 0 if none, >0 impact severity
  lapCompleted: boolean;
  completedLapMs: number | null;
}

const GEAR_RATIOS = [3.6, 2.45, 1.78, 1.35, 1.06, 0.85];

export function createInitialCarState(
  id: string,
  name: string,
  isPlayer: boolean,
  isAI: boolean,
  track: BuiltTrack,
  gridIndex: number,
  aiLaneOffset = 0,
  aiSkill = 0.92
): CarPhysicsState {
  // Staggered F1/GT starting grid slightly behind start line (t = 0.985..0.995)
  const row = Math.floor(gridIndex / 2);
  const col = gridIndex % 2 === 0 ? -1 : 1;
  const startT = (1 - 0.008 - row * 0.006 + 1) % 1;
  const sample = track.getSampleAtT(startT);
  const lateral = col * 2.8;
  const heading = Math.atan2(sample.tangent.x, sample.tangent.z);

  return {
    id,
    name,
    isPlayer,
    isAI,
    x: sample.point.x + sample.right.x * lateral,
    y: sample.point.y,
    z: sample.point.z + sample.right.z * lateral,
    heading,
    vx: 0,
    vz: 0,
    angularVelocity: 0,
    speedMs: 0,
    forwardSpeedMs: 0,
    lateralSpeedMs: 0,
    steerAngle: 0,
    wheelSpin: 0,
    rpm: 1100,
    gear: 1,
    nitro: 100,
    isBoosting: false,
    isBraking: false,
    isDrifting: false,
    driftIntensity: 0,
    offTrack: false,
    bodyPitch: 0,
    bodyRoll: 0,
    splineT: startT,
    lap: 1,
    maxSplineTThisLap: 0,
    lapStartTimeMs: 0,
    currentLapMs: 0,
    bestLapMs: null,
    totalRaceMs: 0,
    finished: false,
    totalProgress: startT - 1, // behind line at start
    lateralOffset: lateral,
    aiLaneOffset,
    aiSkill,
  };
}

export function stepCarPhysics(
  car: CarPhysicsState,
  input: DriverInput,
  specs: ComputedCarSpecs,
  track: BuiltTrack,
  weather: ActiveWeather,
  dt: number,
  raceTimeMs: number,
  totalLaps: number,
  isFreeRoam: boolean,
  hintTrackIdx?: number
): { result: PhysicsStepResult; projection: TrackProjection } {
  const weatherProf = WEATHER_PROFILES[weather];
  let wallImpact = 0;
  let lapCompleted = false;
  let completedLapMs: number | null = null;

  // 1. Project onto track spline
  const proj = track.projectToTrack(car.x, car.z, hintTrackIdx);
  const prevT = car.splineT;
  car.splineT = proj.t;
  car.lateralOffset = proj.lateralOffset;

  // Smooth ground height following
  car.y = proj.point.y;

  // Surface detection (Asphalt vs Curbs/Off-track)
  const absLat = Math.abs(proj.lateralOffset);
  const offTrack = absLat > track.roadHalfWidth + 0.85;
  car.offTrack = offTrack;

  const surfaceGrip = offTrack ? 0.62 : 1.0;
  const surfaceDrag = offTrack ? 2.4 : 1.0;

  // 2. Local car basis vectors (matching Three.js Y-up, +Z forward at heading=0)
  const sinH = Math.sin(car.heading);
  const cosH = Math.cos(car.heading);
  // Forward: (sinH, cosH); Left (+X local): (cosH, -sinH)
  const forwardSpeed = car.vx * sinH + car.vz * cosH;
  const lateralSpeed = car.vx * cosH - car.vz * sinH;

  // 3. Steering dynamics (speed-sensitive steering angle + weight transfer)
  const speedAbs = Math.hypot(car.vx, car.vz);
  const maxSteer = 0.56 / (1 + speedAbs * 0.028);
  const targetSteer = input.steer * maxSteer;
  const steerLerp = 1 - Math.exp(-10 * dt);
  car.steerAngle += (targetSteer - car.steerAngle) * steerLerp;

  // 4. Nitro Boost system
  const canBoost = input.boost && car.nitro > 2 && input.throttle > 0.1;
  car.isBoosting = canBoost;
  if (canBoost) {
    car.nitro = Math.max(0, car.nitro - 28 * dt);
  } else {
    car.nitro = Math.min(specs.nitroCapacity, car.nitro + 7.5 * dt);
  }

  // 5. Longitudinal Engine / Brake / Drag Forces
  const effectiveMaxSpeed = specs.topSpeedMs * (canBoost ? 1.15 : 1.0) * (offTrack ? 0.72 : 1.0);
  const speedRatio = Math.min(1.2, Math.abs(forwardSpeed) / effectiveMaxSpeed);

  // Determine gear & RPM
  let gear = 1;
  for (let g = 0; g < GEAR_RATIOS.length; g++) {
    const threshold = (g + 1) / GEAR_RATIOS.length;
    if (Math.abs(forwardSpeed) / specs.topSpeedMs > threshold * 0.86 && g < GEAR_RATIOS.length - 1) {
      gear = g + 2;
    }
  }
  car.gear = gear;
  const gearBandTop = (gear / GEAR_RATIOS.length) * specs.topSpeedMs;
  const gearBandBottom = ((gear - 1) / GEAR_RATIOS.length) * specs.topSpeedMs * 0.72;
  const rpmNorm = Math.max(
    0,
    Math.min(1, (Math.abs(forwardSpeed) - gearBandBottom) / Math.max(8, gearBandTop - gearBandBottom))
  );
  const targetRpm = 1150 + rpmNorm * 6950 + (input.throttle > 0.2 ? 450 : 0);
  car.rpm += (targetRpm - car.rpm) * (1 - Math.exp(-14 * dt));

  let longAccel = 0;
  const boostMult = canBoost ? specs.nitroThrust : 1.0;

  if (input.throttle > 0) {
    // Torque curve tapers smoothly near top speed
    const torqueFactor = Math.max(0.18, 1.08 - speedRatio * 0.82);
    longAccel += ((specs.engineForce * boostMult * input.throttle * torqueFactor) / specs.massKg);
  }

  // Braking or reverse
  car.isBraking = false;
  if (input.brake > 0) {
    if (forwardSpeed > 1.5) {
      car.isBraking = true;
      longAccel -= ((specs.brakeForce * weatherProf.brakeMultiplier * input.brake) / specs.massKg);
    } else {
      // Reverse gear
      longAccel -= (7.5 * input.brake);
    }
  }

  if (input.handbrake && speedAbs > 2) {
    car.isBraking = true;
    longAccel -= Math.sign(forwardSpeed) * 6.5;
  }

  // Aerodynamic drag + downforce + rolling resistance
  const aeroDrag = 0.0022 * weatherProf.dragMultiplier * surfaceDrag * forwardSpeed * Math.abs(forwardSpeed);
  const rollingRes = 0.65 * surfaceDrag * Math.sign(forwardSpeed) * Math.min(1, Math.abs(forwardSpeed));
  longAccel -= (aeroDrag + rollingRes);

  // 6. Lateral Grip, Weight Transfer & Drift Physics
  const downforceGripBonus = 1 + specs.downforceFactor * speedAbs * 0.35;
  const handbrakeGripPenalty = input.handbrake ? 0.42 : 1.0;
  // Braking shifts weight forward -> slightly looser rear for trail braking
  const weightTransferFactor = car.isBraking ? 0.86 : 1.0;

  const totalGrip =
    specs.lateralGrip *
    weatherProf.gripMultiplier *
    surfaceGrip *
    downforceGripBonus *
    handbrakeGripPenalty *
    weightTransferFactor;

  // Yaw rate from bicycle steering geometry
  const wheelbase = 2.65;
  const targetYawRate =
    speedAbs > 0.4
      ? (forwardSpeed / wheelbase) * Math.tan(car.steerAngle) * (input.handbrake ? 1.38 : 1.0)
      : 0;

  // Blend angular velocity with grip-limited turn rate
  const yawResponsiveness = Math.min(16, 6.5 * totalGrip);
  car.angularVelocity += (targetYawRate - car.angularVelocity) * (1 - Math.exp(-yawResponsiveness * dt));
  car.heading += car.angularVelocity * dt;

  // Recompute forward/lateral velocities after heading turn, then damp lateral slip via tire grip
  const nSin = Math.sin(car.heading);
  const nCos = Math.cos(car.heading);

  const newForward = forwardSpeed + longAccel * dt;
  // Lateral friction opposes lateral velocity; lower grip = more drift slide!
  const lateralDamp = Math.exp(-totalGrip * (input.handbrake ? 2.4 : 6.8) * dt);
  const newLateral = lateralSpeed * lateralDamp;

  // Storm crosswind lateral gust
  const windForce =
    weatherProf.windStrength > 0
      ? Math.sin(raceTimeMs * 0.0018 + car.x * 0.02) * weatherProf.windStrength * 2.4 * dt
      : 0;

  car.vx = newForward * nSin + (newLateral + windForce) * nCos;
  car.vz = newForward * nCos - (newLateral + windForce) * nSin;

  // Clamp reverse speed
  if (newForward < -18) {
    car.vx *= 18 / Math.abs(newForward);
    car.vz *= 18 / Math.abs(newForward);
  }

  // Integrate position
  car.x += car.vx * dt;
  car.z += car.vz * dt;

  car.forwardSpeedMs = newForward;
  car.lateralSpeedMs = newLateral;
  car.speedMs = Math.hypot(car.vx, car.vz);
  car.wheelSpin += (newForward / 0.36) * dt;

  // Drift detection
  const slipRatio = speedAbs > 6 ? Math.abs(newLateral) / speedAbs : 0;
  car.driftIntensity = Math.max(0, Math.min(1, (slipRatio - 0.14) * 2.6));
  car.isDrifting = car.driftIntensity > 0.18;

  // Suspension pitch & roll visual response
  const targetPitch = Math.max(-0.06, Math.min(0.06, -longAccel * 0.0024));
  const targetRoll = Math.max(
    -0.085,
    Math.min(0.085, (-car.angularVelocity * speedAbs * 0.0018) / specs.bodyRollResistance)
  );
  car.bodyPitch += (targetPitch - car.bodyPitch) * (1 - Math.exp(-10 * dt));
  car.bodyRoll += (targetRoll - car.bodyRoll) * (1 - Math.exp(-10 * dt));

  // 7. Track Guardrail Boundary Collision
  const maxAllowedOffset = track.wallHalfWidth - 1.1;
  const postProj = track.projectToTrack(car.x, car.z, proj.index);
  if (Math.abs(postProj.lateralOffset) > maxAllowedOffset) {
    const sign = Math.sign(postProj.lateralOffset);
    // Push back inside barrier
    const clampedOffset = sign * maxAllowedOffset;
    car.x = postProj.point.x + postProj.right.x * clampedOffset;
    car.z = postProj.point.z + postProj.right.z * clampedOffset;

    // Velocity along outward normal
    const vOut = car.vx * postProj.right.x * sign + car.vz * postProj.right.z * sign;
    if (vOut > 0) {
      wallImpact = Math.min(1, vOut / 24);
      // Reflect & damp energy
      car.vx -= postProj.right.x * sign * vOut * 1.35;
      car.vz -= postProj.right.z * sign * vOut * 1.35;
      car.vx *= 0.84;
      car.vz *= 0.84;
    }
  }

  // 8. Lap & Checkpoint Progress
  if (!isFreeRoam && !car.finished) {
    // Only count forward progression toward checkpoint
    if (car.splineT > 0.2 && car.splineT < 0.92 && car.splineT > car.maxSplineTThisLap) {
      car.maxSplineTThisLap = car.splineT;
    }

    // Crossing start/finish line forward (from >0.85 to <0.15)
    if (prevT > 0.85 && car.splineT < 0.15) {
      if (car.maxSplineTThisLap > 0.72) {
        // Completed a full valid lap!
        completedLapMs = raceTimeMs - car.lapStartTimeMs;
        if (car.bestLapMs === null || completedLapMs < car.bestLapMs) {
          car.bestLapMs = completedLapMs;
        }
        lapCompleted = true;
        car.lapStartTimeMs = raceTimeMs;
        car.maxSplineTThisLap = 0;

        if (car.lap >= totalLaps) {
          car.finished = true;
          car.totalRaceMs = raceTimeMs;
        } else {
          car.lap += 1;
        }
      } else if (car.totalProgress < 0) {
        // Initial launch crossing the start line onto Lap 1
        car.lapStartTimeMs = raceTimeMs;
      }
    }

    car.currentLapMs = raceTimeMs - car.lapStartTimeMs;
    if (!car.finished) {
      car.totalRaceMs = raceTimeMs;
    }

    // Compute continuous totalProgress for live standings
    const effectiveT =
      car.maxSplineTThisLap < 0.15 && car.splineT > 0.85
        ? car.splineT - 1 // still behind start line at launch
        : car.splineT;
    car.totalProgress = car.finished ? totalLaps + 2 : car.lap - 1 + effectiveT;
  }

  return {
    result: {
      wallImpact,
      lapCompleted,
      completedLapMs,
    },
    projection: postProj,
  };
}

export function resolveCarToCarCollisions(cars: CarPhysicsState[]): number {
  let maxImpact = 0;
  const minDist = 2.45;
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < minDist) {
        const nx = dx / dist;
        const nz = dz / dist;
        const overlap = (minDist - dist) * 0.5;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        const rvx = b.vx - a.vx;
        const rvz = b.vz - a.vz;
        const velAlongNormal = rvx * nx + rvz * nz;
        if (velAlongNormal < 0) {
          const impulse = -0.65 * velAlongNormal;
          a.vx -= nx * impulse;
          a.vz -= nz * impulse;
          b.vx += nx * impulse;
          b.vz += nz * impulse;
          if (a.isPlayer || b.isPlayer) {
            maxImpact = Math.max(maxImpact, Math.min(1, Math.abs(velAlongNormal) / 18));
          }
        }
      }
    }
  }
  return maxImpact;
}

export function computeAIInput(
  car: CarPhysicsState,
  track: BuiltTrack,
  weather: ActiveWeather
): DriverInput {
  const weatherFactor = WEATHER_PROFILES[weather].gripMultiplier;
  // Look ahead along track spline
  const lookAheadT = (car.splineT + 0.032) % 1;
  const farLookT = (car.splineT + 0.065) % 1;
  const nearSample = track.getSampleAtT(lookAheadT);
  const farSample = track.getSampleAtT(farLookT);

  const targetX = nearSample.point.x + nearSample.right.x * car.aiLaneOffset;
  const targetZ = nearSample.point.z + nearSample.right.z * car.aiLaneOffset;

  const dx = targetX - car.x;
  const dz = targetZ - car.z;
  const desiredHeading = Math.atan2(dx, dz);

  let angleDiff = desiredHeading - car.heading;
  while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
  while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;

  const steer = Math.max(-1, Math.min(1, angleDiff * 2.4));

  // Target corner speed based on upcoming curvature
  const upcomingCurve = Math.max(nearSample.curvature, farSample.curvature);
  const maxSafeSpeedMs = Math.max(
    24,
    (82 * car.aiSkill * (0.7 + 0.3 * weatherFactor)) / (1 + upcomingCurve * 9.5)
  );

  let throttle = car.aiSkill;
  let brake = 0;

  if (car.speedMs > maxSafeSpeedMs + 4) {
    throttle = 0;
    brake = Math.min(1, (car.speedMs - maxSafeSpeedMs) / 14);
  } else if (car.speedMs > maxSafeSpeedMs) {
    throttle = 0.25;
  }

  const boost = upcomingCurve < 0.05 && car.nitro > 45 && car.speedMs > 30;

  return {
    throttle,
    brake,
    steer,
    handbrake: false,
    boost,
  };
}
