import * as THREE from 'three';
import { EngineAudio } from './audio';
import { buildBmwF30, BmwF30Rig } from './bmwModel';
import {
  createInitialVehicleState,
  resetVehiclePosition,
  setManualGear,
  shiftGearDown,
  shiftGearUp,
  stepVehiclePhysics,
} from './physics';
import { buildHighwayWorld, buildOutdoorEnvironment, WorldHandles } from './sceneBuilder';
import {
  CameraMode,
  ControlInput,
  GamePhase,
  HudSnapshot,
  VehicleState,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPhaseChange?: (phase: GamePhase) => void;
}

const CAMERA_MODES: CameraMode[] = ['chase', 'cockpit', 'close', 'hood', 'orbit'];

// Zero-GC scratch objects outside render loop
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _dummy = new THREE.Object3D();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class DrivingEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private bmw: BmwF30Rig;
  private world: WorldHandles;
  private audio: EngineAudio;
  private state: VehicleState;
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase';

  // Loop management
  private frameId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private hudEmitAccum = 0;
  private disposed = false;

  // Input states
  private keys = new Set<string>();
  private touchInput: ControlInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

  // Camera orbit state (used on Title Screen & Orbit mode)
  private orbitYaw = -0.62; // matches user's attached front-3/4 photo angle!
  private orbitPitch = 0.19;
  private orbitDist = 5.45;
  // Interior cockpit free-look head angle (radians)
  private cockpitHeadYaw = 0;
  private cockpitHeadPitch = 0;
  private cockpitTargetYaw = 0;
  private cockpitTargetPitch = 0;
  private isDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private trauma = 0;
  private camPosCurrent = new THREE.Vector3();
  private camLookCurrent = new THREE.Vector3();
  private camInitialized = false;

  // Zero-GC tire smoke/dust ring buffer (InstancedMesh)
  private smokePoolSize = 90;
  private smokeMesh: THREE.InstancedMesh;
  private smokeData: { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; maxLife: number; size: number }[] = [];
  private smokeHead = 0;
  private smokeSpawnAccum = 0;

  // Zero-GC skidmark decal pool (InstancedMesh)
  private skidPoolSize = 220;
  private skidMesh: THREE.InstancedMesh;
  private skidHead = 0;
  private skidSpawnAccum = 0;

  constructor(container: HTMLElement, callbacks: EngineCallbacks, initialPhase: GamePhase = 'title') {
    this.container = container;
    this.callbacks = callbacks;
    this.phase = initialPhase;
    this.isSoftwareGl = detectSoftwareGl();

    // Renderer setup (software-WebGL safe)
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.04;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    container.appendChild(this.renderer.domElement);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // Scene & outdoor sky/cloud/sun PMREM environment map for metallic car & asphalt reflections
    this.scene = new THREE.Scene();
    this.scene.environment = buildOutdoorEnvironment(this.renderer);

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.15, 4200);

    // Build sunlit Turkish highway world + exact white BMW F30 M Sport
    this.world = buildHighwayWorld(this.scene, maxAniso, this.isSoftwareGl);
    this.bmw = buildBmwF30(maxAniso, this.isSoftwareGl);
    this.scene.add(this.bmw.root);

    // Smoke / Dust InstancedMesh pool
    const smokeGeo = new THREE.SphereGeometry(0.26, 7, 6);
    const smokeMat = new THREE.MeshBasicMaterial({
      color: 0xe6e8eb,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    this.smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, this.smokePoolSize);
    this.smokeMesh.frustumCulled = false;
    for (let i = 0; i < this.smokePoolSize; i++) {
      this.smokeData.push({ x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1, size: 0 });
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.smokeMesh);

    // Skidmark InstancedMesh pool
    const skidGeo = new THREE.PlaneGeometry(0.26, 0.72);
    skidGeo.rotateX(-Math.PI / 2);
    const skidMat = new THREE.MeshBasicMaterial({
      color: 0x0f1012,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.skidMesh = new THREE.InstancedMesh(skidGeo, skidMat, this.skidPoolSize);
    this.skidMesh.frustumCulled = false;
    for (let i = 0; i < this.skidPoolSize; i++) {
      _dummy.position.set(0, -50, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.skidMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.scene.add(this.skidMesh);

    // Audio & Physics State
    this.audio = new EngineAudio();
    this.state = createInitialVehicleState(true);

    // Sync initial visual position
    this.syncCarVisuals();
    this.updateCameraImmediate();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();

    // Handle initial phase & emit HUD snapshot
    this.emitHud();
    this.lastTimestamp = performance.now();
    this.scheduleNextFrame();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown, { passive: false });
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('dblclick', this.handleDoubleClick);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private unbindEvents(): void {
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleBlur);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('dblclick', this.handleDoubleClick);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.touchInput.throttle = 0;
    this.touchInput.brake = 0;
    this.touchInput.steer = 0;
    this.touchInput.handbrake = false;
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'Space'
    ) {
      e.preventDefault();
    }

    if (this.phase === 'title') {
      if (code === 'Enter' || code === 'Space') {
        this.startPlaying();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (!e.repeat) {
        if (this.phase === 'playing') this.setPhase('paused');
        else if (this.phase === 'paused') this.setPhase('playing');
      }
      return;
    }

    if (this.phase === 'playing' && !e.repeat) {
      if (code === 'KeyC') this.cycleCamera();
      else if (code === 'KeyV') {
        this.setCameraMode(this.cameraMode === 'cockpit' ? 'chase' : 'cockpit');
      } else if (code === 'KeyE' || code === 'ShiftLeft' || code === 'ShiftRight') {
        this.shiftUp();
      } else if (code === 'KeyQ' || code === 'ControlLeft' || code === 'ControlRight') {
        this.shiftDown();
      } else if (code === 'KeyN') {
        this.setGear(0);
      } else if (code === 'Digit1') {
        this.setGear(1);
      } else if (code === 'Digit2') {
        this.setGear(2);
      } else if (code === 'Digit3') {
        this.setGear(3);
      } else if (code === 'Digit4') {
        this.setGear(4);
      } else if (code === 'Digit5') {
        this.setGear(5);
      } else if (code === 'Digit6') {
        this.setGear(6);
      } else if (code === 'KeyK') {
        this.cockpitTargetYaw = 0;
        this.cockpitTargetPitch = 0;
      } else if (code === 'KeyT') this.toggleDsc();
      else if (code === 'KeyM') this.toggleMute();
      else if (code === 'KeyR') this.resetCar();
    }

    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private handleDoubleClick = (): void => {
    if (this.phase === 'playing' && this.cameraMode === 'cockpit') {
      this.cockpitTargetYaw = 0;
      this.cockpitTargetPitch = 0;
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.phase === 'title' || this.cameraMode === 'orbit' || this.cameraMode === 'cockpit') {
      this.isDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.cameraMode === 'cockpit' && this.phase === 'playing') {
      // Natural head turn: dragging right looks right (+yaw), dragging up looks up (+pitch)
      this.cockpitTargetYaw = Math.max(-1.45, Math.min(1.45, this.cockpitTargetYaw + dx * 0.0055));
      this.cockpitTargetPitch = Math.max(-0.36, Math.min(0.36, this.cockpitTargetPitch - dy * 0.0045));
    } else {
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = Math.max(0.05, Math.min(0.65, this.orbitPitch + dy * 0.005));
    }
  };

  private handlePointerUp = (): void => {
    this.isDragging = false;
  };

  public setTouchInput(partial: Partial<ControlInput>): void {
    Object.assign(this.touchInput, partial);
  }

  public startPlaying(): void {
    this.audio.unlock();
    this.keys.clear();
    this.setPhase('playing');
    this.camInitialized = false;
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    document.body.dataset.state = phase;
    if (phase === 'playing') {
      this.audio.unlock();
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
    } else {
      this.keys.clear();
    }
    this.callbacks.onPhaseChange?.(phase);
    this.emitHud();
  }

  public resetCar(): void {
    resetVehiclePosition(this.state);
    this.camInitialized = false;
    this.emitHud();
  }

  public cycleCamera(): void {
    const idx = CAMERA_MODES.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_MODES[(idx + 1) % CAMERA_MODES.length];
    if (this.cameraMode === 'orbit') {
      this.orbitYaw = -0.62;
      this.orbitPitch = 0.2;
      this.orbitDist = 5.45;
    }
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.emitHud();
  }

  public shiftUp(): void {
    if (shiftGearUp(this.state)) {
      this.emitHud();
    }
  }

  public shiftDown(): void {
    if (shiftGearDown(this.state)) {
      this.emitHud();
    }
  }

  public setGear(gear: number): void {
    if (setManualGear(this.state, gear)) {
      this.emitHud();
    }
  }

  public toggleDsc(): void {
    this.state.dscEnabled = !this.state.dscEnabled;
    this.emitHud();
  }

  public toggleMute(): void {
    this.audio.toggleMute();
    this.emitHud();
  }

  private readInput(): ControlInput {
    let throttle = this.touchInput.throttle;
    let brake = this.touchInput.brake;
    let steer = this.touchInput.steer;
    let handbrake = this.touchInput.handbrake;

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) throttle = 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) brake = 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) steer -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) steer += 1;
    if (this.keys.has('Space')) handbrake = true;

    steer = Math.max(-1, Math.min(1, steer));
    return { throttle, brake, steer, handbrake };
  }

  private syncCarVisuals(): void {
    const s = this.state;
    // Root sits on road surface; yaw convention: yaw=0 faces -Z, +yaw rotates right (-Y rot)
    this.bmw.root.position.set(s.x, s.y, s.z);
    this.bmw.root.rotation.y = -s.yaw;

    // Suspension chassis pitch (squat/dive), roll (cornering lean) & road slope
    this.bmw.chassis.rotation.x = s.pitch + s.roadPitch;
    this.bmw.chassis.rotation.z = s.roll;

    // Front wheel steering angles (positive steerInput = right turn = -Y rot)
    this.bmw.wheelPivots.fl.rotation.y = -s.steerAngle;
    this.bmw.wheelPivots.fr.rotation.y = -s.steerAngle;

    // Spin wheels forward (-X rotation moves top forward toward -Z)
    const spin = -s.wheelSpin;
    this.bmw.wheelMeshes.fl.rotation.x = spin;
    this.bmw.wheelMeshes.fr.rotation.x = spin;
    this.bmw.wheelMeshes.rl.rotation.x = spin;
    this.bmw.wheelMeshes.rr.rotation.x = spin;

    // Dynamic brake & reverse lights
    const brakeIntensity = s.brakeLightsOn ? 3.2 : 0.35;
    for (const m of this.bmw.brakeLightMats) {
      m.emissiveIntensity = brakeIntensity;
    }
    this.bmw.reverseLightMat.emissiveIntensity = s.reverseLightsOn ? 2.2 : 0.0;

    // --- Sync Animated BMW F30 M Sport Interior Cockpit Controls ---
    const intr = this.bmw.interior;
    // Steering wheel rotates realistically (~5.5x front wheel angle)
    intr.steeringWheel.rotation.z = -s.steerAngle * 5.5;

    // H-pattern physical gear shifter tilt angles (R, N, 1..6)
    let targetShiftX = 0; // forward/back tilt (rot X: - tilts forward toward -Z, + tilts back)
    let targetShiftZ = 0; // left/right tilt (rot Z: + tilts left toward -X, - tilts right)
    switch (s.gear) {
      case -1: // R: far left, forward
        targetShiftX = -0.24;
        targetShiftZ = 0.25;
        break;
      case 0: // N: centered
        targetShiftX = 0;
        targetShiftZ = 0;
        break;
      case 1: // 1: left, forward
        targetShiftX = -0.24;
        targetShiftZ = 0.14;
        break;
      case 2: // 2: left, back
        targetShiftX = 0.24;
        targetShiftZ = 0.14;
        break;
      case 3: // 3: center, forward
        targetShiftX = -0.24;
        targetShiftZ = 0;
        break;
      case 4: // 4: center, back
        targetShiftX = 0.24;
        targetShiftZ = 0;
        break;
      case 5: // 5: right, forward
        targetShiftX = -0.24;
        targetShiftZ = -0.14;
        break;
      case 6: // 6: right, back
        targetShiftX = 0.24;
        targetShiftZ = -0.14;
        break;
    }
    intr.gearShifter.rotation.x += (targetShiftX - intr.gearShifter.rotation.x) * 0.28;
    intr.gearShifter.rotation.z += (targetShiftZ - intr.gearShifter.rotation.z) * 0.28;

    // Mechanical handbrake lever lifts up when Space / handbrake pressed
    const targetHb = s.handbrakeInput ? 0.42 : 0;
    intr.handbrakeLever.rotation.x += (targetHb - intr.handbrakeLever.rotation.x) * 0.3;

    // Aluminum pedals (gas floor-hinged -, brake/clutch top-hinged + depress toward firewall)
    intr.gasPedal.rotation.x = -s.throttleInput * 0.28;
    intr.brakePedal.rotation.x = s.brakeInput * 0.28;
    const clutchDepress = s.shiftTimer > 0 ? Math.min(1, s.shiftTimer / 0.08) : 0;
    intr.clutchPedal.rotation.x = clutchDepress * 0.32;

    // Analog cluster needles matching BMW dial sweep (0 -> 260 km/h, 0 -> 7000 RPM)
    const speedRatioDial = Math.min(1, Math.max(0, s.speedKmh / 260));
    const rpmRatioDial = Math.min(1, Math.max(0, s.rpm / 7000));
    intr.speedNeedle.rotation.z = (0.72 - 1.44 * speedRatioDial) * Math.PI;
    intr.rpmNeedle.rotation.z = (0.72 - 1.44 * rpmRatioDial) * Math.PI;

    // Keep directional sun shadow frustum aligned to the sunlit sky vector around the car
    this.world.sunLight.position.set(s.x + 56, s.y + 42, s.z - 114);
    this.world.sunLight.target.position.set(s.x, s.y, s.z);
  }

  private spawnSmokeAndSkids(dt: number): void {
    const s = this.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);

    // Emit smoke/dust when skidding or driving on dirt/grass shoulder
    const emitSmoke = s.isSkiddingRear || (s.surface === 'grass' && s.speedMs > 5);
    if (emitSmoke) {
      this.smokeSpawnAccum += dt;
      if (this.smokeSpawnAccum >= 0.032) {
        this.smokeSpawnAccum = 0;
        for (const side of [-0.785, 0.785]) {
          // Rear wheel world coordinates
          const lx = side;
          const lz = 1.405;
          const wx = s.x + lx * cosY - lz * sinY;
          const wz = s.z + lx * sinY + lz * cosY;

          const p = this.smokeData[this.smokeHead];
          this.smokeHead = (this.smokeHead + 1) % this.smokePoolSize;
          p.x = wx + (Math.random() - 0.5) * 0.14;
          p.y = s.y + 0.16;
          p.z = wz + (Math.random() - 0.5) * 0.14;
          p.vx = (Math.random() - 0.5) * 0.8;
          p.vy = 0.65 + Math.random() * 0.55;
          p.vz = (Math.random() - 0.5) * 0.8;
          p.life = 0;
          p.maxLife = 0.75 + Math.random() * 0.45;
          p.size = 0.65 + Math.random() * 0.45;
        }
      }
    }

    // Update smoke particle pool
    for (let i = 0; i < this.smokePoolSize; i++) {
      const p = this.smokeData[i];
      if (p.size <= 0) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.size = 0;
        _dummy.position.set(0, -50, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.smokeMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      const scale = p.size * (0.6 + t * 2.2) * (1 - t * 0.55);
      _dummy.position.set(p.x, p.y, p.z);
      _dummy.scale.setScalar(Math.max(0.01, scale));
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      this.smokeMesh.setMatrixAt(i, _dummy.matrix);
    }
    this.smokeMesh.instanceMatrix.needsUpdate = true;

    // Emit dark rubber skidmarks on asphalt
    if ((s.isSkiddingRear || s.isSkiddingFront) && s.surface === 'asphalt' && s.speedMs > 4) {
      this.skidSpawnAccum += dt;
      if (this.skidSpawnAccum >= 0.03) {
        this.skidSpawnAccum = 0;
        const axles = s.isSkiddingRear ? [1.405] : [];
        if (s.isSkiddingFront) axles.push(-1.405);
        for (const lz of axles) {
          for (const side of [-0.785, 0.785]) {
            const wx = s.x + side * cosY - lz * sinY;
            const wz = s.z + side * sinY + lz * cosY;
            _dummy.position.set(wx, s.y + 0.036, wz);
            _dummy.rotation.set(0, -s.yaw, 0);
            _dummy.scale.set(1, 1, 1);
            _dummy.updateMatrix();
            this.skidMesh.setMatrixAt(this.skidHead, _dummy.matrix);
            this.skidHead = (this.skidHead + 1) % this.skidPoolSize;
          }
        }
        this.skidMesh.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private updateCameraImmediate(): void {
    const s = this.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);
    if (this.phase === 'title' || this.cameraMode === 'orbit') {
      const ang = this.orbitYaw - s.yaw;
      const cx = s.x + Math.sin(ang) * this.orbitDist * Math.cos(this.orbitPitch);
      const cy = s.y + 0.85 + Math.sin(this.orbitPitch) * this.orbitDist;
      const cz = s.z - Math.cos(ang) * this.orbitDist * Math.cos(this.orbitPitch);
      this.camera.position.set(cx, cy, cz);
      this.camera.lookAt(s.x - 0.12, s.y + 0.68, s.z - 0.15);
      this.camPosCurrent.copy(this.camera.position);
      this.camLookCurrent.set(s.x, s.y + 0.68, s.z);
    } else {
      const dist = 6.2;
      this.camPosCurrent.set(s.x - sinY * dist, s.y + 2.15, s.z + cosY * dist);
      this.camLookCurrent.set(s.x + sinY * 6, s.y + 0.85, s.z - cosY * 6);
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
    }
    this.camInitialized = true;
  }

  private updateCamera(dt: number): void {
    const s = this.state;
    const sinY = Math.sin(s.yaw);
    const cosY = Math.cos(s.yaw);
    const speedRatio = Math.min(1, s.speedKmh / 237);

    // Subtle speed-based FOV kick for visceral acceleration sensation
    const targetFov =
      this.cameraMode === 'cockpit'
        ? 60 + speedRatio * 6
        : this.cameraMode === 'hood'
          ? 66 + speedRatio * 14
          : 52 + speedRatio * 13;
    if (this.phase === 'title') {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 40, 4, dt);
    } else {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 5, dt);
    }
    this.camera.updateProjectionMatrix();

    if (this.phase === 'title') {
      // Dramatic slow breathing front-3/4 showcase angle matching the user's attached photo!
      if (!this.isDragging) {
        this.orbitYaw = -0.58 + Math.sin(performance.now() * 0.00028) * 0.16;
      }
      const dist = 5.2;
      const pitch = this.isDragging ? this.orbitPitch : 0.14;
      const tx = s.x + Math.sin(this.orbitYaw) * dist * Math.cos(pitch);
      const ty = s.y + 0.64 + Math.sin(pitch) * dist;
      const tz = s.z - Math.cos(this.orbitYaw) * dist * Math.cos(pitch);
      _vec3A.set(tx, ty, tz);
      _vec3B.set(s.x - 0.52, s.y + 0.62, s.z - 0.15);

      const dampK = this.isSoftwareGl ? 24 : 5.5;
      this.camPosCurrent.lerp(_vec3A, 1 - Math.exp(-dampK * dt));
      this.camLookCurrent.lerp(_vec3B, 1 - Math.exp(-dampK * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    if (this.cameraMode === 'orbit') {
      const ang = this.orbitYaw - s.yaw;
      const dist = 5.65;
      _vec3A.set(
        s.x + Math.sin(ang) * dist * Math.cos(this.orbitPitch),
        s.y + 0.78 + Math.sin(this.orbitPitch) * dist,
        s.z - Math.cos(ang) * dist * Math.cos(this.orbitPitch)
      );
      _vec3B.set(s.x, s.y + 0.68, s.z);
      this.camPosCurrent.lerp(_vec3A, 1 - Math.exp(-9 * dt));
      this.camLookCurrent.lerp(_vec3B, 1 - Math.exp(-12 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camLookCurrent);
      return;
    }

    if (this.cameraMode === 'cockpit') {
      // Smooth head-look input: J (glance left) / L (glance right), or persistent mouse drag + K/dblclick recenter
      const lookLeft = this.keys.has('KeyJ');
      const lookRight = this.keys.has('KeyL');
      let goalYaw = this.cockpitTargetYaw;
      if (lookLeft && !lookRight) goalYaw = -1.05;
      else if (lookRight && !lookLeft) goalYaw = 1.05;

      const headDamp = this.isSoftwareGl ? 24 : 11;
      const alpha = 1 - Math.exp(-headDamp * dt);
      this.cockpitHeadYaw += (goalYaw - this.cockpitHeadYaw) * alpha;
      this.cockpitHeadPitch += (this.cockpitTargetPitch - this.cockpitHeadPitch) * alpha;

      // Balanced LHD driver eye point: slightly stepped back from wheel, open road & full HD gauges
      this.bmw.chassis.updateWorldMatrix(true, false);
      const eyeX = -0.345;
      const eyeY = 1.132;
      const eyeZ = 0.22;
      const basePitch = -0.025; // slight downward glance framing road + cluster + raised wheel
      const totalPitch = basePitch + this.cockpitHeadPitch;
      const lookDist = 6.5;
      const cosP = Math.cos(totalPitch);
      // Forward is -Z; +cockpitHeadYaw rotates right toward +X
      _vec3A.set(eyeX, eyeY, eyeZ);
      _vec3B.set(
        eyeX + Math.sin(this.cockpitHeadYaw) * cosP * lookDist,
        eyeY + Math.sin(totalPitch) * lookDist,
        eyeZ - Math.cos(this.cockpitHeadYaw) * cosP * lookDist
      );
      _vec3A.applyMatrix4(this.bmw.chassis.matrixWorld);
      _vec3B.applyMatrix4(this.bmw.chassis.matrixWorld);
      this.camera.position.copy(_vec3A);
      this.camera.lookAt(_vec3B);
      this.camPosCurrent.copy(_vec3A);
      this.camLookCurrent.copy(_vec3B);
      return;
    }

    if (this.cameraMode === 'hood') {
      // Positioned cleanly over the Alpine White hood showing the twin sculpted creases!
      _vec3A.set(s.x - sinY * 0.15, s.y + 1.24, s.z + cosY * 0.15);
      _vec3B.set(s.x + sinY * 32, s.y + 0.92, s.z - cosY * 32);
      this.camera.position.copy(_vec3A);
      this.camera.lookAt(_vec3B);
      this.camPosCurrent.copy(_vec3A);
      this.camLookCurrent.copy(_vec3B);
      return;
    }

    // Dynamic Chase & Close follow cameras (smooth lag + lateral slip follow)
    const isClose = this.cameraMode === 'close';
    const followDist = (isClose ? 5.15 : 6.35) + speedRatio * 0.85;
    const followHeight = isClose ? 1.82 : 2.28;
    const slipShift = Math.max(-1.2, Math.min(1.2, -s.vy * 0.08));

    _vec3A.set(
      s.x - sinY * followDist + cosY * slipShift,
      s.y + followHeight,
      s.z + cosY * followDist + sinY * slipShift
    );
    _vec3B.set(
      s.x + sinY * 7.5,
      s.y + 0.88,
      s.z - cosY * 7.5
    );

    if (!this.camInitialized) {
      this.camPosCurrent.copy(_vec3A);
      this.camLookCurrent.copy(_vec3B);
      this.camInitialized = true;
    } else {
      const kPos = isClose ? 10.5 : 8.5;
      this.camPosCurrent.lerp(_vec3A, 1 - Math.exp(-kPos * dt));
      this.camLookCurrent.lerp(_vec3B, 1 - Math.exp(-13 * dt));
    }

    // Apply decaying trauma shake on guardrail hit or high-speed curb vibration
    if (s.hitWall) this.trauma = Math.min(1, this.trauma + 0.45);
    if (s.surface === 'grass' && s.speedMs > 8) this.trauma = Math.max(this.trauma, 0.12);
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    const shake = this.trauma * this.trauma * 0.16;

    this.camera.position.set(
      this.camPosCurrent.x + (Math.random() - 0.5) * shake,
      this.camPosCurrent.y + (Math.random() - 0.5) * shake,
      this.camPosCurrent.z
    );
    this.camera.lookAt(this.camLookCurrent);
  }

  private emitHud(): void {
    const s = this.state;
    this.callbacks.onHudUpdate({
      speedKmh: s.speedKmh,
      rpm: s.rpm,
      gear: s.gear,
      shiftActive: s.shiftTimer > 0,
      revLimiterHit: s.revLimiterHit,
      shiftUpPrompt: s.shiftUpPrompt,
      turboBoost: s.turboBoost,
      longG: s.longG,
      latG: s.latG,
      dscEnabled: s.dscEnabled,
      dscActive: s.dscActive,
      absActive: s.absActive,
      surface: s.surface,
      cameraMode: this.cameraMode,
      muted: this.audio.isMuted(),
      best0to100: s.best0to100,
      last0to100: s.last0to100,
      best0to200: s.best0to200,
      last0to200: s.last0to200,
      launchState: s.launchState,
      launchTime: s.launchTime,
      maxSpeedKmh: s.maxSpeedKmh,
      distanceKm: s.distanceMeters / 1000,
      carX: s.x,
      carZ: s.z,
      carYaw: s.yaw,
      steerAngle: s.steerAngle,
      rearSlip: s.slipAngleRear,
      brakeOn: s.brakeLightsOn,
    });
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);

    if (this.phase === 'playing') {
      const input = this.readInput();
      // Fixed 120Hz physics substeps match unit test accuracy identically
      const fixedDt = 1 / 120;
      this.accumulator += dt;
      while (this.accumulator >= fixedDt) {
        stepVehiclePhysics(this.state, input, fixedDt, false);
        this.accumulator -= fixedDt;
      }
      this.syncCarVisuals();
      this.spawnSmokeAndSkids(dt);
      this.audio.update(this.state, input.throttle, true);
    } else {
      this.audio.update(this.state, 0, false);
    }

    this.updateCamera(dt);
    this.world.update(now * 0.001, this.camera.position);
    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates to ~15Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.065) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.unbindEvents();
    this.audio.dispose();
    this.bmw.dispose();
    this.world.dispose();
    this.smokeMesh.geometry.dispose();
    (this.smokeMesh.material as THREE.Material).dispose();
    this.skidMesh.geometry.dispose();
    (this.skidMesh.material as THREE.Material).dispose();
    if (this.scene.environment) {
      this.scene.environment.dispose();
    }
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
