import { SurfaceType } from './types';

export interface TrackPoint {
  x: number;
  y: number;
  z: number;
  tx: number; // unit tangent x
  ty: number; // unit tangent y
  tz: number; // unit tangent z
  rx: number; // unit right x
  rz: number; // unit right z
  s: number; // cumulative arc length (m)
  curvature: number; // signed curvature (1/m)
}

export interface ClosestTrackInfo {
  index: number;
  s: number;
  point: TrackPoint;
  lateralOffset: number; // + = right of tangent, - = left
  surface: SurfaceType;
  wallClamped: boolean;
  clampedX: number;
  clampedZ: number;
}

// Highway dimensions (Turkish Otoyol proportions)
export const ROAD_HALF_WIDTH = 7.2; // 14.4 m paved asphalt carriageway
export const SHOULDER_WIDTH = 2.0; // paved shoulder outside lane stripes
export const BARRIER_HALF_WIDTH = 9.0; // concrete guardrail distance from center
export const GRASS_EDGE_HALF_WIDTH = 13.0;

// Control points for a closed ~6.8 km coastal-mountain highway loop.
// Starts at z = 0 facing -Z with a dead-flat 2500 m straightaway for pure
// 0-100 (7.8 s), 0-200 (28.4 s), and 237 km/h Vmax runs.
interface Waypoint {
  x: number;
  y: number;
  z: number;
}

const WAYPOINTS: Waypoint[] = [
  // Main dead-flat straightaway (along x=0, z=0 -> -2500)
  { x: 0, y: 0, z: 220 },
  { x: 0, y: 0, z: 0 },
  { x: 0, y: 0, z: -400 },
  { x: 0, y: 0, z: -850 },
  { x: 0, y: 0, z: -1300 },
  { x: 0, y: 0, z: -1750 },
  { x: 0, y: 0, z: -2200 },
  { x: 0, y: 0, z: -2500 },

  // Sweeping high-speed north right turn (gentle radius ~240m)
  { x: 65, y: 0, z: -2730 },
  { x: 230, y: 2, z: -2880 },
  { x: 470, y: 5, z: -2900 },
  { x: 690, y: 9, z: -2780 },

  // Coastal hill fast S-curves (testing lateral grip & body roll)
  { x: 800, y: 12, z: -2520 },
  { x: 760, y: 13, z: -2220 },
  { x: 620, y: 11, z: -1940 },
  { x: 600, y: 9, z: -1620 },
  { x: 740, y: 7, z: -1320 },
  { x: 840, y: 6, z: -980 },

  // Long return avenue with smooth bends
  { x: 790, y: 4, z: -640 },
  { x: 620, y: 2, z: -340 },
  { x: 460, y: 1, z: -60 },
  { x: 350, y: 0, z: 180 },
  { x: 200, y: 0, z: 320 },
  { x: 60, y: 0, z: 315 },
];

// Catmull-Rom interpolation (closed loop)
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildTrackPoints(samplesPerSeg = 26): TrackPoint[] {
  const n = WAYPOINTS.length;
  const raw: { x: number; y: number; z: number }[] = [];

  for (let i = 0; i < n; i++) {
    const p0 = WAYPOINTS[(i - 1 + n) % n];
    const p1 = WAYPOINTS[i];
    const p2 = WAYPOINTS[(i + 1) % n];
    const p3 = WAYPOINTS[(i + 2) % n];

    // Keep the main straight strictly flat at x = 0, y = 0 to prevent tiny spline wobble
    const isStrictStraight = p1.x === 0 && p2.x === 0 && p1.y === 0 && p2.y === 0;

    for (let j = 0; j < samplesPerSeg; j++) {
      const t = j / samplesPerSeg;
      if (isStrictStraight) {
        raw.push({
          x: 0,
          y: 0,
          z: p1.z + (p2.z - p1.z) * t,
        });
      } else {
        const yVal = catmullRom(p0.y, p1.y, p2.y, p3.y, t);
        raw.push({
          x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
          y: Math.max(0, yVal),
          z: catmullRom(p0.z, p1.z, p2.z, p3.z, t),
        });
      }
    }
  }

  const m = raw.length;
  const points: TrackPoint[] = [];
  let s = 0;

  for (let i = 0; i < m; i++) {
    const prev = raw[(i - 1 + m) % m];
    const curr = raw[i];
    const next = raw[(i + 1) % m];

    if (i > 0) {
      const dx = curr.x - prev.x;
      const dy = curr.y - prev.y;
      const dz = curr.z - prev.z;
      s += Math.hypot(dx, dy, dz);
    }

    const txRaw = next.x - prev.x;
    const tyRaw = next.y - prev.y;
    const tzRaw = next.z - prev.z;
    const tLen = Math.hypot(txRaw, tyRaw, tzRaw) || 1;
    const tx = txRaw / tLen;
    const ty = tyRaw / tLen;
    const tz = tzRaw / tLen;

    // Horizontal right vector (tangent x up)
    const hLen = Math.hypot(tx, tz) || 1;
    const hx = tx / hLen;
    const hz = tz / hLen;
    const rx = -hz;
    const rz = hx;

    // Signed curvature estimate
    const v1x = curr.x - prev.x;
    const v1z = curr.z - prev.z;
    const v2x = next.x - curr.x;
    const v2z = next.z - curr.z;
    const cross = v1x * v2z - v1z * v2x;
    const l1 = Math.hypot(v1x, v1z) || 1;
    const l2 = Math.hypot(v2x, v2z) || 1;
    const curvature = cross / (l1 * l2 * Math.max(1, 0.5 * (l1 + l2)));

    points.push({ x: curr.x, y: curr.y, z: curr.z, tx, ty, tz, rx, rz, s, curvature });
  }

  return points;
}

export const TRACK_POINTS: TrackPoint[] = buildTrackPoints(44);
export const TRACK_LENGTH: number = (() => {
  const last = TRACK_POINTS[TRACK_POINTS.length - 1];
  const first = TRACK_POINTS[0];
  return last.s + Math.hypot(first.x - last.x, first.y - last.y, first.z - last.z);
})();

// Pre-compute index where z=0, x=0 straight starts
export const START_TRACK_INDEX: number = (() => {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < TRACK_POINTS.length; i++) {
    const p = TRACK_POINTS[i];
    if (p.tz < -0.9) {
      const d = p.x * p.x + p.z * p.z;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
  }
  return best;
})();

export const START_POS = {
  x: TRACK_POINTS[START_TRACK_INDEX].x,
  y: TRACK_POINTS[START_TRACK_INDEX].y + 0.02,
  z: TRACK_POINTS[START_TRACK_INDEX].z,
  yaw: 0, // facing -Z along the straightaway
};

/**
 * Finds the closest continuously-interpolated point along the highway ribbon
 * to world (x, z). Interpolating between adjacent vertices eliminates step-jumping
 * and bouncing on climbs, descents, and sweeping curves.
 * Pass `hintIndex` for O(1) amortized local search during driving.
 */
export function findClosestTrackPoint(
  x: number,
  z: number,
  hintIndex?: number
): ClosestTrackInfo {
  const n = TRACK_POINTS.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex !== undefined && hintIndex >= 0 && hintIndex < n) {
    const window = 48;
    for (let d = -window; d <= window; d++) {
      const idx = (hintIndex + d + n) % n;
      const p = TRACK_POINTS[idx];
      const dx = x - p.x;
      const dz = z - p.z;
      const ds = dx * dx + dz * dz;
      if (ds < bestDistSq) {
        bestDistSq = ds;
        bestIdx = idx;
      }
    }
    // Fallback full scan if drifted far from hint
    if (bestDistSq > 900) {
      for (let i = 0; i < n; i++) {
        const p = TRACK_POINTS[i];
        const dx = x - p.x;
        const dz = z - p.z;
        const ds = dx * dx + dz * dz;
        if (ds < bestDistSq) {
          bestDistSq = ds;
          bestIdx = i;
        }
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      const p = TRACK_POINTS[i];
      const dx = x - p.x;
      const dz = z - p.z;
      const ds = dx * dx + dz * dz;
      if (ds < bestDistSq) {
        bestDistSq = ds;
        bestIdx = i;
      }
    }
  }

  // Test both adjacent segments [prev -> best] and [best -> next] for continuous projection
  const prevIdx = (bestIdx - 1 + n) % n;
  const nextIdx = (bestIdx + 1) % n;

  const projectOnSeg = (iA: number, iB: number) => {
    const a = TRACK_POINTS[iA];
    const b = TRACK_POINTS[iB];
    const sx = b.x - a.x;
    const sz = b.z - a.z;
    const lenSq = sx * sx + sz * sz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * sx + (z - a.z) * sz) / lenSq));
    const px = a.x + sx * t;
    const pz = a.z + sz * t;
    const ddx = x - px;
    const ddz = z - pz;
    return { iA, iB, t, px, pz, distSq: ddx * ddx + ddz * ddz };
  };

  const candPrev = projectOnSeg(prevIdx, bestIdx);
  const candNext = projectOnSeg(bestIdx, nextIdx);
  const seg = candPrev.distSq <= candNext.distSq ? candPrev : candNext;

  const a = TRACK_POINTS[seg.iA];
  const b = TRACK_POINTS[seg.iB];
  const t = seg.t;

  // Smooth linear interpolation (matches road ribbon triangle surface exactly!)
  const ix = a.x + (b.x - a.x) * t;
  const iy = a.y + (b.y - a.y) * t;
  const iz = a.z + (b.z - a.z) * t;
  const txRaw = a.tx + (b.tx - a.tx) * t;
  const tyRaw = a.ty + (b.ty - a.ty) * t;
  const tzRaw = a.tz + (b.tz - a.tz) * t;
  const tLen = Math.hypot(txRaw, tyRaw, tzRaw) || 1;
  const tx = txRaw / tLen;
  const ty = tyRaw / tLen;
  const tz = tzRaw / tLen;

  const hLen = Math.hypot(tx, tz) || 1;
  const rx = -tz / hLen;
  const rz = tx / hLen;

  const sEnd = seg.iB === 0 ? TRACK_LENGTH : b.s;
  const is = a.s + (sEnd - a.s) * t;
  const icurv = a.curvature + (b.curvature - a.curvature) * t;

  const interpPoint: TrackPoint = {
    x: ix,
    y: iy,
    z: iz,
    tx,
    ty,
    tz,
    rx,
    rz,
    s: is,
    curvature: icurv,
  };

  const dx = x - ix;
  const dz = z - iz;
  const lateralOffset = dx * rx + dz * rz;
  const absLat = Math.abs(lateralOffset);

  let surface: SurfaceType = 'asphalt';
  if (absLat > ROAD_HALF_WIDTH + SHOULDER_WIDTH) {
    surface = 'grass';
  } else if (absLat > ROAD_HALF_WIDTH) {
    surface = 'shoulder';
  }

  const wallLimit = BARRIER_HALF_WIDTH - 0.95; // account for half car width (0.91m)
  let wallClamped = false;
  let clampedX = x;
  let clampedZ = z;
  if (absLat > wallLimit) {
    wallClamped = true;
    const sign = lateralOffset >= 0 ? 1 : -1;
    clampedX = ix + rx * sign * wallLimit;
    clampedZ = iz + rz * sign * wallLimit;
  }

  return {
    index: bestIdx,
    s: is,
    point: interpPoint,
    lateralOffset,
    surface,
    wallClamped,
    clampedX,
    clampedZ,
  };
}

/**
 * Deterministic terrain height function used for surrounding Aegean/coastal hills.
 * Stays flush beneath the highway carriageway and rises naturally in the distance.
 */
export function terrainHeightAt(x: number, z: number, closest?: ClosestTrackInfo): number {
  const info = closest ?? findClosestTrackPoint(x, z);
  const absLat = Math.abs(info.lateralOffset);

  // Keep a wide generous flat apron well below the road surface so large terrain
  // mesh triangles never interpolate upward through the asphalt carriageway.
  const flatCorridor = 68;
  if (absLat <= flatCorridor) {
    return info.point.y - 0.35;
  }

  // Smooth blend outward from flat corridor into rolling coastal hills
  const blend = Math.min(1, (absLat - flatCorridor) / 140);
  const smoothBlend = blend * blend * (3 - 2 * blend);

  // Multi-octave gentle coastal hill silhouette
  const h1 = Math.sin(x * 0.0042 + 0.7) * Math.cos(z * 0.0038 - 0.3) * 26;
  const h2 = Math.sin(x * 0.011 - z * 0.008) * 8;
  const h3 = Math.cos(x * 0.0021 + z * 0.0025 + 1.4) * 32;

  // Higher mountain ridge on the west & far east
  const westRidge = x < -150 ? Math.min(150, Math.pow((-x - 150) * 0.0038, 1.45) * 90) : 0;
  const eastHills = x > 1050 ? Math.min(130, Math.pow((x - 1050) * 0.0034, 1.4) * 80) : 0;

  const natural = Math.max(-0.35, (h1 + h2 + h3) * 0.52 + 8) + westRidge + eastHills;
  return info.point.y - 0.35 + (natural - info.point.y) * smoothBlend;
}

/**
 * Computes distance-marker positions along the dead-flat straightaway
 * so players can visually feel acceleration from 0 -> 100 -> 200 -> 237 km/h.
 */
export interface DistanceMarker {
  distanceM: number;
  label: string;
  x: number;
  y: number;
  z: number;
}

export function getStraightDistanceMarkers(): DistanceMarker[] {
  const distances = [0, 100, 200, 400, 500, 1000, 1500, 2000, 2400];
  return distances.map((d) => ({
    distanceM: d,
    label: d === 0 ? 'BAŞLA' : d === 400 ? '400m' : `${d}m`,
    x: ROAD_HALF_WIDTH + 3.4,
    y: 0,
    z: -d,
  }));
}
