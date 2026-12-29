import * as THREE from 'three';

function applyAniso(tex: THREE.CanvasTexture, maxAniso: number, isColor: boolean): THREE.CanvasTexture {
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Exact replica of the yellow Turkish dealership plate from the reference photo:
 * "AMG OTOMOTİV" in sharp black lettering on bright golden yellow with black frame.
 */
export function createPlateTexture(maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;

  // Black plastic plate frame
  ctx.fillStyle = '#111214';
  ctx.fillRect(0, 0, c.width, c.height);

  // Dealership golden-yellow inner plate
  const pad = 6;
  const grad = ctx.createLinearGradient(0, pad, 0, c.height - 22);
  grad.addColorStop(0, '#f2c922');
  grad.addColorStop(0.55, '#e5b812');
  grad.addColorStop(1, '#cda00c');
  ctx.fillStyle = grad;
  ctx.fillRect(pad, pad, c.width - pad * 2, c.height - pad - 20);

  // Inner thin black border
  ctx.strokeStyle = '#181818';
  ctx.lineWidth = 3;
  ctx.strokeRect(pad + 5, pad + 5, c.width - (pad + 5) * 2, c.height - (pad + 5) - 24);

  // Subtle horizontal text
  ctx.fillStyle = '#111111';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 50px "Arial Narrow", "Impact", "Helvetica Neue", Arial, sans-serif';
  ctx.save();
  ctx.scale(0.92, 1);
  ctx.fillText('AMG OTOMOTİV', (c.width / 2) / 0.92, 54);
  ctx.restore();

  // Bottom black frame strip with tiny dealer phone/city bar like the photo
  ctx.fillStyle = '#141517';
  ctx.fillRect(0, c.height - 22, c.width, 22);
  ctx.fillStyle = '#e5b812';
  ctx.font = '700 13px Arial, sans-serif';
  ctx.fillText('BMW F30 M SPORT', c.width / 2, c.height - 10);

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Authentic BMW roundel emblem texture.
 */
export function createBmwRoundelTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  // Outer chrome rim
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.49, 0, Math.PI * 2);
  const rimGrad = ctx.createLinearGradient(0, 0, s, s);
  rimGrad.addColorStop(0, '#eef2f5');
  rimGrad.addColorStop(0.5, '#9ea5ad');
  rimGrad.addColorStop(1, '#dce1e6');
  ctx.fillStyle = rimGrad;
  ctx.fill();

  // Black ring
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.44, 0, Math.PI * 2);
  ctx.fillStyle = '#0e1013';
  ctx.fill();

  // Inner silver ring
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.305, 0, Math.PI * 2);
  ctx.fillStyle = '#cfd4da';
  ctx.fill();

  // Quadrants (BMW Bavarian blue #1c69d4 & crisp white)
  const r = s * 0.285;
  const drawQuad = (start: number, end: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, start, end);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  drawQuad(Math.PI, Math.PI * 1.5, '#1a66cc');
  drawQuad(Math.PI * 1.5, Math.PI * 2, '#f5f7fa');
  drawQuad(0, Math.PI * 0.5, '#1a66cc');
  drawQuad(Math.PI * 0.5, Math.PI, '#f5f7fa');

  // Subtle cross hairline
  ctx.strokeStyle = '#c5cbd3';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r, cy);
  ctx.lineTo(cx + r, cy);
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx, cy + r);
  ctx.stroke();

  // Tiny white arc ticks for "B M W" on black ring
  ctx.fillStyle = '#f2f4f7';
  ctx.font = '700 28px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('M', cx, cy - s * 0.372);
  ctx.save();
  ctx.translate(cx - s * 0.27, cy - s * 0.25);
  ctx.rotate(-0.78);
  ctx.fillText('B', 0, 0);
  ctx.restore();
  ctx.save();
  ctx.translate(cx + s * 0.27, cy - s * 0.25);
  ctx.rotate(0.78);
  ctx.fillText('W', 0, 0);
  ctx.restore();

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Fine hexagonal black M Sport intake mesh pattern.
 */
export function createHoneycombTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#07080a';
  ctx.fillRect(0, 0, s, s);

  ctx.strokeStyle = '#24272c';
  ctx.lineWidth = 2.5;
  const stepX = 16;
  const stepY = 12;
  for (let row = -1; row < s / stepY + 2; row++) {
    for (let col = -1; col < s / stepX + 2; col++) {
      const ox = (row % 2) * (stepX / 2);
      const x = col * stepX + ox;
      const y = row * stepY;
      ctx.beginPath();
      ctx.moveTo(x - stepX * 0.45, y);
      ctx.lineTo(x, y - stepY * 0.48);
      ctx.lineTo(x + stepX * 0.45, y);
      ctx.lineTo(x, y + stepY * 0.48);
      ctx.closePath();
      ctx.stroke();
    }
  }

  const tex = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 2);
  return tex;
}

/**
 * Brushed cross-drilled brake rotor texture.
 */
export function createBrakeRotorTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#7b8086';
  ctx.fillRect(0, 0, s, s);

  // Brushed concentric rings
  for (let r = 38; r < 124; r += 2) {
    const shade = 115 + Math.sin(r * 0.7) * 20;
    ctx.strokeStyle = `rgb(${shade},${shade + 2},${shade + 4})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Dark hat center
  ctx.beginPath();
  ctx.arc(cx, cy, 48, 0, Math.PI * 2);
  ctx.fillStyle = '#2d3136';
  ctx.fill();

  // Subtle cross-drilled dots
  ctx.fillStyle = '#1b1d20';
  for (let i = 0; i < 16; i++) {
    const ang = (i / 16) * Math.PI * 2;
    for (const rr of [68, 86, 104]) {
      const a2 = ang + (rr - 68) * 0.008;
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a2) * rr, cy + Math.sin(a2) * rr, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Converts a grayscale height buffer (0..255) into a seamless tangent-space Normal Map CanvasTexture.
 */
function buildNormalMapFromHeight(
  heights: Float32Array,
  w: number,
  h: number,
  strength: number,
  maxAniso: number
): THREE.CanvasTexture {
  const nc = document.createElement('canvas');
  nc.width = w;
  nc.height = h;
  const nctx = nc.getContext('2d')!;
  const nImg = nctx.createImageData(w, h);
  const npx = nImg.data;

  for (let y = 0; y < h; y++) {
    const ym = ((y - 1 + h) % h) * w;
    const yp = ((y + 1) % h) * w;
    const y0 = y * w;
    for (let x = 0; x < w; x++) {
      const xm = (x - 1 + w) % w;
      const xp = (x + 1) % w;
      const dx = (heights[y0 + xp] - heights[y0 + xm]) * strength;
      const dy = (heights[yp + x] - heights[ym + x]) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);
      const idx = (y0 + x) * 4;
      npx[idx] = Math.min(255, Math.max(0, Math.round((-dx * invLen * 0.5 + 0.5) * 255)));
      npx[idx + 1] = Math.min(255, Math.max(0, Math.round((-dy * invLen * 0.5 + 0.5) * 255)));
      npx[idx + 2] = Math.min(255, Math.max(0, Math.round((dz * invLen * 0.5 + 0.5) * 255)));
      npx[idx + 3] = 255;
    }
  }
  nctx.putImageData(nImg, 0, 0);
  return applyAniso(new THREE.CanvasTexture(nc), maxAniso, false);
}

/**
 * Photorealistic Turkish 3-lane highway asphalt PBR texture set:
 * - Multi-scale basalt/granite stone aggregate & warm micro-flecks
 * - Subtle darker tar-sealed longitudinal seams & fine heat cracks
 * - Polished dual tire-wear tracks per lane (lower roughness so sky & sun reflect down the road!)
 * - Crisp painted Turkish highway lane markings with subtle micro-wear
 * - Full Tangent-Space Normal Map + Calibrated Roughness Map
 */
export function createRoadTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const w = 1024;
  const h = 1024;

  const dc = document.createElement('canvas');
  dc.width = w;
  dc.height = h;
  const dctx = dc.getContext('2d')!;

  // Base dark warm-charcoal Turkish motorway asphalt (matches bright sunlit sky contrast)
  dctx.fillStyle = '#33363b';
  dctx.fillRect(0, 0, w, h);

  // Slightly lighter coarse-aggregate outer shoulders (0..108, 916..1024)
  dctx.fillStyle = '#45484c';
  dctx.fillRect(0, 0, 108, h);
  dctx.fillRect(w - 108, 0, 108, h);

  // Subtle paved tarmac lane paving seams (longitudinal tonal variation)
  const laneBands: [number, number, string][] = [
    [108, 266, 'rgba(18,20,24,0.10)'],
    [374, 266, 'rgba(58,60,64,0.06)'],
    [640, 276, 'rgba(15,17,20,0.09)'],
  ];
  for (const [bx, bw, col] of laneBands) {
    dctx.fillStyle = col;
    dctx.fillRect(bx, 0, bw, h);
  }

  // Polished tire wear tracks inside the 3 main lanes
  const laneCenters = [244, 512, 780];
  for (const cx of laneCenters) {
    const g = dctx.createLinearGradient(cx - 72, 0, cx + 72, 0);
    g.addColorStop(0, 'rgba(10,12,15,0)');
    g.addColorStop(0.24, 'rgba(12,14,18,0.28)');
    g.addColorStop(0.5, 'rgba(12,14,18,0.05)');
    g.addColorStop(0.76, 'rgba(12,14,18,0.28)');
    g.addColorStop(1, 'rgba(10,12,15,0)');
    dctx.fillStyle = g;
    dctx.fillRect(cx - 72, 0, 144, h);
  }

  // Build coarse aggregate + fine grit + mineral flecks directly into pixel buffers
  const imgData = dctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  const heights = new Float32Array(w * h);

  const rc = document.createElement('canvas');
  rc.width = w;
  rc.height = h;
  const rctx = rc.getContext('2d')!;
  const rImg = rctx.createImageData(w, h);
  const rpx = rImg.data;

  // Deterministic tileable coarse value grid (128x128) for blotchy real-world asphalt patches
  const gs = 128;
  const grid = new Float32Array(gs * gs);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < grid.length; i++) grid[i] = rand();

  const sampleGrid = (u: number, v: number, scale: number) => {
    const x = (u * scale) % gs;
    const y = (v * scale) % gs;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const x1 = (x0 + 1) % gs;
    const y1 = (y0 + 1) % gs;
    const fx = x - x0;
    const fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = grid[y0 * gs + x0];
    const b = grid[y0 * gs + x1];
    const c = grid[y1 * gs + x0];
    const d = grid[y1 * gs + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };

  for (let y = 0; y < h; y++) {
    const v = y / h;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const pIdx = (y * w + x) * 4;

      // Multi-scale asphalt aggregate & surface patch variation
      const blotch = sampleGrid(u, v, 24) - 0.5;
      const medStone = sampleGrid(u, v, 96) - 0.5;
      const fine = rand() - 0.5;
      const brightFleck = rand() > 0.945 ? (rand() * 34 + 14) : 0; // exposed granite quartz chip
      const darkPit = rand() > 0.955 ? -(rand() * 22 + 8) : 0; // dark micro-pore

      const delta = blotch * 22 + medStone * 16 + fine * 20 + brightFleck + darkPit;
      // Subtle warm/cool mineral undertone
      px[pIdx] = Math.min(255, Math.max(0, px[pIdx] + delta + medStone * 4));
      px[pIdx + 1] = Math.min(255, Math.max(0, px[pIdx + 1] + delta));
      px[pIdx + 2] = Math.min(255, Math.max(0, px[pIdx + 2] + delta - medStone * 3));

      // Height value for tangent-space normal map (strong crisp stone micro-relief!)
      heights[y * w + x] = 0.5 + fine * 0.42 + medStone * 0.35 + (brightFleck - Math.abs(darkPit)) * 0.008;

      // Tire wear roughness mask:
      // Outer coarse shoulders & center lane strips = matte ~0.78..0.88 (200..225)
      // Polished dual tire tracks = satin-gloss ~0.34..0.48 (86..122) so bright sky & sun sheen gleams!
      let wear = 0;
      for (const cx of laneCenters) {
        const d1 = Math.abs(x - (cx - 38));
        const d2 = Math.abs(x - (cx + 38));
        const track = Math.min(d1, d2);
        if (track < 46) {
          const t = 1 - track / 46;
          wear = Math.max(wear, t * t);
        }
      }
      const isShoulder = x < 108 || x > w - 108;
      const baseRough = isShoulder ? 236 : 216 - wear * 60;
      const rVal = Math.min(255, Math.max(132, Math.round(baseRough + blotch * 22 + fine * 18 - brightFleck * 0.5)));
      rpx[pIdx] = rpx[pIdx + 1] = rpx[pIdx + 2] = rVal;
      rpx[pIdx + 3] = 255;
    }
  }
  dctx.putImageData(imgData, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  // Subtle dark tar-seal repair lines (authentic Turkish highway look!)
  dctx.strokeStyle = 'rgba(14,15,18,0.62)';
  dctx.lineWidth = 4;
  dctx.beginPath();
  dctx.moveTo(108, 0);
  dctx.lineTo(108, h);
  dctx.moveTo(w - 108, 0);
  dctx.lineTo(w - 108, h);
  dctx.stroke();

  // Subtle sealed crack wiggly line
  dctx.strokeStyle = 'rgba(16,17,20,0.42)';
  dctx.lineWidth = 2.5;
  for (const startX of [315, 702]) {
    dctx.beginPath();
    let cx = startX;
    for (let y = 0; y <= h; y += 64) {
      cx += Math.sin(y * 0.025 + startX) * 7;
      if (y === 0) dctx.moveTo(cx, y);
      else dctx.lineTo(cx, y);
    }
    dctx.stroke();
  }

  // Painted markings (slightly textured so aggregate subtly shows through)
  const paintLine = (x: number, y: number, lw: number, lh: number, color: string) => {
    dctx.fillStyle = color;
    dctx.globalAlpha = 0.94;
    dctx.fillRect(x, y, lw, lh);
    dctx.globalAlpha = 1;
    // Slight wear speckles on painted markings
    for (let k = 0; k < Math.floor((lw * lh) / 36); k++) {
      dctx.fillStyle = 'rgba(51,54,59,0.22)';
      dctx.fillRect(x + rand() * lw, y + rand() * lh, 2, 2);
    }
  };

  // Solid outer white highway lines
  paintLine(114, 0, 14, h, '#eceef0');
  paintLine(w - 128, 0, 14, h, '#eceef0');

  // Yellow left shoulder line
  paintLine(90, 0, 9, h, '#e2b924');

  // Dashed white dividers separating 3 lanes
  for (let y = 26; y < h; y += 256) {
    paintLine(372, y, 11, 116, '#eef0f2');
    paintLine(640, y, 11, 116, '#eef0f2');
  }

  const map = applyAniso(new THREE.CanvasTexture(dc), maxAniso, true);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const normalMap = buildNormalMapFromHeight(heights, w, h, 1.8, maxAniso);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = applyAniso(new THREE.CanvasTexture(rc), maxAniso, false);
  roughnessMap.wrapS = THREE.ClampToEdgeWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, normalMap, roughnessMap };
}

/**
 * Generates a crisp Turkish highway distance signboard texture ("100m", "500m", "BAŞLA").
 */
export function createSignTexture(label: string, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;

  // Classic Turkish motorway blue signboard
  ctx.fillStyle = '#0d4f8b';
  ctx.fillRect(0, 0, c.width, c.height);

  // White reflective border
  ctx.strokeStyle = '#f2f5f7';
  ctx.lineWidth = 10;
  ctx.strokeRect(14, 14, c.width - 28, c.height - 28);

  // Bold white label
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 84px "Oxanium", "Arial", sans-serif';
  ctx.fillText(label, c.width / 2, c.height / 2 + 4);

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Soft radial ground contact shadow texture beneath the BMW F30.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, s, s);
  const grad = ctx.createRadialGradient(s / 2, s / 2, s * 0.14, s / 2, s / 2, s * 0.49);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.82, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Rich Mediterranean grass, dry straw tufts, soil flecks & normal map for rolling hillside terrain.
 */
export function createTerrainTextures(maxAniso: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#627644';
  ctx.fillRect(0, 0, s, s);

  const heights = new Float32Array(s * s);
  let seed = 4242;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Organic sunlit meadow patches (warm dry grass + rich olive green + soil spots)
  for (let i = 0; i < 420; i++) {
    const px = rand() * s;
    const py = rand() * s;
    const rad = 14 + rand() * 44;
    const pick = rand();
    const col =
      pick < 0.42
        ? `rgba(74, 96, 46, ${0.18 + rand() * 0.16})`
        : pick < 0.78
          ? `rgba(128, 126, 74, ${0.16 + rand() * 0.16})`
          : `rgba(116, 98, 68, ${0.14 + rand() * 0.14})`;
    for (const ox of [-s, 0, s]) {
      for (const oy of [-s, 0, s]) {
        const g = ctx.createRadialGradient(px + ox, py + oy, 1, px + ox, py + oy, rad);
        g.addColorStop(0, col);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px + ox, py + oy, rad, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Dense individual grass blades & dry stalks for realistic close-up texture
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 4800; i++) {
    const x = rand() * s;
    const y = rand() * s;
    const len = 5 + rand() * 11;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    const p = rand();
    ctx.strokeStyle =
      p < 0.5
        ? `rgba(56, 80, 34, ${0.42 + rand() * 0.3})`
        : p < 0.85
          ? `rgba(122, 134, 62, ${0.38 + rand() * 0.28})`
          : `rgba(170, 152, 92, ${0.35 + rand() * 0.28})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const img = ctx.getImageData(0, 0, s, s);
  const px = img.data;
  for (let i = 0; i < s * s; i++) {
    const idx = i * 4;
    const lum = (px[idx] * 0.299 + px[idx + 1] * 0.587 + px[idx + 2] * 0.114) / 255;
    heights[i] = lum + (rand() - 0.5) * 0.18;
  }

  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(95, 115);

  const normalMap = buildNormalMapFromHeight(heights, s, s, 2.2, maxAniso);
  normalMap.wrapS = THREE.RepeatWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(95, 115);

  return { map, normalMap };
}

/**
 * Detailed gravel-to-grass embankment skirt texture running immediately beside the guardrails.
 */
export function createEmbankmentTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Gradient from sandy gravel right under guardrail -> lush roadside grass outward
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, '#5a6b3d');
  g.addColorStop(0.18, '#677743');
  g.addColorStop(0.28, '#8a826c');
  g.addColorStop(0.72, '#8a826c');
  g.addColorStop(0.82, '#677743');
  g.addColorStop(1, '#5a6b3d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  let seed = 8821;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  const heights = new Float32Array(w * h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const grit = (rand() - 0.5) * 44;
      const stone = rand() > 0.94 ? 32 : 0;
      const edgeGrass = Math.min(1, Math.max(0, 1 - Math.abs(x - w * 0.5) / (w * 0.36)));
      const d = grit + stone * (0.4 + edgeGrass * 0.6);
      px[idx] = Math.min(255, Math.max(0, px[idx] + d));
      px[idx + 1] = Math.min(255, Math.max(0, px[idx + 1] + d));
      px[idx + 2] = Math.min(255, Math.max(0, px[idx + 2] + d - 4));
      heights[y * w + x] = 0.5 + (grit + stone) * 0.011;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Add roadside grass blade strokes along outer strips
  for (let i = 0; i < 2400; i++) {
    const leftSide = rand() < 0.5;
    const x = leftSide ? rand() * 145 : w - 145 + rand() * 145;
    const y = rand() * h;
    const len = 4 + rand() * 10;
    const ang = -Math.PI / 2 + (rand() - 0.5) * 1.1;
    ctx.strokeStyle = rand() > 0.35 ? 'rgba(62,88,36,0.58)' : 'rgba(136,138,76,0.52)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.RepeatWrapping;

  const normalMap = buildNormalMapFromHeight(heights, w, h, 1.9, maxAniso);
  normalMap.wrapS = THREE.ClampToEdgeWrapping;
  normalMap.wrapT = THREE.RepeatWrapping;
  return { map, normalMap };
}

/**
 * Furrowed pine/cypress tree bark texture (albedo + bump).
 */
export function createBarkTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = s;
  bc.height = s;
  const bctx = bc.getContext('2d')!;

  ctx.fillStyle = '#4e3927';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, s, s);

  let seed = 3199;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 160; i++) {
    const x = rand() * s;
    const w = 2 + rand() * 7;
    const dark = rand() > 0.45;
    ctx.fillStyle = dark ? `rgba(38,24,14,${0.35 + rand() * 0.45})` : `rgba(112,86,62,${0.28 + rand() * 0.35})`;
    ctx.fillRect(x, 0, w, s);
    bctx.fillStyle = dark ? 'rgba(30,30,30,0.65)' : 'rgba(215,215,215,0.5)';
    bctx.fillRect(x, 0, w, s);
  }
  // Horizontal bark ridges/cracks
  for (let i = 0; i < 240; i++) {
    const x = rand() * s;
    const y = rand() * s;
    ctx.fillStyle = 'rgba(28,18,10,0.38)';
    ctx.fillRect(x, y, 8 + rand() * 14, 2);
  }

  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 3);

  const bumpMap = applyAniso(new THREE.CanvasTexture(bc), maxAniso, false);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 3);
  return { map, bumpMap };
}

/**
 * Dense layered pine needle / Mediterranean foliage texture (albedo + bump) so trees look rich and organic.
 */
export function createFoliageTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const s = 512;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = s;
  bc.height = s;
  const bctx = bc.getContext('2d')!;

  // Neutral-bright shaded base so per-instance HSL colors multiply richly!
  ctx.fillStyle = '#5c724c';
  ctx.fillRect(0, 0, s, s);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, s, s);

  let seed = 7717;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 3200; i++) {
    const cx = rand() * s;
    const cy = rand() * s;
    const r = 4 + rand() * 11;
    const bright = rand();
    // High-contrast sunlit needle tips + deep inner canopy shadow tufts
    const shade = Math.round(52 + bright * 165);
    ctx.fillStyle = `rgb(${Math.round(shade * 0.78)}, ${shade}, ${Math.round(shade * 0.62)})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.1, r * 0.65, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();

    const bv = Math.round(35 + bright * 210);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.beginPath();
    bctx.ellipse(cx, cy, r * 1.0, r * 0.55, rand() * Math.PI, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = applyAniso(new THREE.CanvasTexture(bc), maxAniso, false);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  return { map, bumpMap };
}

/**
 * Galvanized steel W-beam corrugated highway guardrail texture.
 */
export function createGuardrailTexture(maxAniso: number): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const w = 512;
  const h = 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const bc = document.createElement('canvas');
  bc.width = w;
  bc.height = h;
  const bctx = bc.getContext('2d')!;

  // W-beam horizontal wave shading
  const wg = ctx.createLinearGradient(0, 0, 0, h);
  wg.addColorStop(0, '#cfd5dc');
  wg.addColorStop(0.22, '#f2f5f8');
  wg.addColorStop(0.45, '#7e8690');
  wg.addColorStop(0.55, '#68707a');
  wg.addColorStop(0.78, '#e8edf2');
  wg.addColorStop(1, '#8c949e');
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, w, h);

  const bg = bctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#b0b0b0');
  bg.addColorStop(0.22, '#ffffff');
  bg.addColorStop(0.5, '#181818');
  bg.addColorStop(0.78, '#ffffff');
  bg.addColorStop(1, '#808080');
  bctx.fillStyle = bg;
  bctx.fillRect(0, 0, w, h);

  // Segment splice seam + bolts
  ctx.fillStyle = 'rgba(40,45,52,0.55)';
  ctx.fillRect(254, 0, 3, h);
  for (const by of [28, 64, 100]) {
    ctx.fillStyle = '#4f565e';
    ctx.beginPath();
    ctx.arc(246, by, 4, 0, Math.PI * 2);
    ctx.arc(265, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle metallic zinc grain
  let seed = 6021;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 650; i++) {
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(40,46,54,0.08)';
    ctx.fillRect(rand() * w, rand() * h, 6, 3);
  }

  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  const bumpMap = applyAniso(new THREE.CanvasTexture(bc), maxAniso, false);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bumpMap };
}

/**
 * Limestone / coastal rock texture for hillside boulders.
 */
export function createRockTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b8a82';
  ctx.fillRect(0, 0, s, s);
  let seed = 2049;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 240; i++) {
    const shade = 92 + Math.round(rand() * 88);
    ctx.fillStyle = `rgba(${shade}, ${shade - 4}, ${shade - 10}, 0.35)`;
    ctx.beginPath();
    ctx.ellipse(rand() * s, rand() * s, 8 + rand() * 28, 4 + rand() * 14, (rand() - 0.5) * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  return map;
}

/**
 * Authentic high-DPI BMW F30 Black-Panel analog instrument cluster (1024x512).
 * Left dial center: (278, 256) | Right dial center: (746, 256) — exact Y=0 UV center.
 */
export function createClusterTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  // Deep matte Black-Panel dial backing
  const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
  bgGrad.addColorStop(0, '#070a0f');
  bgGrad.addColorStop(0.5, '#0c1118');
  bgGrad.addColorStop(1, '#06090e');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  const drawDial = (
    cx: number,
    cy: number,
    r: number,
    maxVal: number,
    stepMajor: number,
    stepMinor: number,
    redFrom: number | null,
    unitLabel: string
  ) => {
    const startAng = Math.PI * 0.78;
    const endAng = Math.PI * 2.22;
    const sweep = endAng - startAng;

    // Subtle brushed silver outer chrome ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 11, 0, Math.PI * 2);
    ctx.strokeStyle = '#8b95a3';
    ctx.lineWidth = 7;
    ctx.stroke();

    // Inner deep satin face
    ctx.beginPath();
    ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
    ctx.fillStyle = '#090d14';
    ctx.fill();

    // BMW ambient orange backlit perimeter arc
    ctx.beginPath();
    ctx.arc(cx, cy, r - 10, startAng, endAng);
    ctx.strokeStyle = 'rgba(255, 122, 26, 0.35)';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Redline band on tachometer (6..7)
    if (redFrom !== null) {
      const a0 = startAng + (redFrom / maxVal) * sweep;
      ctx.beginPath();
      ctx.arc(cx, cy, r - 14, a0, endAng);
      ctx.strokeStyle = '#ef2323';
      ctx.lineWidth = 18;
      ctx.stroke();
    }

    // Crisp major & minor ticks
    for (let v = 0; v <= maxVal + 0.001; v += stepMinor) {
      const ang = startAng + (v / maxVal) * sweep;
      const isMajor = Math.abs(v % stepMajor) < 0.02 || Math.abs((v % stepMajor) - stepMajor) < 0.02;
      const rIn = isMajor ? r - 36 : r - 20;
      const rOut = r - 5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(ang) * rIn, cy + Math.sin(ang) * rIn);
      ctx.lineTo(cx + Math.cos(ang) * rOut, cy + Math.sin(ang) * rOut);
      const inRed = redFrom !== null && v >= redFrom - 0.01;
      ctx.strokeStyle = inRed ? '#ff4747' : isMajor ? '#ff9933' : '#9aa5b5';
      ctx.lineWidth = isMajor ? 7.5 : 3.2;
      ctx.stroke();

      if (isMajor) {
        const rn = r - 72;
        ctx.fillStyle = inRed ? '#ff5959' : '#ffffff';
        ctx.font = '800 42px "Oxanium", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(Math.round(v)), cx + Math.cos(ang) * rn, cy + Math.sin(ang) * rn);
      }
    }

    // Clear unit caption inside dial
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '700 24px "JetBrains Mono", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(unitLabel, cx, cy + 78);

    // Center hub ring
    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#1b212c';
    ctx.fill();
    ctx.strokeStyle = '#9aa5b4';
    ctx.lineWidth = 4;
    ctx.stroke();
  };

  // Left: Speedometer (0..260 km/h, bold ticks every 40)
  drawDial(278, 256, 206, 260, 40, 10, null, 'km/h');
  // Right: Tachometer (0..7 x1000 RPM, redline at 6..7)
  drawDial(746, 256, 206, 7, 1, 0.25, 6, 'x1000');

  // Crisp center digital strip between dials (positioned cleanly above dash lip)
  ctx.fillStyle = '#05070b';
  ctx.fillRect(444, 340, 136, 74);
  ctx.strokeStyle = '#2d3748';
  ctx.lineWidth = 3;
  ctx.strokeRect(444, 340, 136, 74);
  ctx.fillStyle = '#ff8c24';
  ctx.font = '800 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M SPORT', 512, 371);
  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 20px "JetBrains Mono", monospace';
  ctx.fillText('6MT', 512, 399);

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Floating 8.8-inch widescreen BMW iDrive display screen UI.
 */
export function createIDriveTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 200;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0a1220');
  grad.addColorStop(0.55, '#0f1c30');
  grad.addColorStop(1, '#09101c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle top accent line (BMW M triple stripe hint)
  ctx.fillStyle = '#1c69d4';
  ctx.fillRect(0, 0, 120, 4);
  ctx.fillStyle = '#0f3d85';
  ctx.fillRect(120, 0, 80, 4);
  ctx.fillStyle = '#e02424';
  ctx.fillRect(200, 0, 80, 4);

  // Header
  ctx.fillStyle = '#f1f5f9';
  ctx.font = '700 20px "Oxanium", Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('M SPORT', 22, 34);
  ctx.fillStyle = '#ff8b2b';
  ctx.font = '600 14px "Plus Jakarta Sans", Arial, sans-serif';
  ctx.fillText('SÜRÜŞ BİLGİSİ', 124, 34);
  ctx.fillStyle = '#94a3b8';
  ctx.textAlign = 'right';
  ctx.font = '600 14px "JetBrains Mono", monospace';
  ctx.fillText('21.5°C', w - 20, 34);

  // Divider
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(20, 48);
  ctx.lineTo(w - 20, 48);
  ctx.stroke();

  // Left card: Sport indicators (decorative static dial rings)
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  ctx.fillRect(20, 62, 224, 118);
  ctx.strokeStyle = 'rgba(255,139,43,0.35)';
  ctx.strokeRect(20, 62, 224, 118);

  const drawMiniDial = (cx: number, cy: number, title: string, val: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 32, Math.PI * 0.8, Math.PI * 2.2);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 32, Math.PI * 0.8, Math.PI * 1.65);
    ctx.strokeStyle = '#ff7b1c';
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(val, cx, cy + 4);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 10px Arial, sans-serif';
    ctx.fillText(title, cx, cy + 42);
  };
  drawMiniDial(80, 112, 'GÜÇ', '184 HP');
  drawMiniDial(184, 112, 'TORK', '270 Nm');

  // Right card: Minimal stylized highway navigation view
  ctx.fillStyle = '#0c1624';
  ctx.fillRect(262, 62, 230, 118);
  ctx.strokeStyle = 'rgba(28,105,212,0.45)';
  ctx.strokeRect(262, 62, 230, 118);

  // Faint map grid
  ctx.strokeStyle = 'rgba(148,163,184,0.12)';
  ctx.lineWidth = 1;
  for (let gx = 285; gx < 485; gx += 36) {
    ctx.beginPath();
    ctx.moveTo(gx, 62);
    ctx.lineTo(gx, 180);
    ctx.stroke();
  }
  for (let gy = 84; gy < 178; gy += 30) {
    ctx.beginPath();
    ctx.moveTo(262, gy);
    ctx.lineTo(492, gy);
    ctx.stroke();
  }
  // Highlighted blue coastal route loop
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(310, 162);
  ctx.lineTo(310, 96);
  ctx.quadraticCurveTo(310, 76, 355, 76);
  ctx.lineTo(445, 76);
  ctx.quadraticCurveTo(465, 76, 465, 115);
  ctx.quadraticCurveTo(465, 162, 405, 162);
  ctx.closePath();
  ctx.stroke();

  // Position arrow
  ctx.fillStyle = '#ff8b2b';
  ctx.beginPath();
  ctx.arc(310, 138, 6, 0, Math.PI * 2);
  ctx.fill();

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * 6-speed manual BMW M Sport gear knob H-pattern cap texture.
 */
export function createShiftKnobTexture(maxAniso: number): THREE.CanvasTexture {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const cx = s / 2;
  const cy = s / 2;

  ctx.fillStyle = '#12151a';
  ctx.fillRect(0, 0, s, s);

  // Subtle brushed ring
  ctx.beginPath();
  ctx.arc(cx, cy, s * 0.46, 0, Math.PI * 2);
  ctx.strokeStyle = '#8d96a3';
  ctx.lineWidth = 8;
  ctx.stroke();

  // H-pattern gate lines
  ctx.strokeStyle = '#e8edf2';
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  const yTop = 86;
  const yMid = 128;
  const yBot = 170;
  const xs = [64, 108, 152, 194];

  // Horizontal crossbar
  ctx.beginPath();
  ctx.moveTo(xs[0], yMid);
  ctx.lineTo(xs[3], yMid);
  ctx.stroke();
  // R leg (top left)
  ctx.beginPath();
  ctx.moveTo(xs[0], yMid);
  ctx.lineTo(xs[0], yTop);
  ctx.stroke();
  // 1-2, 3-4, 5-6 legs
  for (let i = 1; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(xs[i], yTop);
    ctx.lineTo(xs[i], yBot);
    ctx.stroke();
  }

  // Crisp gear numerals
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 32px "Oxanium", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('R', xs[0], yTop - 26);
  ctx.fillText('1', xs[1], yTop - 26);
  ctx.fillText('3', xs[2], yTop - 26);
  ctx.fillText('5', xs[3], yTop - 26);
  ctx.fillText('2', xs[1], yBot + 26);
  ctx.fillText('4', xs[2], yBot + 26);
  ctx.fillText('6', xs[3], yBot + 26);

  // Subtle M tri-color bar at bottom
  ctx.fillStyle = '#1c69d4';
  ctx.fillRect(92, 212, 24, 9);
  ctx.fillStyle = '#0f3d85';
  ctx.fillRect(116, 212, 24, 9);
  ctx.fillStyle = '#e02424';
  ctx.fillRect(140, 212, 24, 9);

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

/**
 * Glossy black BMW F30 dual-zone climate & radio stack faceplate.
 */
export function createClimatePanelTexture(maxAniso: number): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#0e1116';
  ctx.fillRect(0, 0, w, h);

  // Top satin trim bar + hazard button triangle
  ctx.fillStyle = '#1a1e25';
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.moveTo(w / 2, 7);
  ctx.lineTo(w / 2 - 14, 27);
  ctx.lineTo(w / 2 + 14, 27);
  ctx.closePath();
  ctx.fill();

  // Audio preset buttons row (1..8)
  for (let i = 0; i < 8; i++) {
    const bx = 38 + i * 55;
    ctx.fillStyle = '#1d222b';
    ctx.fillRect(bx, 54, 46, 24);
    ctx.strokeStyle = '#3b424d';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 54, 46, 24);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 13px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(i + 1), bx + 23, 71);
  }

  // Dual-zone LCD display screen with orange digits
  ctx.fillStyle = '#06070a';
  ctx.fillRect(102, 114, 308, 52);
  ctx.strokeStyle = '#2d3440';
  ctx.strokeRect(102, 114, 308, 52);

  ctx.fillStyle = '#ff8b2b';
  ctx.font = '700 32px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText('21.0°', 118, 151);
  ctx.textAlign = 'right';
  ctx.fillText('21.5°', 394, 151);
  ctx.textAlign = 'center';
  ctx.font = '700 14px Arial, sans-serif';
  ctx.fillText('AUTO', 256, 146);

  // Rotary brushed-chrome temperature knobs
  for (const kx of [62, 450]) {
    ctx.beginPath();
    ctx.arc(kx, 140, 28, 0, Math.PI * 2);
    ctx.fillStyle = '#181c23';
    ctx.fill();
    ctx.strokeStyle = '#9aa3af';
    ctx.lineWidth = 4;
    ctx.stroke();
  }

  // Bottom small climate buttons
  for (let i = 0; i < 6; i++) {
    const bx = 92 + i * 56;
    ctx.fillStyle = '#1c2129';
    ctx.fillRect(bx, 188, 46, 26);
    ctx.strokeStyle = i === 1 || i === 4 ? '#ff7b1c' : '#333b47';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, 188, 46, 26);
  }

  return applyAniso(new THREE.CanvasTexture(c), maxAniso, true);
}

