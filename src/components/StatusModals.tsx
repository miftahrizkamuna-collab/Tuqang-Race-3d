import React from 'react';
import type { GameHudState } from '../game/types';

interface StatusModalsProps {
  hud: GameHudState;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const StatusModals: React.FC<StatusModalsProps> = ({
  hud,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  if (hud.phase === 'paused') {
    return (
      <div
        className="fixed inset-0 z-40 bg-[#050d18]/82 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-sm bg-[#0e2238] border-2 border-amber-400 rounded-2xl p-6 shadow-2xl space-y-4">
          <h2 className="font-display text-3xl font-bold text-amber-300">
            Permainan Dijeda
          </h2>
          <p className="text-sm text-slate-300">
            Atur napas sejenak sebelum kembali berburu proyek konstruksi.
          </p>
          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold cursor-pointer"
            >
              Lanjutkan
            </button>
            <button
              type="button"
              onClick={onRestart}
              className="w-full py-2.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-sm cursor-pointer"
            >
              Mulai Ulang
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm cursor-pointer"
            >
              Ke Menu Utama
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase === 'gameover' && hud.finalSummary) {
    const { standings, verdict, totalBuilt, errors } = hud.finalSummary;
    return (
      <div
        className="fixed inset-0 z-40 bg-[#050d18]/88 flex items-center justify-center p-4"
        role="dialog"
        aria-modal="true"
      >
        <div className="w-full max-w-md bg-[#0e2238] border-2 border-amber-400 rounded-2xl p-6 shadow-2xl space-y-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Hasil Akhir Proyek
            </div>
            <h2 className="font-display text-4xl font-extrabold text-white mt-0.5">
              Waktu Habis!
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700">
              <div className="text-xs text-slate-400">Proyek Selesai</div>
              <div className="font-mono-num text-2xl font-bold text-emerald-300">
                {totalBuilt}
              </div>
            </div>
            <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700">
              <div className="text-xs text-slate-400">Kesalahan Geometri</div>
              <div className="font-mono-num text-2xl font-bold text-rose-300">
                {errors}
              </div>
            </div>
          </div>

          <div className="space-y-2">
            {standings.map((r, i) => (
              <div
                key={r.id}
                className={`flex items-center justify-between p-3 rounded-xl border ${
                  r.isMe
                    ? 'bg-slate-900 border-amber-400/80 text-amber-300'
                    : 'bg-slate-900/60 border-slate-700 text-slate-200'
                }`}
              >
                <div className="font-semibold text-sm">
                  {i + 1}. {r.name}
                  {r.bonusAwarded && (
                    <span className="ml-2 text-xs text-emerald-300 font-normal">
                      (+150 Ep Freelance)
                    </span>
                  )}
                </div>
                <div className="font-mono-num font-bold text-sm">
                  {r.money} Ep · {r.fl} Fl
                </div>
              </div>
            ))}
          </div>

          <p className="text-sm text-slate-200 leading-relaxed">{verdict}</p>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xl font-bold cursor-pointer"
            >
              Main Lagi
            </button>
            <button
              type="button"
              onClick={onReturnTitle}
              className="px-4 py-3 rounded-xl bg-slate-700 hover:bg-slate-600 text-white font-semibold text-sm cursor-pointer"
            >
              Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return null;
};
