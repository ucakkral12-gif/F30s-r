import { useMemo } from 'react';
import {
  Camera,
  Pause,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { TRACK_POINTS } from '../game/track';
import { CameraMode, HudSnapshot } from '../game/types';

interface HudOverlayProps {
  hud: HudSnapshot;
  onCycleCamera: () => void;
  onToggleCockpit: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onToggleDsc: () => void;
  onToggleMute: () => void;
  onResetCar: () => void;
  onPause: () => void;
  onTouchInput: (partial: { throttle?: number; brake?: number; steer?: number; handbrake?: boolean }) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Takip',
  cockpit: 'Kokpit',
  close: 'Yakın',
  orbit: 'Serbest',
  hood: 'Kaput',
};

function formatTime(sec: number | null): string {
  if (sec === null) return '--.-';
  return sec.toFixed(2);
}

export function HudOverlay({
  hud,
  onCycleCamera,
  onToggleCockpit,
  onShiftUp,
  onShiftDown,
  onToggleDsc,
  onToggleMute,
  onResetCar,
  onPause,
  onTouchInput,
}: HudOverlayProps) {
  // Precompute normalized SVG minimap spline path once
  const minimapData = useMemo(() => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of TRACK_POINTS) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const pad = 120;
    const w = maxX - minX + pad * 2;
    const h = maxZ - minZ + pad * 2;
    const scale = 96 / Math.max(w, h);
    const ox = (104 - w * scale) / 2;
    const oz = (104 - h * scale) / 2;

    const toSvg = (x: number, z: number) => ({
      sx: ox + (x - minX + pad) * scale,
      sy: oz + (z - minZ + pad) * scale,
    });

    const d = TRACK_POINTS.filter((_, i) => i % 3 === 0)
      .map((p, i) => {
        const { sx, sy } = toSvg(p.x, p.z);
        return `${i === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ') + ' Z';

    return { d, toSvg };
  }, []);

  const carPin = minimapData.toSvg(hud.carX, hud.carZ);

  // BMW M / 6WB 270-degree circular instrument cluster math (135° -> 405°)
  const rpmRatio = Math.min(1, Math.max(0, hud.rpm / 7000));
  const speedInt = Math.round(hud.speedKmh);
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : `${hud.gear}`;
  const isRedline = hud.rpm >= 6200 || hud.revLimiterHit;
  const boostRatio = Math.min(1, Math.max(0, hud.turboBoost));

  const CX = 112;
  const CY = 110;
  const polar = (deg: number, r: number) => {
    const rad = (deg * Math.PI) / 180;
    return { x: CX + Math.cos(rad) * r, y: CY + Math.sin(rad) * r };
  };
  const arcPath = (startDeg: number, endDeg: number, r: number) => {
    const clampedEnd = Math.max(startDeg + 0.01, endDeg);
    const p0 = polar(startDeg, r);
    const p1 = polar(clampedEnd, r);
    const largeArc = clampedEnd - startDeg > 180 ? 1 : 0;
    return `M ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`;
  };

  const tachStart = 135;
  const tachSweep = 270;
  const rpmDeg = tachStart + rpmRatio * tachSweep;
  const needleTip = polar(rpmDeg, 78);
  const needleInner = polar(rpmDeg, 50);

  // Precomputed radial ticks (0..7 x1000 RPM)
  const tachTicks = useMemo(() => {
    const arr: { val: number; isMajor: boolean; inRed: boolean; p0: { x: number; y: number }; p1: { x: number; y: number }; labelPos?: { x: number; y: number } }[] = [];
    for (let i = 0; i <= 28; i++) {
      const val = i * 0.25;
      const deg = 135 + (val / 7) * 270;
      const isMajor = i % 4 === 0;
      const rIn = isMajor ? 77 : 83;
      const rOut = 90;
      arr.push({
        val,
        isMajor,
        inRed: val >= 6,
        p0: polar(deg, rIn),
        p1: polar(deg, rOut),
        labelPos: isMajor ? polar(deg, 65) : undefined,
      });
    }
    return arr;
  }, []);

  // Shift-light segments (6 LEDs from 4200 -> 6500 RPM)
  const shiftLights = [4200, 4700, 5200, 5700, 6150, 6500];

  // G-force indicator position (clamped inside ±1.2g circle)
  const gx = Math.max(-1, Math.min(1, hud.latG / 1.25)) * 22;
  const gy = Math.max(-1, Math.min(1, -hud.longG / 1.25)) * 22;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-4 md:p-5">
      {/* Top Row: Kronometre (Left) + Utility Controls & Minimap (Right) */}
      <div className="flex items-start justify-between gap-4">
        {/* Top-Left: Live Performance Timer (Kronometre) */}
        <div
          className="rounded-lg px-3.5 py-2.5 text-white"
          style={{
            backgroundColor: 'rgba(13, 17, 23, 0.78)',
            border: '1px solid rgba(255,255,255,0.12)',
          }}
        >
          <div className="grid grid-cols-3 gap-x-4 gap-y-0.5">
            <div>
              <div className="text-[10px] font-medium tracking-wider text-slate-400">0–100 KM/S</div>
              <div className="font-mono-num text-sm md:text-base font-bold text-white leading-tight">
                {hud.last0to100 !== null ? `${formatTime(hud.last0to100)}s` : hud.best0to100 !== null ? `${formatTime(hud.best0to100)}s` : '—'}
              </div>
              <div className="font-mono-num text-[10px] text-amber-400/90">Hedef 7.8s</div>
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-wider text-slate-400">0–200 KM/S</div>
              <div className="font-mono-num text-sm md:text-base font-bold text-white leading-tight">
                {hud.last0to200 !== null ? `${formatTime(hud.last0to200)}s` : hud.best0to200 !== null ? `${formatTime(hud.best0to200)}s` : '—'}
              </div>
              <div className="font-mono-num text-[10px] text-amber-400/90">Hedef 28.4s</div>
            </div>
            <div>
              <div className="text-[10px] font-medium tracking-wider text-slate-400">EN YÜKSEK</div>
              <div className="font-mono-num text-sm md:text-base font-bold text-white leading-tight">
                {Math.round(hud.maxSpeedKmh)} <span className="text-[11px] font-normal text-slate-300">km/s</span>
              </div>
              <div className="font-mono-num text-[10px] text-slate-400">
                {hud.launchState === 'timing' ? `Süre ${hud.launchTime.toFixed(1)}s` : 'Maks 237'}
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right: Utility Icon Buttons + Track Minimap */}
        <div className="flex flex-col items-end gap-2.5">
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              data-testid="cockpit-btn"
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleCockpit();
              }}
              aria-label="Kokpit Görünümü (V)"
              title="Kokpit (V)"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors hover:bg-white/15"
              style={{
                backgroundColor: hud.cameraMode === 'cockpit' ? 'rgba(28, 105, 212, 0.88)' : 'rgba(13, 17, 23, 0.78)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#ffffff',
              }}
            >
              <span className="whitespace-nowrap">Kokpit</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onCycleCamera();
              }}
              aria-label={`Kamera: ${CAMERA_LABELS[hud.cameraMode]}`}
              title="Kamera (C)"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium text-white transition-colors hover:bg-white/15"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              <Camera className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">
                {hud.cameraMode === 'cockpit' ? 'Kamera' : CAMERA_LABELS[hud.cameraMode]}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleDsc();
              }}
              aria-label={hud.dscEnabled ? 'DSC Açık' : 'DSC Kapalı'}
              title="DSC Stabilite (T)"
              className="cursor-pointer inline-flex items-center gap-1.5 rounded-md px-2.5 py-2 text-xs font-medium transition-colors hover:bg-white/15"
              style={{
                backgroundColor: hud.dscEnabled ? 'rgba(13, 17, 23, 0.78)' : 'rgba(180, 95, 12, 0.85)',
                border: '1px solid rgba(255,255,255,0.14)',
                color: '#ffffff',
              }}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline whitespace-nowrap">
                {hud.dscEnabled ? 'DSC' : 'DSC OFF'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={hud.muted ? 'Sesi Aç' : 'Sesi Kapat'}
              title="Ses (M)"
              className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              {hud.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onResetCar();
              }}
              aria-label="Başlangıca Sıfırla"
              title="Sıfırla (R)"
              className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              aria-label="Duraklat"
              title="Duraklat (Esc)"
              className="cursor-pointer flex h-8 w-8 items-center justify-center rounded-md text-white transition-colors hover:bg-white/15"
              style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.14)' }}
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Highway Spline Minimap */}
          <div
            className="hidden sm:block rounded-lg p-1.5"
            style={{
              backgroundColor: 'rgba(13, 17, 23, 0.72)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <svg viewBox="0 0 104 104" className="h-24 w-24">
              <path
                d={minimapData.d}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="4"
                strokeLinejoin="round"
              />
              <circle cx={carPin.sx} cy={carPin.sy} r="4.2" fill="#f5b318" stroke="#0d1117" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
      </div>

      {/* Bottom Row: Physics G-Force Meter / Touch Controls (Left) + BMW Speedometer Cluster (Right) */}
      <div className="flex items-end justify-between gap-4">
        {/* Bottom-Left: Live G-Force Circle + DSC/ABS Status + Surface */}
        <div className="hidden md:flex flex-col items-start gap-1.5">
          {hud.cameraMode === 'cockpit' && (
            <div
              className="rounded-md px-2.5 py-1 text-[11px] font-medium text-slate-200"
              style={{
                backgroundColor: 'rgba(13, 17, 23, 0.72)',
                border: '1px solid rgba(255,255,255,0.1)',
              }}
            >
              Bakış: Sürükle · J / L · K sıfırla
            </div>
          )}
          <div
            className="flex items-center gap-3 rounded-lg px-3 py-2.5"
            style={{
              backgroundColor: 'rgba(13, 17, 23, 0.78)',
              border: '1px solid rgba(255,255,255,0.12)',
            }}
          >
            <svg viewBox="-30 -30 60 60" className="h-14 w-14" aria-label="G Kuvveti">
              <circle cx="0" cy="0" r="26" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
              <circle cx="0" cy="0" r="13" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <line x1="-26" y1="0" x2="26" y2="0" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <line x1="0" y1="-26" x2="0" y2="26" stroke="rgba(255,255,255,0.1)" strokeWidth="1" />
              <circle cx={gx} cy={gy} r="3.8" fill={hud.dscActive || hud.absActive ? '#f59e0b' : '#f4f6f8'} />
            </svg>
            <div className="text-xs leading-snug">
              <div className="font-mono-num font-semibold text-white">
                {Math.hypot(hud.latG, hud.longG).toFixed(2)} G
              </div>
              <div className="text-[11px] text-slate-400">
                {hud.surface === 'asphalt' ? 'Asfalt' : hud.surface === 'shoulder' ? 'Banket' : 'Toprak'} · {hud.distanceKm.toFixed(2)} km
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[10px] font-semibold">
                <span className={hud.absActive ? 'text-amber-400' : 'text-slate-500'}>ABS</span>
                <span className={hud.dscActive ? 'text-amber-400' : hud.dscEnabled ? 'text-slate-400' : 'text-orange-400'}>
                  {hud.dscEnabled ? 'DSC' : 'DSC OFF'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Touch Controls (shown only on narrow screens) */}
        <div className="pointer-events-auto flex md:hidden items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onTouchInput({ steer: -1 })}
            onPointerUp={() => onTouchInput({ steer: 0 })}
            onPointerLeave={() => onTouchInput({ steer: 0 })}
            aria-label="Sola Dön"
            className="h-12 w-12 rounded-md text-lg font-bold text-white"
            style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            ‹
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ steer: 1 })}
            onPointerUp={() => onTouchInput({ steer: 0 })}
            onPointerLeave={() => onTouchInput({ steer: 0 })}
            aria-label="Sağa Dön"
            className="h-12 w-12 rounded-md text-lg font-bold text-white"
            style={{ backgroundColor: 'rgba(13, 17, 23, 0.78)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            ›
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ brake: 1 })}
            onPointerUp={() => onTouchInput({ brake: 0 })}
            onPointerLeave={() => onTouchInput({ brake: 0 })}
            aria-label="Fren"
            className="h-12 px-3 rounded-md text-xs font-bold text-white"
            style={{ backgroundColor: 'rgba(180, 32, 32, 0.85)', border: '1px solid rgba(255,255,255,0.2)' }}
          >
            FREN
          </button>
          <button
            type="button"
            onPointerDown={() => onTouchInput({ throttle: 1 })}
            onPointerUp={() => onTouchInput({ throttle: 0 })}
            onPointerLeave={() => onTouchInput({ throttle: 0 })}
            aria-label="Gaz"
            className="h-12 px-3 rounded-md text-xs font-bold text-slate-950"
            style={{ backgroundColor: 'rgba(244, 246, 248, 0.92)' }}
          >
            GAZ
          </button>
        </div>

        {/* Bottom-Right: Redesigned BMW M / 6WB Circular Instrument Cluster */}
        <div className="relative flex flex-col items-center">
          {/* Shift-up cue floating cleanly above bezel only near redline */}
          {hud.shiftUpPrompt && (
            <div
              className="mb-1.5 rounded px-2.5 py-0.5 font-mono-num text-[11px] font-bold tracking-wider text-white shadow-lg"
              style={{
                backgroundColor: hud.revLimiterHit ? 'rgba(220, 38, 38, 0.95)' : 'rgba(234, 88, 12, 0.92)',
                border: '1px solid rgba(255,255,255,0.28)',
              }}
            >
              VİTES ↑ [E]
            </div>
          )}

          <div
            className="relative flex flex-col items-center rounded-full p-1 shadow-2xl"
            style={{
              backgroundColor: 'rgba(10, 14, 21, 0.90)',
              border: isRedline
                ? '1.5px solid rgba(239, 68, 68, 0.75)'
                : '1.5px solid rgba(255, 255, 255, 0.16)',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="relative h-44 w-44 md:h-[224px] md:w-[224px]">
              <svg viewBox="0 0 224 224" className="h-full w-full">
                {/* Outer brushed hairline ring */}
                <circle
                  cx={CX}
                  cy={CY}
                  r="101"
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="1.2"
                />
                {/* Background tachometer track */}
                <path
                  d={arcPath(tachStart, tachStart + tachSweep, 94)}
                  fill="none"
                  stroke="rgba(255,255,255,0.10)"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
                {/* Redline band (6000–7000 RPM) */}
                <path
                  d={arcPath(tachStart + (6 / 7) * tachSweep, tachStart + tachSweep, 94)}
                  fill="none"
                  stroke="rgba(239, 68, 68, 0.85)"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                />
                {/* Live RPM sweep arc */}
                {rpmRatio > 0.01 && (
                  <path
                    d={arcPath(tachStart, rpmDeg, 94)}
                    fill="none"
                    stroke={isRedline ? '#ef4444' : '#ff7a1a'}
                    strokeWidth="5.5"
                    strokeLinecap="round"
                  />
                )}

                {/* Subtle inner dial ring for authentic 6WB depth */}
                <circle
                  cx={CX}
                  cy={CY}
                  r="52"
                  fill="rgba(16, 22, 32, 0.65)"
                  stroke="rgba(255,255,255,0.09)"
                  strokeWidth="1"
                />

                {/* Radial RPM ticks & crisp numerals */}
                {tachTicks.map((t) => (
                  <g key={t.val}>
                    <line
                      x1={t.p0.x}
                      y1={t.p0.y}
                      x2={t.p1.x}
                      y2={t.p1.y}
                      stroke={
                        t.inRed
                          ? '#f87171'
                          : t.val * 1000 <= hud.rpm
                            ? '#ff9838'
                            : t.isMajor
                              ? '#cbd5e1'
                              : 'rgba(148,163,184,0.4)'
                      }
                      strokeWidth={t.isMajor ? 2.4 : 1.1}
                      strokeLinecap="round"
                    />
                    {t.isMajor && t.labelPos && (
                      <text
                        x={t.labelPos.x}
                        y={t.labelPos.y + 3.5}
                        textAnchor="middle"
                        fill={t.inRed ? '#f87171' : '#e2e8f0'}
                        fontSize="11.5"
                        fontWeight="700"
                        fontFamily="Oxanium, sans-serif"
                      >
                        {t.val}
                      </text>
                    )}
                  </g>
                ))}

                {/* Live glowing BMW orange-red tachometer needle */}
                <line
                  x1={needleInner.x}
                  y1={needleInner.y}
                  x2={needleTip.x}
                  y2={needleTip.y}
                  stroke={isRedline ? '#ff3b3b' : '#ff6b1a'}
                  strokeWidth="2.8"
                  strokeLinecap="round"
                />

                {/* 6-LED horizontal Shift-Light bar near top inside dial */}
                {shiftLights.map((threshold, idx) => {
                  const lit = hud.rpm >= threshold;
                  const fill = !lit
                    ? 'rgba(255,255,255,0.10)'
                    : idx >= 4
                      ? '#ef4444'
                      : idx >= 2
                        ? '#f97316'
                        : '#fbbf24';
                  return (
                    <rect
                      key={threshold}
                      x={CX - 28 + idx * 9.8}
                      y={67}
                      width="7"
                      height="3.2"
                      rx="1.2"
                      fill={fill}
                    />
                  );
                })}
              </svg>

              {/* Centered Hero Speed Readout + Turbo Boost Bar */}
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center pt-1">
                <div
                  data-testid="speed-value"
                  className="font-display text-4xl md:text-[46px] font-extrabold leading-none tracking-tight text-white tabular-nums"
                >
                  {speedInt}
                </div>
                <div className="mt-0.5 text-[10px] font-semibold tracking-[0.22em] text-slate-400">
                  KM/S
                </div>
                {/* Subtle Turbo Boost micro-bar */}
                <div className="mt-1.5 flex items-center gap-1.5">
                  <div className="h-[3px] w-12 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full transition-[width] duration-75"
                      style={{
                        width: `${Math.round(boostRatio * 100)}%`,
                        backgroundColor: boostRatio > 0.72 ? '#ff7a1a' : '#38bdf8',
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Integrated Manual 6-Speed Gear Selector nestled in the bottom V-notch */}
              <div className="pointer-events-auto absolute bottom-2.5 md:bottom-3.5 left-1/2 -translate-x-1/2 flex flex-col items-center">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onShiftDown();
                    }}
                    aria-label="Vites Düşür (Q)"
                    title="Vites Düşür (Q)"
                    className="cursor-pointer rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.14)',
                    }}
                  >
                    Q−
                  </button>
                  <div
                    data-testid="gear-value"
                    className="flex flex-col items-center rounded px-2 py-0.5 min-w-[2.1rem]"
                    style={{
                      backgroundColor: hud.revLimiterHit ? 'rgba(220, 38, 38, 0.25)' : 'rgba(255,255,255,0.07)',
                      border: hud.revLimiterHit
                        ? '1px solid rgba(239,68,68,0.65)'
                        : '1px solid rgba(255,255,255,0.16)',
                    }}
                  >
                    <span
                      className={`font-display text-sm font-extrabold leading-none ${
                        hud.revLimiterHit ? 'text-red-400' : 'text-amber-400'
                      }`}
                    >
                      {gearLabel === 'R' || gearLabel === 'N' ? gearLabel : `${gearLabel}.V`}
                    </span>
                    {/* Subtle BMW M triple accent hairline under gear */}
                    <span className="mt-0.5 flex h-[2px] w-full overflow-hidden rounded-full">
                      <span className="flex-1 bg-[#1c69d4]" />
                      <span className="flex-1 bg-[#0d3c84]" />
                      <span className="flex-1 bg-[#d92626]" />
                    </span>
                  </div>
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onShiftUp();
                    }}
                    aria-label="Vites Yükselt (E)"
                    title="Vites Yükselt (E)"
                    className="cursor-pointer rounded px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-slate-300 transition-colors hover:bg-white/15 hover:text-white"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      border: '1px solid rgba(255,255,255,0.14)',
                    }}
                  >
                    +E
                  </button>
                </div>
                <div className="mt-0.5 font-mono-num text-[9px] text-slate-400">
                  {Math.round(hud.rpm)} d/d
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
