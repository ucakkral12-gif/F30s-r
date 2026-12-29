import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialVehicleState,
  getGearMaxSpeedMs,
  shiftGearDown,
  shiftGearUp,
  stepVehiclePhysics,
  VEHICLE_SPECS,
} from './physics';
import { findClosestTrackPoint, START_POS, TRACK_LENGTH, TRACK_POINTS } from './track';

test('manual 6-speed run hits 0-100 in 7.8s, 0-200 in 28.4s, and top speed 237 km/h', () => {
  const car = createInitialVehicleState(true);
  const dt = 1 / 120;
  let t100 = -1;
  let t200 = -1;
  let maxKmh = 0;

  for (let i = 0; i < 120 * 95; i++) {
    // Player shifts manually right near redline (6550 rpm)
    if (car.gear < 6 && car.shiftTimer <= 0 && car.rpm >= 6550) {
      shiftGearUp(car);
    }
    stepVehiclePhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, dt, true);
    const t = (i + 1) * dt;
    if (t100 < 0 && car.speedKmh >= 100) t100 = t;
    if (t200 < 0 && car.speedKmh >= 200) t200 = t;
    if (car.speedKmh > maxKmh) maxKmh = car.speedKmh;
  }

  console.log(`Measured 0-100: ${t100.toFixed(3)}s | 0-200: ${t200.toFixed(3)}s | Vmax: ${maxKmh.toFixed(2)} km/h | Final gear: ${car.gear}`);

  assert.ok(t100 > 0, 'car must reach 100 km/h');
  assert.ok(t200 > 0, 'car must reach 200 km/h');
  assert.ok(
    Math.abs(t100 - VEHICLE_SPECS.target0to100S) <= 0.12,
    `0-100 expected ~7.80s, got ${t100.toFixed(3)}s`
  );
  assert.ok(
    Math.abs(t200 - VEHICLE_SPECS.target0to200S) <= 0.3,
    `0-200 expected ~28.40s, got ${t200.toFixed(3)}s`
  );
  assert.ok(
    Math.abs(maxKmh - VEHICLE_SPECS.maxSpeedKmh) <= 0.25,
    `Vmax expected ~237.0 km/h, got ${maxKmh.toFixed(2)} km/h`
  );
});

test('manual transmission does NOT auto-shift past 1st gear redline', () => {
  const car = createInitialVehicleState(true);
  for (let i = 0; i < 120 * 6; i++) {
    stepVehiclePhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 1 / 120, true);
  }
  assert.equal(car.gear, 1, 'car must stay strictly in 1st gear until player shifts');
  assert.equal(car.shiftUpPrompt, true, 'shift-up prompt should activate near redline');
  const firstMaxKmh = getGearMaxSpeedMs(1) * 3.6;
  assert.ok(car.speedKmh <= firstMaxKmh + 0.5, `speed must stop at 1st gear redline (~${firstMaxKmh.toFixed(0)} km/h)`);

  // Shifting up manually unlocks 2nd gear
  assert.equal(shiftGearUp(car), true);
  assert.equal(car.gear, 2);
});

test('neutral revs freely without moving and reverse prevents slamming while fast', () => {
  const car = createInitialVehicleState(true);
  assert.equal(shiftGearDown(car), true); // 1 -> N
  assert.equal(car.gear, 0);
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(car, { throttle: 1, brake: 0, steer: 0, handbrake: false }, 1 / 60, true);
  }
  assert.ok(car.speedKmh < 0.2, 'car must not accelerate in Neutral');
  assert.ok(car.rpm > 3500, 'engine must rev freely in Neutral');

  // High speed reverse lockout check
  car.vx = 18;
  assert.equal(shiftGearDown(car), false, 'must block slamming into Reverse at speed');
});

test('braking from 100 km/h decelerates smoothly with ABS', () => {
  const car = createInitialVehicleState(true);
  car.gear = 3;
  car.vx = 100 / 3.6;
  car.speedMs = car.vx;
  car.speedKmh = 100;
  let sawAbs = false;
  const startZ = car.z;

  for (let i = 0; i < 120 * 5; i++) {
    stepVehiclePhysics(car, { throttle: 0, brake: 1, steer: 0, handbrake: false }, 1 / 120, true);
    if (car.absActive) sawAbs = true;
    if (car.vx <= 0.05) break;
  }

  const stoppingDist = Math.abs(car.z - startZ);
  assert.equal(sawAbs, true, 'ABS should activate under hard braking');
  assert.ok(stoppingDist > 26 && stoppingDist < 48);
});

test('steering induces realistic yaw rate, lateral G, and body roll', () => {
  const car = createInitialVehicleState(true);
  car.gear = 3;
  car.vx = 25;
  for (let i = 0; i < 60; i++) {
    stepVehiclePhysics(car, { throttle: 0.3, brake: 0, steer: 0.85, handbrake: false }, 1 / 60, true);
  }
  assert.ok(car.yawRate > 0.15);
  assert.ok(Math.abs(car.roll) > 0.01);
  assert.ok(Math.abs(car.latG) > 0.25);
});

test('track starts on flat dead-straight highway with barrier containment', () => {
  assert.ok(TRACK_LENGTH > 5500);
  assert.ok(TRACK_POINTS.length > 300);
  const info = findClosestTrackPoint(START_POS.x, START_POS.z);
  assert.equal(info.surface, 'asphalt');
  assert.equal(info.point.y, 0);
  assert.equal(findClosestTrackPoint(START_POS.x + 25, START_POS.z).wallClamped, true);
});

test('track height interpolation is continuous with zero step jumps on hills', () => {
  let prevY = TRACK_POINTS[0].y;
  let maxStepY = 0;
  let maxElevation = 0;
  let hint = 0;
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i++) {
    const a = TRACK_POINTS[i];
    const b = TRACK_POINTS[(i + 1) % n];
    // Sample every 10% across each spline segment (sub-meter spacing)
    for (let k = 1; k <= 10; k++) {
      const f = k / 10;
      const sx = a.x + (b.x - a.x) * f;
      const sz = a.z + (b.z - a.z) * f;
      const info = findClosestTrackPoint(sx, sz, hint);
      hint = info.index;
      const dy = Math.abs(info.point.y - prevY);
      if (dy > maxStepY) maxStepY = dy;
      if (info.point.y > maxElevation) maxElevation = info.point.y;
      prevY = info.point.y;
    }
  }
  assert.ok(maxElevation > 10, `expected hilly loop > 10m, got ${maxElevation.toFixed(2)}m`);
  assert.ok(maxStepY < 0.08, `elevation must vary smoothly with no discrete bounces; max step = ${maxStepY.toFixed(4)}m`);
});

test('guardrail impact preserves speed with glancing deflection and slight sway instead of stopping', () => {
  const car = createInitialVehicleState(true);
  car.gear = 5;
  car.x = 7.9; // right next to right guardrail (wallLimit = 8.05)
  car.z = -120;
  car.yaw = 0.22; // ~12.6 deg angle into the right barrier
  car.vx = 50; // 180 km/h
  car.speedMs = 50;
  car.speedKmh = 180;

  let hitCount = 0;
  let maxAbsYawRate = 0;
  let minSpeedKmh = 180;
  for (let i = 0; i < 120 * 1.0; i++) {
    stepVehiclePhysics(car, { throttle: 0.4, brake: 0, steer: 0, handbrake: false }, 1 / 120, false);
    if (car.hitWall) hitCount++;
    if (Math.abs(car.yawRate) > maxAbsYawRate) maxAbsYawRate = Math.abs(car.yawRate);
    if (car.speedKmh < minSpeedKmh) minSpeedKmh = car.speedKmh;
  }

  assert.ok(hitCount >= 1, 'car should collide with right guardrail');
  assert.ok(minSpeedKmh > 135, `glancing barrier hit must keep most speed (>135 km/h), dropped to ${minSpeedKmh.toFixed(1)} km/h`);
  assert.ok(car.speedKmh > 140, `car should continue gliding forward after wall hit, got ${car.speedKmh.toFixed(1)} km/h`);
  assert.ok(maxAbsYawRate > 0.3, `wall hit should kick car into mild controllable sway, max yawRate=${maxAbsYawRate.toFixed(2)}`);
  assert.ok(car.x < 7.95, `barrier must deflect car cleanly back onto road, x=${car.x.toFixed(2)}`);
});
