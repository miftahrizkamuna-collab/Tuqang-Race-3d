import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { CUT_COST, PROJECTS, WELD_COST } from '../game/rules';
import type { GameHudState } from '../game/types';

interface LocationModalProps {
  hud: GameHudState;
  onClose: () => void;
  onClaimCard: (cardId: number) => void;
  onToggleRod: (index: number) => void;
  onCutRod: (splitLength: number) => void;
  onWeldRods: () => void;
  onBuyMarket: (slotIndex: number) => void;
  onSellSelected: () => void;
}

export const LocationModal: React.FC<LocationModalProps> = ({
  hud,
  onClose,
  onClaimCard,
  onToggleRod,
  onCutRod,
  onWeldRods,
  onBuyMarket,
  onSellSelected,
}) => {
  const modal = hud.modal;
  const singleLen = hud.selectedIndices.length === 1 ? hud.inv[hud.selectedIndices[0]] : 0;
  const [cutVal, setCutVal] = useState(1);

  useEffect(() => {
    if (singleLen > 1) {
      setCutVal(Math.floor(singleLen / 2));
    }
  }, [singleLen, hud.selectedIndices]);

  if (!modal) return null;

  return (
    <div
      className="fixed inset-0 z-30 bg-[#050d18]/78 flex items-center justify-center p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg max-h-[88vh] overflow-y-auto bg-[#0e2238] border-2 border-amber-400 rounded-2xl p-5 shadow-2xl text-slate-100">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-700">
          <div>
            <h2 className="font-display text-3xl font-bold text-amber-300 leading-none">
              {modal === 'lelang'
                ? 'Rumah Lelang'
                : modal === 'bengkel'
                  ? 'Bengkel Tukang Las'
                  : modal === 'pasar'
                    ? 'Pasar Besi Bekas'
                    : 'Stok & Peringkat Pemain'}
            </h2>
            <p className="text-xs text-slate-300 mt-1">
              {modal === 'lelang'
                ? `Siapa cepat dia dapat! Kartu diganti tiap 15 detik (rotasi berikutnya: ${hud.auctionRefreshSec} dtk).`
                : modal === 'bengkel'
                  ? `Potong baja (${CUT_COST} Ep) atau las dua batang menjadi satu (${WELD_COST} Ep).`
                  : modal === 'pasar'
                    ? 'Beli baja ringan bekas 3 Ep/m, jual kembali 2 Ep/m.'
                    : 'Pantau sisa Ep, kartu Freelance, dan stok baja ringan seluruh peserta.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup jendela"
            className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="mt-4 space-y-3">
          {modal === 'lelang' && (
            <>
              {hud.auctionCards.map((card) => {
                const isFl = card.f === 1;
                const spec = card.t ? PROJECTS[card.t] : null;
                const disabled = isFl
                  ? hud.flCooldownSec > 0
                  : Boolean(hud.activeProject);

                return (
                  <div
                    key={card.id}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-900/80 border border-slate-700"
                  >
                    <div>
                      <div className="font-semibold text-base text-white">
                        {isFl ? 'Kartu Freelance' : spec?.objectName}
                      </div>
                      <div className="text-xs text-slate-300 mt-0.5">
                        {isFl
                          ? 'Reward sampingan — terbanyak di akhir dapat bonus +150 Ep.'
                          : `${spec?.name} · Bayaran ×${spec?.multiplier}`}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onClaimCard(card.id)}
                      className={`px-4 py-2 rounded-lg font-display text-lg font-bold whitespace-nowrap cursor-pointer ${
                        disabled
                          ? 'bg-slate-700 text-slate-400 cursor-not-allowed'
                          : 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                      }`}
                    >
                      {isFl
                        ? hud.flCooldownSec > 0
                          ? `${hud.flCooldownSec} dtk`
                          : 'Kumpulkan'
                        : 'Ambil'}
                    </button>
                  </div>
                );
              })}
              {hud.activeProject && (
                <div className="text-xs text-amber-300 font-medium pt-1">
                  Selesaikan proyek aktifmu di Area Konstruksi sebelum mengambil kontrak baru.
                </div>
              )}
            </>
          )}

          {(modal === 'bengkel' || modal === 'pasar') && (
            <div>
              <div className="text-xs font-semibold text-slate-300 mb-2">
                {modal === 'bengkel'
                  ? 'Pilih 1 batang untuk dipotong, atau 2 batang untuk dilas:'
                  : 'Pilih 1 batang dari karungmu untuk dijual:'}
              </div>
              <div className="flex flex-wrap gap-2 p-3 rounded-xl bg-slate-900/75 border border-slate-700">
                {hud.inv.length === 0 && (
                  <span className="text-xs text-slate-400">Karung kosong.</span>
                )}
                {hud.inv.map((len, idx) => {
                  const isSel = hud.selectedIndices.includes(idx);
                  return (
                    <button
                      key={`${idx}-${len}`}
                      type="button"
                      onClick={() => onToggleRod(idx)}
                      style={{ width: `${Math.max(48, Math.min(len * 10 + 18, 130))}px` }}
                      className={`h-8 px-2 rounded flex items-center justify-between text-xs font-bold font-mono-num text-slate-900 cursor-pointer steel-rod-bar ${
                        isSel ? 'selected' : ''
                      }`}
                    >
                      <span className="text-[10px] opacity-60">{idx + 1}</span>
                      <span>{len} m</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {modal === 'bengkel' && (
            <div className="space-y-3 pt-1">
              {singleLen > 1 && (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 space-y-2.5">
                  <div className="flex items-center justify-between text-sm">
                    <span>Potong batang {singleLen} m menjadi:</span>
                    <span className="font-mono-num font-bold text-amber-300">
                      {cutVal} m + {singleLen - cutVal} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={singleLen - 1}
                    value={cutVal}
                    onChange={(e) => setCutVal(Number(e.target.value))}
                    className="w-full accent-amber-400 cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => onCutRod(cutVal)}
                    className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-bold cursor-pointer"
                  >
                    Potong Sekarang ({CUT_COST} Ep)
                  </button>
                </div>
              )}

              {hud.selectedIndices.length === 2 && (
                <div className="p-3 rounded-xl bg-slate-900/80 border border-slate-700 space-y-2">
                  <div className="text-sm">
                    Gabungkan{' '}
                    <span className="font-mono-num font-bold text-amber-300">
                      {hud.inv[hud.selectedIndices[0]]} m + {hud.inv[hud.selectedIndices[1]]} m
                    </span>{' '}
                    menjadi{' '}
                    <span className="font-mono-num font-bold text-emerald-300">
                      {hud.inv[hud.selectedIndices[0]] + hud.inv[hud.selectedIndices[1]]} m
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onWeldRods}
                    className="w-full py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-lg font-bold cursor-pointer"
                  >
                    Las Jadi Satu ({WELD_COST} Ep)
                  </button>
                </div>
              )}
            </div>
          )}

          {modal === 'pasar' && (
            <div className="space-y-3">
              {singleLen > 0 && (
                <button
                  type="button"
                  onClick={onSellSelected}
                  className="w-full py-2.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-display text-lg font-bold cursor-pointer"
                >
                  Jual Batang {singleLen} m (+{singleLen * 2} Ep)
                </button>
              )}

              <div className="text-xs font-semibold text-slate-300">Stok Pedagang:</div>
              <div className="space-y-2">
                {hud.marketStock.map((len, idx) =>
                  len > 0 ? (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/80 border border-slate-700"
                    >
                      <div>
                        <span className="font-mono-num font-bold text-white">{len} meter</span>
                        <span className="text-xs text-slate-400 ml-2">· Harga {len * 3} Ep</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onBuyMarket(idx)}
                        className="px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-base font-bold cursor-pointer"
                      >
                        Beli
                      </button>
                    </div>
                  ) : null
                )}
                {hud.marketStock.every((v) => v === 0) && (
                  <div className="text-xs text-slate-400">
                    Stok pedagang habis untuk kunjungan ini.
                  </div>
                )}
              </div>
            </div>
          )}

          {modal === 'skor' && (
            <div className="space-y-3">
              {hud.standings.map((p, idx) => (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border ${
                    p.isMe
                      ? 'bg-slate-900/90 border-amber-400/70'
                      : 'bg-slate-900/60 border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm font-semibold">
                    <span className={p.isMe ? 'text-amber-300' : 'text-white'}>
                      {idx + 1}. {p.name}
                    </span>
                    <span className="font-mono-num text-slate-200">
                      {p.money} Ep · {p.fl} Freelance · {p.dn} Proyek
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {p.inv.length === 0 ? (
                      <span className="text-xs text-slate-400">Karung kosong</span>
                    ) : (
                      p.inv.map((v, ri) => (
                        <span
                          key={ri}
                          style={{ width: `${Math.max(42, Math.min(v * 9 + 14, 110))}px` }}
                          className="h-6 px-2 rounded flex items-center justify-end text-[11px] font-bold font-mono-num text-slate-900 steel-rod-bar"
                        >
                          {v}m
                        </span>
                      ))
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="mt-4 pt-3 border-t border-slate-700 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white font-semibold text-sm cursor-pointer"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
};
