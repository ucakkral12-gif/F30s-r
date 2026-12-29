export type GamePhase = 'title' | 'playing' | 'paused';

export type CameraMode = 'chase' | 'cockpit' | 'close' | 'hood' | 'orbit';

export type SurfaceType = 'asphalt' | 'shoulder' | 'grass';

export interface ControlInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1 (left) .. +1 (right)
  handbrake: boolean;
}

export interface VehicleState {
  // World position & orientation (Y-up, forward = (sin(yaw), 0, -cos(yaw)))
  x: number;
  y: number;
  z: number;
  yaw: number; // radians, 0 = facing -Z
  yawRate: number; // rad/s

  // Local-frame velocities (m/s)
  vx: number; // forward velocity (+ = forward, - = reverse)
  vy: number; // lateral velocity (+ = right, - = left)

  // Derived kinematics
  speedMs: number;
  speedKmh: number;
  steerAngle: number; // current front wheel angle (radians)
  slipAngleFront: number; // radians
  slipAngleRear: number; // radians
  bodySlipAngle: number; // radians

  // 6-speed manual drivetrain
  gear: number; // -1 = R, 0 = N, 1..6 = forward gears
  rpm: number; // engine RPM
  shiftTimer: number; // >0 while clutch disengaged / shifting
  shiftDirection: number; // +1 upshift, -1 downshift
  revLimiterHit: boolean;
  shiftUpPrompt: boolean;
  turboBoost: number; // 0..1 normalized
  throttleInput: number; // saved for pedal animation
  brakeInput: number; // saved for pedal animation
  handbrakeInput: boolean; // saved for lever animation

  // Weight transfer & chassis attitude
  longG: number; // longitudinal G (+ accel, - braking)
  latG: number; // lateral G (+ right turn)
  pitch: number; // radians (+ nose up on accel, - nose dive on brake)
  roll: number; // radians (+ lean left during right turn)

  // Assists & grip diagnostics
  dscEnabled: boolean;
  dscActive: boolean;
  absActive: boolean;
  surface: SurfaceType;
  rearGripUsage: number; // 0..1.5
  frontGripUsage: number; // 0..1.5
  isSkiddingRear: boolean;
  isSkiddingFront: boolean;
  brakeLightsOn: boolean;
  reverseLightsOn: boolean;

  // Wheel animation
  wheelSpin: number; // cumulative wheel angle (radians)
  wheelRadius: number;

  // Live performance timer (kronometre)
  launchState: 'idle' | 'timing' | 'done';
  launchTime: number;
  best0to100: number | null;
  last0to100: number | null;
  best0to200: number | null;
  last0to200: number | null;
  maxSpeedKmh: number;
  distanceMeters: number;

  // Track tracking
  trackIndex: number;
  trackDistance: number;
  lateralOffset: number;
  roadHeight: number;
  roadPitch: number;
  hitWall: boolean;
}

export interface HudSnapshot {
  speedKmh: number;
  rpm: number;
  gear: number;
  shiftActive: boolean;
  revLimiterHit: boolean;
  shiftUpPrompt: boolean;
  turboBoost: number;
  longG: number;
  latG: number;
  dscEnabled: boolean;
  dscActive: boolean;
  absActive: boolean;
  surface: SurfaceType;
  cameraMode: CameraMode;
  muted: boolean;
  best0to100: number | null;
  last0to100: number | null;
  best0to200: number | null;
  last0to200: number | null;
  launchState: 'idle' | 'timing' | 'done';
  launchTime: number;
  maxSpeedKmh: number;
  distanceKm: number;
  carX: number;
  carZ: number;
  carYaw: number;
  steerAngle: number;
  rearSlip: number;
  brakeOn: boolean;
}

export interface VehicleSpecs {
  massKg: number;
  wheelbaseM: number;
  cgToFrontM: number;
  cgToRearM: number;
  cgHeightM: number;
  trackWidthM: number;
  wheelRadiusM: number;
  maxSpeedKmh: number;
  maxSpeedMs: number;
  target0to100S: number;
  target0to200S: number;
  dragAreaCdA: number;
  airDensity: number;
  rollingCoeff: number;
  gearRatios: number[]; // 6-speed manual ratios (1..6)
  reverseRatio: number;
  finalDrive: number;
  idleRpm: number;
  redlineRpm: number;
}
