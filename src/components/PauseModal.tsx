import { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
}

export function PauseModal({ hud, onResume, onRestart, onTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 11, 16, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div
        className="w-full max-w-sm rounded-xl p-6 text-white shadow-2xl"
        style={{
          backgroundColor: '#11161f',
          border: '1px solid rgba(255,255,255,0.16)',
        }}
      >
        <h2 id="pause-title" className="font-display text-2xl font-bold tracking-wide">
          Duraklatıldı
        </h2>
        <p className="mt-1 text-xs text-slate-400">BMW F30 320i M Sport</p>

        <div className="mt-5 grid grid-cols-3 gap-3 border-y border-white/10 py-4 text-center">
          <div>
            <div className="text-[10px] tracking-wider text-slate-400">0–100</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-white">
              {hud.best0to100 !== null ? `${hud.best0to100.toFixed(2)}s` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-wider text-slate-400">0–200</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-white">
              {hud.best0to200 !== null ? `${hud.best0to200.toFixed(2)}s` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] tracking-wider text-slate-400">MAKS. HIZ</div>
            <div className="font-mono-num mt-0.5 text-base font-bold text-amber-400">
              {Math.round(hud.maxSpeedKmh)}
            </div>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display cursor-pointer w-full rounded-md bg-white py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-slate-200"
          >
            Devam Et
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="cursor-pointer w-full rounded-md py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
            style={{ border: '1px solid rgba(255,255,255,0.18)' }}
          >
            Yeniden Başlat
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="cursor-pointer w-full rounded-md py-2 text-xs font-medium text-slate-400 transition-colors hover:text-white"
          >
            Ana Ekran
          </button>
        </div>
      </div>
    </div>
  );
}
