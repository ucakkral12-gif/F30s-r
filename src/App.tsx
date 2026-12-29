import { useCallback, useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import { PauseModal } from './components/PauseModal';
import { TitleScreen } from './components/TitleScreen';
import { DrivingEngine } from './game/engine';
import { GamePhase, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  rpm: 760,
  gear: 1,
  shiftActive: false,
  revLimiterHit: false,
  shiftUpPrompt: false,
  turboBoost: 0,
  longG: 0,
  latG: 0,
  dscEnabled: true,
  dscActive: false,
  absActive: false,
  surface: 'asphalt',
  cameraMode: 'chase',
  muted: false,
  best0to100: null,
  last0to100: null,
  best0to200: null,
  last0to200: null,
  launchState: 'idle',
  launchTime: 0,
  maxSpeedKmh: 0,
  distanceKm: 0,
  carX: 0,
  carZ: 0,
  carYaw: 0,
  steerAngle: 0,
  rearSlip: 0,
  brakeOn: false,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DrivingEngine | null>(null);

  const [phase, setPhase] = useState<GamePhase>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') === '1' ? 'playing' : 'title';
  });
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const params = new URLSearchParams(window.location.search);
    const initialPhase: GamePhase = params.get('autostart') === '1' ? 'playing' : 'title';
    document.body.dataset.state = initialPhase;

    const engine = new DrivingEngine(
      container,
      {
        onHudUpdate: (snap) => setHud(snap),
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
      },
      initialPhase
    );
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.startPlaying();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setPhase('playing');
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.resetCar();
    engineRef.current?.setPhase('playing');
  }, []);

  const handleTitle = useCallback(() => {
    engineRef.current?.resetCar();
    engineRef.current?.setPhase('title');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setPhase('paused');
  }, []);

  const handleCycleCamera = useCallback(() => {
    engineRef.current?.cycleCamera();
  }, []);

  const handleToggleCockpit = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.setCameraMode(hud.cameraMode === 'cockpit' ? 'chase' : 'cockpit');
  }, [hud.cameraMode]);

  const handleShiftUp = useCallback(() => {
    engineRef.current?.shiftUp();
  }, []);

  const handleShiftDown = useCallback(() => {
    engineRef.current?.shiftDown();
  }, []);

  const handleToggleDsc = useCallback(() => {
    engineRef.current?.toggleDsc();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  const handleResetCar = useCallback(() => {
    engineRef.current?.resetCar();
  }, []);

  const handleTouchInput = useCallback(
    (partial: { throttle?: number; brake?: number; steer?: number; handbrake?: boolean }) => {
      engineRef.current?.setTouchInput(partial);
    },
    []
  );

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#0e1318]">
      {/* Isolated WebGL canvas mount so React HUD updates never tear down the 3D scene */}
      <div
        ref={mountRef}
        data-testid="game-canvas-container"
        className="h-full w-full"
      />

      {phase === 'title' && <TitleScreen onStart={handleStart} />}

      {phase === 'playing' && (
        <HudOverlay
          hud={hud}
          onCycleCamera={handleCycleCamera}
          onToggleCockpit={handleToggleCockpit}
          onShiftUp={handleShiftUp}
          onShiftDown={handleShiftDown}
          onToggleDsc={handleToggleDsc}
          onToggleMute={handleToggleMute}
          onResetCar={handleResetCar}
          onPause={handlePause}
          onTouchInput={handleTouchInput}
        />
      )}

      {phase === 'paused' && (
        <PauseModal
          hud={hud}
          onResume={handleResume}
          onRestart={handleRestart}
          onTitle={handleTitle}
        />
      )}
    </main>
  );
}
