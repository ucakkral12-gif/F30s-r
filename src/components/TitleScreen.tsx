import { useState } from 'react';
import { Image as ImageIcon, X } from 'lucide-react';

interface TitleScreenProps {
  onStart: () => void;
}

export function TitleScreen({ onStart }: TitleScreenProps) {
  const [showRef, setShowRef] = useState(false);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Subtle left-side scrim so white display lockup has crisp contrast against sunlit sky */}
      <div
        className="pointer-events-none absolute inset-y-0 left-0 w-full max-w-2xl"
        style={{
          background:
            'linear-gradient(90deg, rgba(10,14,20,0.72) 0%, rgba(10,14,20,0.34) 52%, rgba(10,14,20,0) 100%)',
        }}
      />

      {/* Left Title Lockup */}
      <div className="relative z-10 mt-6 md:mt-14 max-w-md">
        <svg
          viewBox="0 0 360 96"
          className="w-72 md:w-[360px] h-auto"
          aria-label="F30 Sürüş"
          role="img"
        >
          {/* Minimal motorsport M-inspired triple stripe mark */}
          <polygon points="4,18 16,18 10,48 -2,48" fill="#1c69d4" />
          <polygon points="20,18 32,18 26,48 14,48" fill="#0d3c84" />
          <polygon points="36,18 48,18 42,48 30,48" fill="#d92626" />
          <text
            x="58"
            y="47"
            fill="#f5f7fa"
            fontFamily="Oxanium, sans-serif"
            fontWeight="800"
            fontSize="44"
            letterSpacing="1"
          >
            F30 SÜRÜŞ
          </text>
          <rect x="4" y="60" width="332" height="1.5" fill="rgba(255,255,255,0.28)" />
          <text
            x="4"
            y="84"
            fill="#e8ecf2"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontWeight="600"
            fontSize="16"
            letterSpacing="3.5"
          >
            320i M SPORT · ALPINE WHITE
          </text>
        </svg>

        {/* Quiet unboxed spec line */}
        <p className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-200 font-mono-num">
          <span>0–100: 7.8 sn</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>0–200: 28.4 sn</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span>Maks: 237 km/s</span>
        </p>

        {/* Actions */}
        <div className="pointer-events-auto mt-7 flex items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="font-display cursor-pointer whitespace-nowrap shrink-0 rounded-md bg-white px-7 py-3 text-base font-bold tracking-wide text-slate-950 shadow-lg transition-transform duration-150 hover:bg-slate-100 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Sürüşe Başla
          </button>

          <button
            type="button"
            onClick={() => setShowRef((v) => !v)}
            className="cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center gap-2 rounded-md px-4 py-3 text-sm font-medium text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            style={{
              backgroundColor: 'rgba(15, 20, 28, 0.72)',
              border: '1px solid rgba(255,255,255,0.22)',
            }}
          >
            <ImageIcon className="h-4 w-4" aria-hidden="true" />
            <span>{showRef ? 'Gizle' : 'Orijinal Görsel'}</span>
          </button>
        </div>
      </div>

      {/* Optional Reference Photo Comparison Panel */}
      {showRef && (
        <div
          className="pointer-events-auto fixed right-6 top-6 z-30 w-64 md:w-80 overflow-hidden rounded-lg shadow-2xl"
          style={{
            backgroundColor: 'rgba(12, 16, 22, 0.92)',
            border: '1px solid rgba(255,255,255,0.18)',
          }}
        >
          <div className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-200">
            <span>Referans Araç</span>
            <button
              type="button"
              onClick={() => setShowRef(false)}
              aria-label="Referans görseli kapat"
              className="cursor-pointer p-1 text-slate-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <img
            src="/assets/aistudio/image_2b6d1281.png"
            alt="Referans beyaz BMW F30 M Sport"
            referrerPolicy="no-referrer"
            className="block w-full h-auto object-cover"
          />
        </div>
      )}

      {/* Flat borderless control hint line in bottom safe margin */}
      <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
        <p className="text-xs md:text-sm font-medium text-slate-100/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          W/↑ Gaz · S/↓ Fren · A/D Direksiyon · E/Q Vites · 1–6 / N · V Kokpit · C Kamera · Space El Freni · T DSC
        </p>
        <p className="hidden md:block text-xs text-slate-200/80 drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
          Aracı incelemek için sürükleyin
        </p>
      </div>
    </div>
  );
}
