import * as THREE from 'three';
import {
  createBarkTexture,
  createEmbankmentTexture,
  createFoliageTexture,
  createGuardrailTexture,
  createRoadTextures,
  createRockTexture,
  createSignTexture,
  createTerrainTextures,
} from './textures';
import {
  BARRIER_HALF_WIDTH,
  findClosestTrackPoint,
  getStraightDistanceMarkers,
  ROAD_HALF_WIDTH,
  SHOULDER_WIDTH,
  terrainHeightAt,
  TRACK_LENGTH,
  TRACK_POINTS,
} from './track';

export interface WorldHandles {
  sunLight: THREE.DirectionalLight;
  update: (timeSec: number, cameraPos: THREE.Vector3) => void;
  dispose: () => void;
}

// Sun direction aligned low enough ahead-right to cast dazzling sunlit reflections across asphalt & metallic hood
const SUN_DIR = new THREE.Vector3(0.42, 0.31, -0.85).normalize();

/**
 * Generates an outdoor HDR-style PMREM environment texture matching the actual
 * sunlit Aegean sky, bright solar specular strip, warm horizon glow, clouds, and dark ground.
 * Gives metallic car paint, chrome trim, limo-tint glass, and road tire tracks dramatic sky reflections!
 */
export function buildOutdoorEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const envScene = new THREE.Scene();

  // Outer spherical gradient sky matching the real sky shader
  const domeGeo = new THREE.SphereGeometry(50, 32, 20);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      sunDir: { value: SUN_DIR.clone() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        vec3 col;
        if (d.y >= 0.0) {
          float h = clamp(d.y, 0.0, 1.0);
          vec3 zenith = vec3(0.14, 0.42, 0.88);
          vec3 mid = vec3(0.42, 0.70, 0.96);
          vec3 horiz = vec3(0.95, 0.91, 0.84);
          col = mix(horiz, mid, smoothstep(0.0, 0.25, h));
          col = mix(col, zenith, smoothstep(0.22, 0.85, h));
          // Cloud bright bands for moving metallic reflections across hood & doors
          float band1 = smoothstep(0.25, 0.65, sin(d.x * 6.0 + d.z * 3.0) * 0.5 + 0.5) * smoothstep(0.05, 0.3, h) * (1.0 - smoothstep(0.55, 0.9, h));
          col = mix(col, vec3(1.15, 1.15, 1.18), band1 * 0.35);
          // Intense solar glint for razor-sharp metallic specular highlights
          float s = max(dot(d, sunDir), 0.0);
          col += vec3(3.2, 2.75, 2.0) * pow(s, 32.0);
          col += vec3(1.1, 0.92, 0.70) * pow(s, 6.0) * 0.45;
        } else {
          // Dark warm-slate asphalt & olive ground bounce below horizon so metallic curves pop!
          float g = clamp(-d.y, 0.0, 1.0);
          col = mix(vec3(0.48, 0.44, 0.38), vec3(0.08, 0.09, 0.11), smoothstep(0.0, 0.45, g));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Crisp bright overhead daylight reflection strips (gives authentic automotive studio-like horizon line across doors & fenders)
  const stripMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.5, 2.7) });
  const stripGeo = new THREE.PlaneGeometry(36, 3.2);
  const strip1 = new THREE.Mesh(stripGeo, stripMat);
  strip1.position.set(-18, 16, -24);
  strip1.lookAt(0, 0, 0);
  envScene.add(strip1);

  const strip2 = new THREE.Mesh(new THREE.PlaneGeometry(32, 2.6), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.0, 1.65) }));
  strip2.position.set(22, 12, -22);
  strip2.lookAt(0, 0, 0);
  envScene.add(strip2);

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();

  domeGeo.dispose();
  domeMat.dispose();
  stripGeo.dispose();
  stripMat.dispose();
  strip2.geometry.dispose();
  (strip2.material as THREE.Material).dispose();

  return rt.texture;
}

/**
 * Builds the photorealistic sunlit Aegean/Mediterranean coastal-mountain highway world:
 * - Rayleigh/Mie atmospheric sky dome with glowing sun & drifting volumetric-look clouds
 * - Closed high-density Turkish 3-lane highway ribbon with granite asphalt PBR normal/roughness sheen
 * - Galvanized W-beam corrugated guardrails, concrete curbing & red/white delineator posts
 * - Textured rolling meadow hills, embankment gravel-grass skirt, coastal boulders
 * - 3 distinct bark- & foliage-textured tree species (Cypress, Stone Pine, Olive shrubs)
 * - Coastal terracotta-roof villas & shimmering Aegean Sea plane on eastern horizon
 */
export function buildHighwayWorld(scene: THREE.Scene, maxAniso: number, isSoftwareGl: boolean): WorldHandles {
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(d: T): T => {
    disposables.push(d);
    return d;
  };

  // --- Atmospheric Horizon & Fog (matches warm sunlit coastal scattering) ---
  const horizonColor = new THREE.Color(0xcde0f2);
  scene.background = horizonColor;
  scene.fog = new THREE.FogExp2(0xcde0f2, 0.00044);

  // --- Procedural Atmospheric Sky Dome with Sun Glow & Drifting Clouds ---
  const skyGeo = track(new THREE.SphereGeometry(3600, 36, 20));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        sunDir: { value: SUN_DIR.clone() },
        uTime: { value: 0 },
      },
      vertexShader: `
        varying vec3 vLocalDir;
        void main() {
          vLocalDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 sunDir;
        uniform float uTime;
        varying vec3 vLocalDir;

        float hash21(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise2(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          float a = hash21(i);
          float b = hash21(i + vec2(1.0, 0.0));
          float c = hash21(i + vec2(0.0, 1.0));
          float d = hash21(i + vec2(1.0, 1.0));
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
          for (int i = 0; i < 4; i++) {
            v += a * noise2(p);
            p = rot * p * 2.04 + vec2(7.3, 1.9);
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec3 dir = normalize(vLocalDir);
          float h = clamp(dir.y, 0.0, 1.0);

          // Rich Rayleigh sky gradient (deep sapphire zenith -> vivid Mediterranean blue -> sunlit mist)
          vec3 zenith = vec3(0.11, 0.34, 0.72);
          vec3 midSky = vec3(0.32, 0.60, 0.90);
          vec3 lowSky = vec3(0.76, 0.86, 0.95);
          vec3 horizonWarm = vec3(0.95, 0.91, 0.84);

          vec3 col = mix(horizonWarm, lowSky, smoothstep(0.0, 0.08, h));
          col = mix(col, midSky, smoothstep(0.06, 0.30, h));
          col = mix(col, zenith, smoothstep(0.28, 0.88, h));

          // Mie forward atmospheric sun scattering halo
          float sunDot = max(dot(dir, sunDir), 0.0);
          float mieWide = pow(sunDot, 4.5) * 0.28 * (1.0 - h * 0.45);
          float mieTight = pow(sunDot, 36.0) * 0.48;
          float sunDisc = smoothstep(0.9986, 0.99945, sunDot);
          col += vec3(1.0, 0.88, 0.68) * mieWide;
          col += vec3(1.0, 0.94, 0.80) * mieTight;
          col += vec3(1.8, 1.65, 1.38) * sunDisc;

          // Layered drifting sunlit cumulus + wispy high cirrus clouds
          if (dir.y > 0.018) {
            vec2 cloudUv = dir.xz / (dir.y + 0.14);
            float wind = uTime * 0.014;
            float n1 = fbm(cloudUv * 0.85 + vec2(wind, wind * 0.4));
            float n2 = fbm(cloudUv * 1.9 + vec2(-wind * 0.6, 5.2));
            float density = smoothstep(0.49, 0.76, n1 * 0.72 + n2 * 0.34);

            // Fade clouds softly toward distant horizon haze
            float horizFade = smoothstep(0.02, 0.20, dir.y);
            density *= horizFade;

            // Directional cloud lighting (silver-gold sunward edge, cool blue-slate underside)
            float litSample = fbm((cloudUv + sunDir.xz * 0.14) * 0.85 + vec2(wind, wind * 0.4));
            float shade = clamp(0.48 + (n1 - litSample) * 1.8 + pow(sunDot, 3.0) * 0.35, 0.0, 1.0);
            vec3 cloudDark = vec3(0.62, 0.71, 0.84);
            vec3 cloudBright = mix(vec3(0.98, 0.98, 1.0), vec3(1.08, 0.98, 0.84), pow(sunDot, 2.0) * 0.65);
            vec3 cloudCol = mix(cloudDark, cloudBright, shade);

            col = mix(col, cloudCol, density * 0.82);

            // Subtle high wispy cirrus streaks
            float cirrus = smoothstep(0.58, 0.85, fbm(cloudUv * vec2(0.45, 2.2) + vec2(wind * 0.35, 2.0)));
            col = mix(col, vec3(0.95, 0.97, 1.0), cirrus * horizFade * 0.24);
          } else {
            // Soft hazy horizon band below eye level
            col = mix(horizonWarm, vec3(0.76, 0.84, 0.90), smoothstep(0.018, -0.05, dir.y));
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const skyDome = new THREE.Mesh(skyGeo, skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // --- Balanced Warm/Cool Three-Point Outdoor Lighting Rig ---
  const hemiLight = new THREE.HemisphereLight(0x9ac8f8, 0x625a46, 0.88);
  hemiLight.position.set(0, 120, 0);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff0d2, 2.75);
  sunLight.position.copy(SUN_DIR).multiplyScalar(110);
  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    const d = 32;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.camera.near = 1;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0004;
    sunLight.shadow.normalBias = 0.025;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Cool sky opposite fill light so shaded metallic creases stay crisp & dimensional
  const fillLight = new THREE.DirectionalLight(0x9ec4f0, 0.72);
  fillLight.position.set(-55, 28, 45);
  scene.add(fillLight);

  // --- 1. Continuous Photorealistic Highway Asphalt Ribbon ---
  const roadTex = createRoadTextures(maxAniso);
  track(roadTex.map);
  track(roadTex.normalMap);
  track(roadTex.roughnessMap);

  const roadHalfTotal = ROAD_HALF_WIDTH + SHOULDER_WIDTH;
  const n = TRACK_POINTS.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= n; i++) {
    const p = TRACK_POINTS[i % n];
    // Seamless closing loop UV using exact TRACK_LENGTH (fixes finish-line UV stretch!)
    const sPos = i === n ? TRACK_LENGTH : p.s;
    const vCoord = sPos * 0.062; // realistic ~16m aggregate & dash repeat
    positions.push(p.x - p.rx * roadHalfTotal, p.y + 0.02, p.z - p.rz * roadHalfTotal);
    uvs.push(0, vCoord);
    positions.push(p.x + p.rx * roadHalfTotal, p.y + 0.02, p.z + p.rz * roadHalfTotal);
    uvs.push(1, vCoord);

    if (i < n) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, b, c, b, d, c);
    }
  }

  const roadGeo = track(new THREE.BufferGeometry());
  roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roadGeo.setIndex(indices);
  roadGeo.computeVertexNormals();

  // Calibrated PBR asphalt: roughness=1.0 multiplies roughnessMap (0.34 in tire tracks, 0.88 on shoulders)
  // so the golden sun & blue sky visibly shimmer along the polished lanes!
  const roadMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: roadTex.map,
      normalMap: roadTex.normalMap,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: roadTex.roughnessMap,
      roughness: 1.0,
      metalness: 0.04,
      clearcoat: 0.05,
      clearcoatRoughness: 0.42,
      envMapIntensity: 0.65,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const roadMesh = new THREE.Mesh(roadGeo, roadMat);
  roadMesh.receiveShadow = !isSoftwareGl;
  scene.add(roadMesh);

  // --- 2. Textured Wide Gravel-to-Grass Embankment Skirt Beneath Road Edges ---
  const embTex = createEmbankmentTexture(maxAniso);
  track(embTex.map);
  track(embTex.normalMap);

  const skirtHalf = BARRIER_HALF_WIDTH + 16.0;
  const sPos: number[] = [];
  const sUvs: number[] = [];
  const sIdx: number[] = [];
  for (let i = 0; i <= n; i++) {
    const p = TRACK_POINTS[i % n];
    const v = (i === n ? TRACK_LENGTH : p.s) * 0.09;
    sPos.push(p.x - p.rx * skirtHalf, p.y - 0.05, p.z - p.rz * skirtHalf);
    sUvs.push(0, v);
    sPos.push(p.x + p.rx * skirtHalf, p.y - 0.05, p.z + p.rz * skirtHalf);
    sUvs.push(1, v);
    if (i < n) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      sIdx.push(a, b, c, b, d, c);
    }
  }
  const skirtGeo = track(new THREE.BufferGeometry());
  skirtGeo.setAttribute('position', new THREE.Float32BufferAttribute(sPos, 3));
  skirtGeo.setAttribute('uv', new THREE.Float32BufferAttribute(sUvs, 2));
  skirtGeo.setIndex(sIdx);
  skirtGeo.computeVertexNormals();
  const skirtMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: embTex.map,
      normalMap: embTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.96,
      metalness: 0.0,
    })
  );
  const skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
  skirtMesh.receiveShadow = !isSoftwareGl;
  scene.add(skirtMesh);

  // --- 3. Corrugated Galvanized W-Beam Steel Guardrails + Delineator Reflectors ---
  const railTex = createGuardrailTexture(maxAniso);
  track(railTex.map);
  track(railTex.bumpMap);

  const railMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: railTex.map,
      bumpMap: railTex.bumpMap,
      bumpScale: 0.06,
      metalness: 0.72,
      roughness: 0.34,
      envMapIntensity: 1.4,
      side: THREE.DoubleSide,
    })
  );
  const postMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c646d,
      metalness: 0.62,
      roughness: 0.48,
    })
  );

  for (const side of [-1, 1]) {
    const rPos: number[] = [];
    const rUvs: number[] = [];
    const rIdx: number[] = [];
    const hBot = 0.38;
    const hTop = 0.76;
    for (let i = 0; i <= n; i++) {
      const p = TRACK_POINTS[i % n];
      const u = (i === n ? TRACK_LENGTH : p.s) * 0.25;
      const ox = p.x + p.rx * side * BARRIER_HALF_WIDTH;
      const oz = p.z + p.rz * side * BARRIER_HALF_WIDTH;
      rPos.push(ox, p.y + hBot, oz);
      rUvs.push(u, 0);
      rPos.push(ox, p.y + hTop, oz);
      rUvs.push(u, 1);
      if (i < n) {
        const a = i * 2;
        const b = i * 2 + 1;
        const c = (i + 1) * 2;
        const d = (i + 1) * 2 + 1;
        if (side === 1) {
          rIdx.push(a, b, c, b, d, c);
        } else {
          rIdx.push(a, c, b, b, c, d);
        }
      }
    }
    const rGeo = track(new THREE.BufferGeometry());
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    const rMesh = new THREE.Mesh(rGeo, railMat);
    rMesh.receiveShadow = !isSoftwareGl;
    scene.add(rMesh);
  }

  // Instanced guardrail vertical posts + red/white reflective delineators (huge speed/curve cue!)
  const dummy = new THREE.Object3D();
  const postStep = 3;
  const postCount = Math.floor(n / postStep) * 2;
  const postGeo = track(new THREE.BoxGeometry(0.14, 0.80, 0.14));
  const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);

  const reflStep = 6;
  const reflCount = Math.floor(n / reflStep) * 2;
  const reflGeo = track(new THREE.BoxGeometry(0.08, 0.20, 0.08));
  const reflMatRight = track(new THREE.MeshStandardMaterial({ color: 0xe83428, emissive: 0x701008, emissiveIntensity: 0.45, roughness: 0.28, metalness: 0.2 }));
  const reflMatLeft = track(new THREE.MeshStandardMaterial({ color: 0xf4f6f8, emissive: 0x555b62, emissiveIntensity: 0.25, roughness: 0.28, metalness: 0.2 }));
  const reflRight = new THREE.InstancedMesh(reflGeo, reflMatRight, Math.floor(reflCount / 2) + 2);
  const reflLeft = new THREE.InstancedMesh(reflGeo, reflMatLeft, Math.floor(reflCount / 2) + 2);

  let pIdx = 0;
  let rrIdx = 0;
  let rlIdx = 0;
  for (let i = 0; i < n; i += postStep) {
    const p = TRACK_POINTS[i];
    const heading = Math.atan2(p.tx, p.tz);
    for (const side of [-1, 1]) {
      dummy.position.set(
        p.x + p.rx * side * (BARRIER_HALF_WIDTH + 0.08),
        p.y + 0.36,
        p.z + p.rz * side * (BARRIER_HALF_WIDTH + 0.08)
      );
      dummy.rotation.set(0, heading, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(pIdx++, dummy.matrix);

      if (i % reflStep === 0) {
        dummy.position.set(
          p.x + p.rx * side * (BARRIER_HALF_WIDTH - 0.04),
          p.y + 0.88,
          p.z + p.rz * side * (BARRIER_HALF_WIDTH - 0.04)
        );
        dummy.updateMatrix();
        if (side === 1 && rrIdx < reflRight.count) reflRight.setMatrixAt(rrIdx++, dummy.matrix);
        if (side === -1 && rlIdx < reflLeft.count) reflLeft.setMatrixAt(rlIdx++, dummy.matrix);
      }
    }
  }
  posts.count = pIdx;
  reflRight.count = rrIdx;
  reflLeft.count = rlIdx;
  posts.instanceMatrix.needsUpdate = true;
  reflRight.instanceMatrix.needsUpdate = true;
  reflLeft.instanceMatrix.needsUpdate = true;
  posts.computeBoundingSphere();
  reflRight.computeBoundingSphere();
  reflLeft.computeBoundingSphere();
  scene.add(posts, reflRight, reflLeft);

  // --- 4. Instanced Modern Highway Streetlamps with Luminaire Heads ---
  const poleStep = 14;
  const poleCount = Math.floor(n / poleStep);
  const poleGeo = track(new THREE.CylinderGeometry(0.08, 0.14, 8.6, 8));
  const armGeo = track(new THREE.BoxGeometry(2.8, 0.12, 0.14));
  const headGeo = track(new THREE.BoxGeometry(0.85, 0.16, 0.36));
  const headMat = track(new THREE.MeshStandardMaterial({ color: 0xe6eef6, emissive: 0xffe4b8, emissiveIntensity: 0.25, roughness: 0.2, metalness: 0.4 }));
  const poles = new THREE.InstancedMesh(poleGeo, postMat, poleCount);
  const arms = new THREE.InstancedMesh(armGeo, postMat, poleCount);
  const lamps = new THREE.InstancedMesh(headGeo, headMat, poleCount);

  let lIdx = 0;
  for (let i = 0; i < n; i += poleStep) {
    const p = TRACK_POINTS[i];
    const side = -1;
    const px = p.x + p.rx * side * (BARRIER_HALF_WIDTH + 0.65);
    const pz = p.z + p.rz * side * (BARRIER_HALF_WIDTH + 0.65);
    const heading = Math.atan2(p.tx, p.tz);

    dummy.position.set(px, p.y + 4.3, pz);
    dummy.rotation.set(0, heading, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    poles.setMatrixAt(lIdx, dummy.matrix);

    dummy.position.set(px - p.rx * side * 1.35, p.y + 8.5, pz - p.rz * side * 1.35);
    dummy.rotation.set(0, heading + Math.PI / 2, 0);
    dummy.updateMatrix();
    arms.setMatrixAt(lIdx, dummy.matrix);

    dummy.position.set(px - p.rx * side * 2.55, p.y + 8.42, pz - p.rz * side * 2.55);
    dummy.rotation.set(0, heading + Math.PI / 2, 0);
    dummy.updateMatrix();
    lamps.setMatrixAt(lIdx, dummy.matrix);
    lIdx++;
  }
  poles.count = arms.count = lamps.count = lIdx;
  poles.instanceMatrix.needsUpdate = true;
  arms.instanceMatrix.needsUpdate = true;
  lamps.instanceMatrix.needsUpdate = true;
  poles.computeBoundingSphere();
  arms.computeBoundingSphere();
  lamps.computeBoundingSphere();
  scene.add(poles, arms, lamps);

  // --- 5. Overhead Highway Gantries & Turkish Straightaway Distance Signs ---
  const gantryMat = track(
    new THREE.MeshStandardMaterial({ color: 0xcbd3dc, metalness: 0.72, roughness: 0.30, envMapIntensity: 1.5 })
  );
  const buildGantry = (zPos: number, bannerLabel: string) => {
    const grp = new THREE.Group();
    const pilGeo = track(new THREE.BoxGeometry(0.46, 7.8, 0.46));
    for (const side of [-1, 1]) {
      const pil = new THREE.Mesh(pilGeo, gantryMat);
      pil.position.set(side * (BARRIER_HALF_WIDTH + 0.75), 3.9, zPos);
      grp.add(pil);
    }
    const beamGeo = track(new THREE.BoxGeometry((BARRIER_HALF_WIDTH + 1.0) * 2, 0.62, 0.58));
    const beam = new THREE.Mesh(beamGeo, gantryMat);
    beam.position.set(0, 7.45, zPos);
    grp.add(beam);

    const bTex = track(createSignTexture(bannerLabel, maxAniso));
    const bMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, map: bTex, roughness: 0.32, metalness: 0.1 }));
    const board = new THREE.Mesh(track(new THREE.BoxGeometry(7.2, 1.48, 0.18)), bMat);
    board.position.set(0, 7.45, zPos + 0.34);
    grp.add(board);
    scene.add(grp);
  };
  buildGantry(-12, '0m · BAŞLA');
  buildGantry(-1250, 'SAHİL OTOYOLU · E-87');

  const markers = getStraightDistanceMarkers();
  const signPostGeo = track(new THREE.CylinderGeometry(0.08, 0.09, 4.0, 8));
  const signBoardGeo = track(new THREE.BoxGeometry(3.4, 1.25, 0.12));
  for (const m of markers) {
    if (m.distanceM === 0) continue;
    const grp = new THREE.Group();
    grp.position.set(m.x + 0.4, m.y, m.z);
    const sp = new THREE.Mesh(signPostGeo, postMat);
    sp.position.y = 2.0;
    grp.add(sp);
    const sTex = track(createSignTexture(m.label, maxAniso));
    const sMat = track(new THREE.MeshStandardMaterial({ color: 0xffffff, map: sTex, roughness: 0.32 }));
    const board = new THREE.Mesh(signBoardGeo, sMat);
    board.position.set(0, 3.85, 0);
    grp.add(board);
    scene.add(grp);
  }

  // --- 6. Textured Rolling Mediterranean Coastal-Mountain Terrain ---
  const terrainTex = createTerrainTextures(maxAniso);
  track(terrainTex.map);
  track(terrainTex.normalMap);

  const terrainW = 3900;
  const terrainD = 5000;
  const segX = isSoftwareGl ? 72 : 104;
  const segZ = isSoftwareGl ? 84 : 128;
  const terrGeo = track(new THREE.PlaneGeometry(terrainW, terrainD, segX, segZ));
  terrGeo.rotateX(-Math.PI / 2);
  terrGeo.translate(420, 0, -1350);

  const tPos = terrGeo.attributes.position as THREE.BufferAttribute;
  const tColors = new Float32Array(tPos.count * 3);
  const cMeadow = new THREE.Color(0x6f8b48);
  const cDryGold = new THREE.Color(0x9b8c56);
  const cLimestone = new THREE.Color(0x7c7e76);
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i);
    const wz = tPos.getZ(i);
    const info = findClosestTrackPoint(wx, wz);
    const wy = terrainHeightAt(wx, wz, info);
    tPos.setY(i, wy);

    if (wy < 16) {
      cTmp.copy(cMeadow).lerp(cDryGold, Math.min(1, wy / 18));
    } else if (wy < 54) {
      cTmp.copy(cDryGold).lerp(cLimestone, Math.min(1, (wy - 16) / 38));
    } else {
      cTmp.copy(cLimestone);
    }
    const patch = 0.90 + Math.sin(wx * 0.009 + wz * 0.011) * 0.10;
    tColors[i * 3] = cTmp.r * patch;
    tColors[i * 3 + 1] = cTmp.g * patch;
    tColors[i * 3 + 2] = cTmp.b * patch;
  }
  terrGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrGeo.computeVertexNormals();

  const terrMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: terrainTex.map,
      normalMap: terrainTex.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.0,
    })
  );
  const terrMesh = new THREE.Mesh(terrGeo, terrMat);
  terrMesh.receiveShadow = !isSoftwareGl;
  scene.add(terrMesh);

  // --- 7. Sparkling Distant Aegean Sea Plane (East Coastal Horizon!) ---
  const seaGeo = track(new THREE.PlaneGeometry(2400, 5200, 1, 1));
  seaGeo.rotateX(-Math.PI / 2);
  const seaMat = track(
    new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        sunDir: { value: SUN_DIR.clone() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 V = normalize(cameraPosition - vWorldPos);
          float w1 = sin(vWorldPos.x * 0.08 + uTime * 1.1) * cos(vWorldPos.z * 0.06 - uTime * 0.8);
          float w2 = sin(vWorldPos.x * 0.16 - vWorldPos.z * 0.12 + uTime * 1.4);
          vec3 N = normalize(vec3((w1 + w2 * 0.5) * 0.06, 1.0, (w1 - w2 * 0.5) * 0.06));
          float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          vec3 deepBlue = vec3(0.06, 0.28, 0.52);
          vec3 skyRefl = vec3(0.56, 0.78, 0.94);
          vec3 col = mix(deepBlue, skyRefl, clamp(fres * 1.1 + 0.15, 0.0, 1.0));
          vec3 H = normalize(sunDir + V);
          col += vec3(1.0, 0.94, 0.80) * pow(max(dot(N, H), 0.0), 96.0) * 1.4;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );
  const seaMesh = new THREE.Mesh(seaGeo, seaMat);
  seaMesh.position.set(2180, -0.15, -1350);
  scene.add(seaMesh);

  // --- 8. Shared Bark, Foliage & Limestone Textures for Rich Natural Vegetation ---
  const barkTex = createBarkTexture(maxAniso);
  track(barkTex.map);
  track(barkTex.bumpMap);
  const barkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: barkTex.map,
      bumpMap: barkTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.94,
    })
  );

  const foliageTex = createFoliageTexture(maxAniso);
  track(foliageTex.map);
  track(foliageTex.bumpMap);
  const foliageMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: foliageTex.map,
      bumpMap: foliageTex.bumpMap,
      bumpScale: 0.14,
      roughness: 0.86,
      metalness: 0.0,
    })
  );

  const rockTex = track(createRockTexture(maxAniso));
  const rockMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rockTex,
      roughness: 0.93,
      metalness: 0.02,
    })
  );

  let seed = 9001;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const colorObj = new THREE.Color();

  // Species A: Tall sculpted Mediterranean Cypress trees (flame-silhouette LatheGeometry!)
  const cypressProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.95, 0.6),
    new THREE.Vector2(1.22, 2.2),
    new THREE.Vector2(1.12, 4.4),
    new THREE.Vector2(0.82, 6.8),
    new THREE.Vector2(0.45, 8.8),
    new THREE.Vector2(0.0, 10.6),
  ];
  const cypressCrownGeo = track(new THREE.LatheGeometry(cypressProfile, 9));
  cypressCrownGeo.translate(0, 1.35, 0);
  const cypressTrunkGeo = track(new THREE.CylinderGeometry(0.14, 0.24, 2.0, 6));
  cypressTrunkGeo.translate(0, 1.0, 0);

  const maxCypress = 300;
  const cypTrunks = new THREE.InstancedMesh(cypressTrunkGeo, barkMat, maxCypress);
  const cypCrowns = new THREE.InstancedMesh(cypressCrownGeo, foliageMat, maxCypress);

  // Species B: Spreading Mediterranean Stone / Umbrella Pines (full layered textured crown)
  const pineTrunkGeo = track(new THREE.CylinderGeometry(0.19, 0.35, 4.6, 7));
  pineTrunkGeo.translate(0, 2.3, 0);
  const pineCrownMainGeo = track(new THREE.IcosahedronGeometry(3.0, 1));
  pineCrownMainGeo.scale(1.36, 0.62, 1.28);
  pineCrownMainGeo.translate(0, 4.85, 0);
  const pineCrownTopGeo = track(new THREE.IcosahedronGeometry(2.15, 1));
  pineCrownTopGeo.scale(1.22, 0.56, 1.16);
  pineCrownTopGeo.translate(0.35, 5.75, -0.2);

  const maxPines = 280;
  const pineTrunks = new THREE.InstancedMesh(pineTrunkGeo, barkMat, maxPines);
  const pineCrownsA = new THREE.InstancedMesh(pineCrownMainGeo, foliageMat, maxPines);
  const pineCrownsB = new THREE.InstancedMesh(pineCrownTopGeo, foliageMat, maxPines);

  // Species C: Coastal Olive / Maquis Shrubs lining embankments
  const shrubGeo = track(new THREE.IcosahedronGeometry(0.95, 1));
  shrubGeo.scale(1.25, 0.72, 1.15);
  shrubGeo.translate(0, 0.45, 0);
  const maxShrubs = 280;
  const shrubs = new THREE.InstancedMesh(shrubGeo, foliageMat, maxShrubs);

  // Coastal limestone boulders scattered on slopes
  const rockGeo = track(new THREE.DodecahedronGeometry(1.25, 0));
  rockGeo.scale(1.35, 0.75, 1.1);
  rockGeo.translate(0, 0.35, 0);
  const maxRocks = 140;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, maxRocks);

  let cypIdx = 0;
  let pineIdx = 0;
  let shrubIdx = 0;
  let rockIdx = 0;

  for (let i = 0; i < n; i += 2) {
    const p = TRACK_POINTS[i];
    for (const side of [-1, 1]) {
      // Shrubs close behind guardrails
      if (shrubIdx < maxShrubs && rand() < 0.48) {
        const dist = BARRIER_HALF_WIDTH + 3.2 + rand() * 14;
        const sx = p.x + p.rx * side * dist + (rand() - 0.5) * 4;
        const sz = p.z + p.rz * side * dist + (rand() - 0.5) * 4;
        const info = findClosestTrackPoint(sx, sz, i);
        if (Math.abs(info.lateralOffset) >= BARRIER_HALF_WIDTH + 2.8) {
          const sy = terrainHeightAt(sx, sz, info);
          const sc = 0.65 + rand() * 0.95;
          dummy.position.set(sx, sy - 0.08, sz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(sc * (0.9 + rand() * 0.3), sc * (0.8 + rand() * 0.4), sc);
          dummy.updateMatrix();
          shrubs.setMatrixAt(shrubIdx, dummy.matrix);
          colorObj.setHSL(0.24 + (rand() - 0.5) * 0.06, 0.30 + rand() * 0.14, 0.55 + rand() * 0.22);
          shrubs.setColorAt(shrubIdx, colorObj);
          shrubIdx++;
        }
      }

      // Rocks on outer embankments & hillsides
      if (rockIdx < maxRocks && rand() < 0.24) {
        const dist = BARRIER_HALF_WIDTH + 8 + rand() * 68;
        const rxPos = p.x + p.rx * side * dist + (rand() - 0.5) * 6;
        const rzPos = p.z + p.rz * side * dist + (rand() - 0.5) * 6;
        const info = findClosestTrackPoint(rxPos, rzPos, i);
        if (Math.abs(info.lateralOffset) >= BARRIER_HALF_WIDTH + 6.5) {
          const ryPos = terrainHeightAt(rxPos, rzPos, info);
          const sc = 0.6 + rand() * 2.1;
          dummy.position.set(rxPos, ryPos - 0.22, rzPos);
          dummy.rotation.set(rand() * 0.25, rand() * Math.PI * 2, rand() * 0.25);
          dummy.scale.set(sc * (0.8 + rand() * 0.5), sc * (0.6 + rand() * 0.5), sc);
          dummy.updateMatrix();
          rocks.setMatrixAt(rockIdx, dummy.matrix);
          const shade = 0.72 + rand() * 0.34;
          colorObj.setRGB(shade, shade * 0.98, shade * 0.92);
          rocks.setColorAt(rockIdx, colorObj);
          rockIdx++;
        }
      }

      // Trees mixed organically: Cypress & Stone Pine
      if (rand() > 0.80) continue;
      const dist = BARRIER_HALF_WIDTH + 9.0 + rand() * 62;
      const tx = p.x + p.rx * side * dist + (rand() - 0.5) * 6;
      const tz = p.z + p.rz * side * dist + (rand() - 0.5) * 6;
      const info = findClosestTrackPoint(tx, tz, i);
      if (Math.abs(info.lateralOffset) < BARRIER_HALF_WIDTH + 7.5) continue;
      const ty = terrainHeightAt(tx, tz, info);

      if (rand() < 0.52 && cypIdx < maxCypress) {
        const sXZ = 0.78 + rand() * 0.45;
        const sY = 0.85 + rand() * 0.65;
        dummy.position.set(tx, ty - 0.18, tz);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(sXZ, sY, sXZ);
        dummy.updateMatrix();
        cypTrunks.setMatrixAt(cypIdx, dummy.matrix);
        cypCrowns.setMatrixAt(cypIdx, dummy.matrix);
        colorObj.setHSL(0.28 + (rand() - 0.5) * 0.04, 0.28 + rand() * 0.10, 0.46 + rand() * 0.18);
        cypCrowns.setColorAt(cypIdx, colorObj);
        cypIdx++;
      } else if (pineIdx < maxPines) {
        const sXZ = 0.85 + rand() * 0.72;
        const sY = 0.80 + rand() * 0.58;
        dummy.position.set(tx, ty - 0.18, tz);
        dummy.rotation.set(0, rand() * Math.PI * 2, 0);
        dummy.scale.set(sXZ, sY, sXZ);
        dummy.updateMatrix();
        pineTrunks.setMatrixAt(pineIdx, dummy.matrix);
        pineCrownsA.setMatrixAt(pineIdx, dummy.matrix);
        pineCrownsB.setMatrixAt(pineIdx, dummy.matrix);
        colorObj.setHSL(0.25 + (rand() - 0.5) * 0.05, 0.34 + rand() * 0.14, 0.50 + rand() * 0.20);
        pineCrownsA.setColorAt(pineIdx, colorObj);
        colorObj.offsetHSL(0.01, 0.02, 0.08);
        pineCrownsB.setColorAt(pineIdx, colorObj);
        pineIdx++;
      }
    }
  }

  for (const [m, count] of [
    [cypTrunks, cypIdx],
    [cypCrowns, cypIdx],
    [pineTrunks, pineIdx],
    [pineCrownsA, pineIdx],
    [pineCrownsB, pineIdx],
    [shrubs, shrubIdx],
    [rocks, rockIdx],
  ] as [THREE.InstancedMesh, number][]) {
    m.count = count;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
    scene.add(m);
  }

  // --- 9. Distant Mediterranean Villas with Terracotta Roofs perched on Sunlit Hills ---
  const stuccoMat = track(new THREE.MeshStandardMaterial({ color: 0xf0e9dc, roughness: 0.90 }));
  const roofMat = track(new THREE.MeshStandardMaterial({ color: 0xb85a3a, roughness: 0.82 }));
  const winMat = track(new THREE.MeshStandardMaterial({ color: 0x263240, roughness: 0.25, metalness: 0.35 }));
  const villaCoords: [number, number, number][] = [
    [-125, -420, 0.4],
    [-148, -460, 0.2],
    [-132, -980, -0.35],
    [135, -680, 0.5],
    [160, -730, 0.15],
    [-165, -1480, 0.6],
    [140, -1650, -0.4],
    [175, -1980, 0.25],
    [-140, -2120, -0.2],
    [980, -1450, 1.1],
    [1010, -1520, 0.9],
  ];
  const wallGeo = track(new THREE.BoxGeometry(10.5, 5.2, 8.2));
  const villaRoofGeo = track(new THREE.ConeGeometry(8.2, 3.0, 4));
  villaRoofGeo.rotateY(Math.PI / 4);
  const vWinGeo = track(new THREE.BoxGeometry(1.5, 1.3, 0.15));

  for (const [vx, vz, rot] of villaCoords) {
    const info = findClosestTrackPoint(vx, vz);
    const vy = terrainHeightAt(vx, vz, info);
    const vGrp = new THREE.Group();
    vGrp.position.set(vx, vy - 0.6, vz);
    vGrp.rotation.y = rot;
    const sc = 0.9 + rand() * 0.45;
    vGrp.scale.setScalar(sc);

    const walls = new THREE.Mesh(wallGeo, stuccoMat);
    walls.position.y = 2.6;
    vGrp.add(walls);

    const roof = new THREE.Mesh(villaRoofGeo, roofMat);
    roof.position.y = 6.6;
    roof.scale.set(1.05, 1, 0.85);
    vGrp.add(roof);

    for (const wx of [-2.8, 0, 2.8]) {
      const wMesh = new THREE.Mesh(vWinGeo, winMat);
      wMesh.position.set(wx, 3.2, 4.12);
      vGrp.add(wMesh);
    }
    scene.add(vGrp);
  }

  return {
    sunLight,
    update: (timeSec: number, cameraPos: THREE.Vector3) => {
      skyMat.uniforms.uTime.value = timeSec;
      seaMat.uniforms.uTime.value = timeSec;
      skyDome.position.copy(cameraPos);
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
