import { findClosestTrackPoint, START_POS, START_TRACK_INDEX } from './track';
import { ControlInput, SurfaceType, VehicleSpecs, VehicleState } from './types';

// Exact BMW F30 3 Series LCI M Sport specifications (6-Speed Manual):
//   0 -> 100 km/h : 7.80 s
//   0 -> 200 km/h : 28.40 s
//   Top speed     : 237.0 km/h (65.833 m/s)
export const VEHICLE_SPECS: VehicleSpecs = {
  massKg: 1520,
  wheelbaseM: 2.81,
  cgToFrontM: 1.35,
  cgToRearM: 1.46,
  cgHeightM: 0.51,
  trackWidthM: 1.54,
  wheelRadiusM: 0.328,
  maxSpeedKmh: 237,
  maxSpeedMs: 237 / 3.6, // 65.8333 m/s
  target0to100S: 7.8,
  target0to200S: 28.4,
  dragAreaCdA: 0.594,
  airDensity: 1.225,
  rollingCoeff: 0.013,
  // Authentic BMW F30 6-speed manual (GS6-17BG / ZF S6-37) gear ratios
  // Top speeds per gear @ 6700 RPM:
  //   1st: ~58 km/h | 2nd: ~103 km/h | 3rd: ~151 km/h | 4th: ~198 km/h | 5th: ~233 km/h | 6th: 237 km/h+
  gearRatios: [4.11, 2.315, 1.542, 1.179, 1.0, 0.846],
  reverseRatio: 3.727,
  finalDrive: 3.42,
  idleRpm: 760,
  redlineRpm: 6700,
};

const GRAVITY = 9.81;
const AERO_DRAG_K = 0.5 * VEHICLE_SPECS.airDensity * VEHICLE_SPECS.dragAreaCdA; // 0.363825
const ROLL_FORCE_BASE = VEHICLE_SPECS.rollingCoeff * VEHICLE_SPECS.massKg * GRAVITY; // 193.85 N

/**
 * Maximum road speed (m/s) allowed at redline in the given gear.
 */
export function getGearMaxSpeedMs(gear: number): number {
  const { gearRatios, reverseRatio, finalDrive, wheelRadiusM, redlineRpm } = VEHICLE_SPECS;
  const wheelCirc = 2 * Math.PI * wheelRadiusM;
  if (gear === -1) {
    return (redlineRpm / 60) / (reverseRatio * finalDrive) * wheelCirc * 0.55; // ~45 km/h reverse limit
  }
  if (gear <= 0 || gear > gearRatios.length) return 0;
  return (redlineRpm / 60) / (gearRatios[gear - 1] * finalDrive) * wheelCirc;
}

/**
 * Calibrated wheel drive force curve (N) as a function of forward speed (m/s).
 * Engineered so a clean full-throttle manual run (upshifting near redline) yields:
 *   0 -> 100 km/h in ~7.80 s
 *   0 -> 200 km/h in ~28.40 s
 *   Top speed    = 237.0 km/h (65.833 m/s)
 */
export function computeDriveForce(speedMs: number, gear = 1): number {
  if (gear === 0) return 0;
  const v = Math.max(0, speedMs);
  const vMax = VEHICLE_SPECS.maxSpeedMs;
  const dragAtVmax = AERO_DRAG_K * vMax * vMax + ROLL_FORCE_BASE;

  if (v >= vMax + 0.01) {
    return 0;
  }

  const launchTorqueCap = 6105;
  const midPowerW = 130400;

  // Taper smoothly above 200 km/h down toward realistic high-speed pull to 237 km/h
  const taperStart = 56.0;
  let effectivePower = midPowerW;
  if (v > taperStart) {
    const t = Math.min(1, (v - taperStart) / (vMax - taperStart));
    const s = t * t * (3 - 2 * t);
    const vMaxApproachPower = dragAtVmax * vMax * 1.045;
    effectivePower = midPowerW + (vMaxApproachPower - midPowerW) * s;
  }

  // Slight realistic torque penalty if lugging in a tall gear at very low speed
  let gearTorqueMult = 1.0;
  if (gear >= 4 && v < 12) gearTorqueMult = 0.45;
  else if (gear === 3 && v < 8) gearTorqueMult = 0.65;
  else if (gear === 2 && v < 4) gearTorqueMult = 0.80;

  const rawPowerForce = effectivePower / Math.max(v, 11.5);
  const lowSpeedRamp = 0.88 + 0.12 * Math.min(1, v / 7.5);
  let force = Math.min(launchTorqueCap * lowSpeedRamp, rawPowerForce) * gearTorqueMult;

  // Authentic BMW electronic top-speed governor right at 237.0 km/h
  const govStart = vMax - 0.25;
  if (v > govStart) {
    const ratio = Math.min(1, (v - govStart) / 0.25);
    force = force + (dragAtVmax - force) * ratio;
  }

  return Math.max(0, force);
}

/**
 * Pure manual RPM calculation for the currently engaged gear (NO auto-shifting!).
 */
export function computeManualRpm(
  vx: number,
  gear: number,
  throttle: number,
  currentRpm: number
): { rpm: number; hitLimiter: boolean; shiftUpPrompt: boolean } {
  const { gearRatios, reverseRatio, finalDrive, wheelRadiusM, idleRpm, redlineRpm } = VEHICLE_SPECS;

  // In Neutral: engine revs freely proportional to throttle!
  if (gear === 0) {
    const freeTarget = idleRpm + throttle * (redlineRpm - idleRpm);
    const rpm = currentRpm + (freeTarget - currentRpm) * 0.18;
    return {
      rpm: Math.min(redlineRpm, Math.max(idleRpm, rpm)),
      hitLimiter: rpm >= redlineRpm - 60 && throttle > 0.2,
      shiftUpPrompt: false,
    };
  }

  const ratio = gear === -1 ? reverseRatio : gearRatios[Math.max(0, Math.min(gearRatios.length - 1, gear - 1))];
  const speedForGear = gear === -1 ? Math.max(0, -vx) : Math.max(0, vx);
  const wheelRps = speedForGear / (2 * Math.PI * wheelRadiusM);
  const rawRpm = wheelRps * ratio * finalDrive * 60;

  // Slight clutch slip off the line in 1st or R so engine never stalls below idle
  const speedKmh = speedForGear * 3.6;
  const clutchFloor =
    gear === 1 || gear === -1
      ? idleRpm + throttle * 1600 * Math.max(0, 1 - speedKmh / 20)
      : idleRpm;

  const targetRpm = Math.max(clutchFloor, rawRpm);
  const hitLimiter = targetRpm >= redlineRpm - 40 && gear !== -1;
  const shiftUpPrompt = gear >= 1 && gear < 6 && targetRpm >= 6050;

  return {
    rpm: Math.min(redlineRpm, targetRpm),
    hitLimiter,
    shiftUpPrompt,
  };
}

/**
 * Manual shift helpers (-1 = R, 0 = N, 1..6 = forward gears).
 */
export function shiftGearUp(state: VehicleState): boolean {
  if (state.gear >= 6) return false;
  // Disallow shifting straight from R to 1 while reversing fast? Allow R -> N cleanly
  state.gear += 1;
  state.shiftTimer = 0.16;
  state.shiftDirection = 1;
  return true;
}

export function shiftGearDown(state: VehicleState): boolean {
  if (state.gear <= -1) return false;
  // Prevent slamming into Reverse while moving fast forward (> 15 km/h)
  if (state.gear === 0 && state.vx > 4.2) return false;
  state.gear -= 1;
  state.shiftTimer = 0.16;
  state.shiftDirection = -1;
  return true;
}

export function setManualGear(state: VehicleState, targetGear: number): boolean {
  const clamped = Math.max(-1, Math.min(6, Math.round(targetGear)));
  if (clamped === state.gear) return false;
  if (clamped === -1 && state.vx > 4.2) return false;
  state.shiftDirection = clamped > state.gear ? 1 : -1;
  state.gear = clamped;
  state.shiftTimer = 0.16;
  return true;
}

/**
 * Pacejka Magic Formula inspired lateral tire force curve.
 */
export function tireLateralForce(slipAngleRad: number, normalLoadN: number, mu: number): number {
  const B = 9.8;
  const C = 1.32;
  const E = -0.45;
  const D = mu * normalLoadN;

  const ba = B * slipAngleRad;
  const f = D * Math.sin(C * Math.atan(ba - E * (ba - Math.atan(ba))));
  return -f;
}

export function createInitialVehicleState(dscEnabled = true): VehicleState {
  return {
    x: START_POS.x,
    y: START_POS.y,
    z: START_POS.z,
    yaw: START_POS.yaw,
    yawRate: 0,
    vx: 0,
    vy: 0,
    speedMs: 0,
    speedKmh: 0,
    steerAngle: 0,
    slipAngleFront: 0,
    slipAngleRear: 0,
    bodySlipAngle: 0,
    gear: 1, // Starts in 1st gear ready to launch (strictly manual!)
    rpm: VEHICLE_SPECS.idleRpm,
    shiftTimer: 0,
    shiftDirection: 0,
    revLimiterHit: false,
    shiftUpPrompt: false,
    turboBoost: 0,
    throttleInput: 0,
    brakeInput: 0,
    handbrakeInput: false,
    longG: 0,
    latG: 0,
    pitch: 0,
    roll: 0,
    dscEnabled,
    dscActive: false,
    absActive: false,
    surface: 'asphalt',
    rearGripUsage: 0,
    frontGripUsage: 0,
    isSkiddingRear: false,
    isSkiddingFront: false,
    brakeLightsOn: false,
    reverseLightsOn: false,
    wheelSpin: 0,
    wheelRadius: VEHICLE_SPECS.wheelRadiusM,
    launchState: 'idle',
    launchTime: 0,
    best0to100: null,
    last0to100: null,
    best0to200: null,
    last0to200: null,
    maxSpeedKmh: 0,
    distanceMeters: 0,
    trackIndex: START_TRACK_INDEX,
    trackDistance: 0,
    lateralOffset: 0,
    roadHeight: 0,
    roadPitch: 0,
    hitWall: false,
  };
}

export function resetVehiclePosition(state: VehicleState): void {
  const fresh = createInitialVehicleState(state.dscEnabled);
  fresh.best0to100 = state.best0to100;
  fresh.best0to200 = state.best0to200;
  fresh.maxSpeedKmh = state.maxSpeedKmh;
  Object.assign(state, fresh);
}

/**
 * Pure fixed-timestep physics step with strictly MANUAL 6-speed transmission.
 */
export function stepVehiclePhysics(
  state: VehicleState,
  input: ControlInput,
  dt: number,
  ignoreTrackBounds = false
): void {
  const clampedDt = Math.min(Math.max(dt, 0.0001), 0.05);
  const { massKg, cgToFrontM, cgToRearM, cgHeightM, wheelbaseM } = VEHICLE_SPECS;

  const throttle = Math.min(1, Math.max(0, input.throttle));
  const brake = Math.min(1, Math.max(0, input.brake));
  const steerInput = Math.min(1, Math.max(-1, input.steer));
  const handbrake = input.handbrake;

  state.throttleInput = throttle;
  state.brakeInput = brake;
  state.handbrakeInput = handbrake;

  // Query track surface & elevation
  let surface: SurfaceType = 'asphalt';
  let roadHeight = 0;
  let roadPitch = 0;
  if (!ignoreTrackBounds) {
    const info = findClosestTrackPoint(state.x, state.z, state.trackIndex);
    state.trackIndex = info.index;
    state.trackDistance = info.s;
    state.lateralOffset = info.lateralOffset;
    surface = info.surface;
    roadHeight = info.point.y + 0.02;
    const targetRoadPitch = Math.asin(Math.max(-0.25, Math.min(0.25, info.point.ty)));
    roadPitch = state.roadPitch + (targetRoadPitch - state.roadPitch) * (1 - Math.exp(-12 * clampedDt));
  }
  state.surface = surface;
  state.roadHeight = roadHeight;
  state.roadPitch = roadPitch;

  const surfaceMu = surface === 'asphalt' ? 1.18 : surface === 'shoulder' ? 0.92 : 0.68;
  const surfaceRollMult = surface === 'asphalt' ? 1.0 : surface === 'shoulder' ? 1.8 : 4.2;

  // Smooth speed-sensitive steering rack (calm & planted at 150-237 km/h on keyboard!)
  const absVx = Math.abs(state.vx);
  const maxSteerDeg = 28.0 / (1 + absVx * 0.092);
  const targetSteerAngle = steerInput * (maxSteerDeg * Math.PI) / 180;
  const steerRate = steerInput === 0 ? 10.0 : 5.0;
  state.steerAngle += (targetSteerAngle - state.steerAngle) * Math.min(1, steerRate * clampedDt);

  // Dynamic normal loads with longitudinal weight transfer
  const staticFrontN = massKg * GRAVITY * (cgToRearM / wheelbaseM);
  const staticRearN = massKg * GRAVITY * (cgToFrontM / wheelbaseM);
  const weightTransferN = (massKg * state.longG * GRAVITY * cgHeightM) / wheelbaseM;
  const fzFront = Math.max(1200, staticFrontN - weightTransferN);
  const fzRear = Math.max(1200, staticRearN + weightTransferN);

  // Advance clutch shift timer (brief torque cut during gear change)
  state.shiftTimer = Math.max(0, state.shiftTimer - clampedDt);
  const clutchCut = state.shiftTimer > 0.04 ? 0.15 : 1.0;

  // Longitudinal drive & braking forces (pure manual gear behavior!)
  let fxDrive = 0;
  let fxBrake = 0;
  const maxGearSpeed = getGearMaxSpeedMs(state.gear);

  if (state.gear === -1) {
    // Reverse gear engaged: throttle drives backward!
    if (state.vx > -maxGearSpeed) {
      fxDrive = -throttle * 3900 * clutchCut;
    }
    const maxBrakeN = massKg * GRAVITY * (surfaceMu * 1.04);
    fxBrake = brake * maxBrakeN;
    if (handbrake) fxBrake += massKg * GRAVITY * 0.36;
  } else if (state.gear === 0) {
    // Neutral: free revving, no wheel drive!
    fxDrive = 0;
    const maxBrakeN = massKg * GRAVITY * (surfaceMu * 1.04);
    fxBrake = brake * maxBrakeN;
    if (handbrake) fxBrake += massKg * GRAVITY * 0.36;
  } else {
    // Forward gears 1..6: respect each gear's hard redline speed ceiling!
    if (state.vx >= maxGearSpeed) {
      // Hitting rev limiter in current gear — must shift up manually!
      fxDrive = 0;
    } else {
      // Gentle rev-limiter cut in the final 0.4 m/s before redline
      const nearLimit = Math.max(0, Math.min(1, (maxGearSpeed - state.vx) / 0.45));
      fxDrive = throttle * computeDriveForce(state.vx, state.gear) * clutchCut * nearLimit;
    }

    const maxBrakeN = massKg * GRAVITY * (surfaceMu * 1.04);
    fxBrake = brake * maxBrakeN;
    state.absActive = brake > 0.78 && state.vx > 6.5;

    if (handbrake && state.vx > 0.5) {
      fxBrake += massKg * GRAVITY * 0.36;
    }
  }

  state.brakeLightsOn = brake > 0.08 || handbrake;
  state.reverseLightsOn = state.gear === -1;

  // Aero & rolling resistance
  const fxAero = AERO_DRAG_K * state.vx * Math.abs(state.vx);
  const fxRoll = absVx > 0.08 ? Math.sign(state.vx) * ROLL_FORCE_BASE * surfaceRollMult : 0;

  // Gear-dependent engine braking when off throttle
  const engBrakeFactor = state.gear === 0 ? 0 : Math.max(0.5, (7 - Math.abs(state.gear)) * 0.28);
  const fxEngineBrake =
    throttle < 0.04 && absVx > 1.0 && state.gear !== 0
      ? Math.sign(state.vx) * (180 + absVx * 6.5) * engBrakeFactor
      : 0;

  const fxGrade = ignoreTrackBounds ? 0 : massKg * GRAVITY * Math.sin(roadPitch) * 0.45;

  let fxNet = fxDrive - fxAero - fxRoll - fxEngineBrake - fxGrade;
  if (state.vx > 0.01) {
    fxNet -= fxBrake;
  } else if (state.vx < -0.01) {
    fxNet += fxBrake;
  }

  // Hold car still cleanly at standstill when off gas or braking
  if (absVx < 0.16 && (throttle < 0.05 || state.gear === 0) && (brake > 0.05 || handbrake || throttle < 0.05)) {
    state.vx = 0;
    state.vy *= 0.85;
    state.yawRate *= 0.8;
    fxNet = 0;
  }

  // Tire slip angles & lateral handling physics (Dynamic Bicycle Model — planted & forgiving)
  const muFront = surfaceMu * 1.02;
  const muRear = handbrake ? surfaceMu * 0.45 : surfaceMu * 1.12;

  let fyFront = 0;
  let fyRear = 0;
  let alphaF = 0;
  let alphaR = 0;
  let dscActive = false;

  if (absVx > 0.65 || Math.abs(state.vy) > 0.25) {
    const vLongEff = Math.max(absVx, 1.5) * (state.vx >= 0 ? 1 : -1);
    const slipSign = state.vx >= 0 ? 1 : -1;

    alphaF = Math.atan2(state.vy + cgToFrontM * state.yawRate, Math.abs(vLongEff)) - state.steerAngle * slipSign;
    alphaR = Math.atan2(state.vy - cgToRearM * state.yawRate, Math.abs(vLongEff));

    const rearDriveRatio = Math.min(0.82, Math.abs(fxDrive) / Math.max(1, muRear * fzRear));
    const rearLatScale = Math.sqrt(Math.max(0.62, 1 - rearDriveRatio * rearDriveRatio * 0.36));

    const frontBrakeRatio = Math.min(0.82, Math.abs(fxBrake * 0.65) / Math.max(1, muFront * fzFront));
    const frontLatScale = Math.sqrt(Math.max(0.62, 1 - frontBrakeRatio * frontBrakeRatio * 0.34));

    fyFront = tireLateralForce(alphaF, fzFront, muFront * frontLatScale);
    fyRear = tireLateralForce(alphaR, fzRear, muRear * rearLatScale);

    if (state.dscEnabled) {
      const desiredYawRate = (state.vx * Math.tan(state.steerAngle)) / wheelbaseM;
      const yawErr = state.yawRate - desiredYawRate;
      const bodySlip = Math.atan2(state.vy, Math.max(absVx, 2.0));

      if (Math.abs(yawErr) > 0.085 || Math.abs(bodySlip) > 0.06) {
        dscActive = true;
        state.yawRate -= yawErr * Math.min(1, 9.5 * clampedDt);
        state.vy *= Math.exp(-3.6 * clampedDt);
        fxNet -= Math.sign(state.vx) * Math.min(480, Math.abs(bodySlip) * 1800);
        fyRear *= 1.24;
      }
    }
  } else {
    state.yawRate *= 0.82;
  }

  state.slipAngleFront = alphaF;
  state.slipAngleRear = alphaR;
  state.dscActive = dscActive;

  const izz = 2650;
  const fyFrontRot = fyFront * Math.cos(state.steerAngle);
  const fyNet = fyFrontRot + fyRear;
  const yawTorque = cgToFrontM * fyFrontRot - cgToRearM * fyRear;

  const ax = fxNet / massKg + state.vy * state.yawRate;
  const ay = fyNet / massKg - state.vx * state.yawRate;
  const yawAccel = yawTorque / izz;

  const prevVx = state.vx;
  state.vx += ax * clampedDt;
  state.vy += ay * clampedDt;
  state.yawRate += yawAccel * clampedDt;

  if (state.vx > VEHICLE_SPECS.maxSpeedMs + 0.02) {
    state.vx = VEHICLE_SPECS.maxSpeedMs;
  }
  if (prevVx > 0 && state.vx < 0 && throttle < 0.05 && brake > 0.05) {
    state.vx = 0;
  }

  if (absVx < 2.5 && !handbrake) {
    state.vy *= Math.exp(-10.5 * clampedDt);
    state.yawRate *= Math.exp(-7.5 * clampedDt);
  }
  // Natural aerodynamic/chassis stability damping for calm highway straight-line tracking
  state.yawRate *= Math.exp(-1.15 * clampedDt);
  if (!handbrake && steerInput === 0 && state.dscEnabled) {
    state.vy *= Math.exp(-2.8 * clampedDt);
  }

  state.yaw += state.yawRate * clampedDt;
  const sinY = Math.sin(state.yaw);
  const cosY = Math.cos(state.yaw);
  const worldVx = state.vx * sinY + state.vy * cosY;
  const worldVz = -state.vx * cosY + state.vy * sinY;

  state.x += worldVx * clampedDt;
  state.z += worldVz * clampedDt;
  state.y = roadHeight;
  state.distanceMeters += Math.hypot(worldVx, worldVz) * clampedDt;

  // Realistic glancing W-beam guardrail deflection & slight fishtail sway ("savrulma")
  state.hitWall = false;
  if (!ignoreTrackBounds) {
    const after = findClosestTrackPoint(state.x, state.z, state.trackIndex);
    if (after.wallClamped) {
      state.hitWall = true;
      const sign = after.lateralOffset >= 0 ? 1 : -1;
      const nx = after.point.rx * sign;
      const nz = after.point.rz * sign;
      const tx = after.point.tx;
      const tz = after.point.tz;

      // Nudge slightly inside wall boundary so car clears the clamp cleanly on next step
      state.x = after.clampedX - nx * 0.03;
      state.z = after.clampedZ - nz * 0.03;

      const vn = worldVx * nx + worldVz * nz;
      const vt = worldVx * tx + worldVz * tz;
      const speedMag = Math.max(0.5, Math.hypot(worldVx, worldVz));

      if (vn > 1.2) {
        // Discrete glancing impact: lose only a modest fraction of speed + rebound off flexible barrier
        const impactSeverity = Math.min(1, vn / Math.max(8, speedMag));
        const retainFactor = Math.max(0.88, 0.98 - 0.10 * impactSeverity);
        const newVt = vt * retainFactor;
        const newVn = -Math.min(7.5, Math.max(2.4, vn * 0.48));

        const newWorldVx = tx * newVt + nx * newVn;
        const newWorldVz = tz * newVt + nz * newVn;

        // Slightly redirect nose away from barrier so bumper slides off cleanly instead of snagging
        const dirSign = vt >= -0.5 ? 1 : -1;
        const fwdIntoWall = sinY * nx - cosY * nz;
        if (fwdIntoWall > 0) {
          state.yaw -= sign * dirSign * Math.min(0.18, fwdIntoWall * 0.72);
        }
        const sY2 = Math.sin(state.yaw);
        const cY2 = Math.cos(state.yaw);

        // Convert reflected world velocity back into car-local (vx, vy)
        state.vx = newWorldVx * sY2 - newWorldVz * cY2;
        state.vy = newWorldVx * cY2 + newWorldVz * sY2;

        // Kick nose away from barrier + lively controllable tail sway ("savrulma")
        const kick = -sign * dirSign * Math.min(0.88, 0.36 + impactSeverity * 0.72);
        state.yawRate = state.yawRate * 0.25 + kick;
        state.roll += sign * Math.min(0.055, 0.015 + impactSeverity * 0.045);
      } else {
        // Light ongoing rail scrape: tiny friction loss while gliding along barrier (never freezes!)
        const scrapeDrag = Math.exp(-0.35 * clampedDt);
        const newVt = vt * scrapeDrag;
        const newVn = Math.min(vn, -0.8);
        const newWorldVx = tx * newVt + nx * newVn;
        const newWorldVz = tz * newVt + nz * newVn;
        state.vx = newWorldVx * sinY - newWorldVz * cosY;
        state.vy = newWorldVx * cosY + newWorldVz * sinY;
        state.yawRate += -sign * 0.22 * clampedDt;
      }
    }
    state.trackIndex = after.index;
    state.trackDistance = after.s;
    state.lateralOffset = after.lateralOffset;
    state.y = after.point.y + 0.02;
  }

  state.speedMs = Math.hypot(state.vx, state.vy);
  state.speedKmh = state.speedMs * 3.6;
  state.bodySlipAngle = state.speedMs > 1.0 ? Math.atan2(state.vy, Math.max(Math.abs(state.vx), 0.5)) : 0;

  if (state.speedKmh > state.maxSpeedKmh) {
    state.maxSpeedKmh = state.speedKmh;
  }

  const rawLongG = (fxNet / massKg) / GRAVITY;
  const rawLatG = (fyNet / massKg) / GRAVITY;
  const gSmooth = 1 - Math.exp(-10 * clampedDt);
  state.longG += (rawLongG - state.longG) * gSmooth;
  state.latG += (rawLatG - state.latG) * gSmooth;

  const targetPitch = Math.max(-0.045, Math.min(0.032, state.longG * 0.038));
  const targetRoll = Math.max(-0.068, Math.min(0.068, -state.latG * 0.048));
  const suspSmooth = 1 - Math.exp(-9 * clampedDt);
  state.pitch += (targetPitch - state.pitch) * suspSmooth;
  state.roll += (targetRoll - state.roll) * suspSmooth;

  state.frontGripUsage = Math.min(1.5, Math.abs(fyFront) / Math.max(1, muFront * fzFront));
  state.rearGripUsage = Math.min(1.5, Math.abs(fyRear) / Math.max(1, muRear * fzRear));
  state.isSkiddingRear =
    state.speedMs > 3.0 &&
    (Math.abs(alphaR) > 0.125 || handbrake || (state.rearGripUsage > 0.94 && Math.abs(alphaR) > 0.08));
  state.isSkiddingFront =
    state.speedMs > 3.0 && (Math.abs(alphaF) > 0.145 || (state.absActive && brake > 0.85));

  // Pure manual RPM & rev-limiter simulation
  const { rpm, hitLimiter, shiftUpPrompt } = computeManualRpm(state.vx, state.gear, throttle, state.rpm);
  state.rpm += (rpm - state.rpm) * Math.min(1, 14 * clampedDt);
  state.revLimiterHit = hitLimiter;
  state.shiftUpPrompt = shiftUpPrompt;

  // Turbo boost spool
  const targetBoost =
    state.gear !== 0 && throttle > 0.25 && !hitLimiter
      ? throttle * (0.45 + 0.55 * (state.rpm / VEHICLE_SPECS.redlineRpm))
      : 0;
  state.turboBoost += (targetBoost - state.turboBoost) * Math.min(1, 4.5 * clampedDt);

  state.wheelSpin += (state.vx / state.wheelRadius) * clampedDt;

  // Automatic 0-100 & 0-200 kronometre
  if (state.launchState === 'idle') {
    if (state.vx > 0.35 && throttle > 0.3) {
      state.launchState = 'timing';
      state.launchTime = 0;
      state.last0to100 = null;
      state.last0to200 = null;
    }
  } else if (state.launchState === 'timing') {
    state.launchTime += clampedDt;
    if (state.last0to100 === null && state.speedKmh >= 100) {
      state.last0to100 = state.launchTime;
      if (state.best0to100 === null || state.launchTime < state.best0to100) {
        state.best0to100 = state.launchTime;
      }
    }
    if (state.last0to200 === null && state.speedKmh >= 200) {
      state.last0to200 = state.launchTime;
      if (state.best0to200 === null || state.launchTime < state.best0to200) {
        state.best0to200 = state.launchTime;
      }
      state.launchState = 'done';
    }
    if (state.speedKmh < 1.5 && state.launchTime > 0.8) {
      state.launchState = 'idle';
      state.launchTime = 0;
    }
  } else if (state.launchState === 'done') {
    if (state.speedKmh < 3.0) {
      state.launchState = 'idle';
      state.launchTime = 0;
    }
  }
}
