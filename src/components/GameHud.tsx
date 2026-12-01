import React, { useRef } from 'react';
import { Eye, Pause, Volume2, VolumeX } from 'lucide-react';
import { PROJECTS, ZONES } from '../game/rules';
import type { GameHudState, ModalId } from '../game/types';

interface GameHudProps {
  hud: GameHudState;
  onToggleRod: (index: number) => void;
  onZoneAction: () => void;
  onOpenModal: (modal: ModalId) => void;
  onToggleMute: () => void;
  onPause: () => void;
  onJoystick: (x: number, z: number) => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onToggleRod,
  onZoneAction,
  onOpenModal,
  onToggleMute,
  onPause,
  onJoystick,
}) => {
  const knobRef = useRef<HTMLDivElement>(null);
  const joyBoxRef = useRef<HTMLDivElement>(null);

  const mins = Math.floor(hud.remainingSec / 60);
  const secs = hud.remainingSec % 60;
  const timeText = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const activeSpec = hud.activeProject ? PROJECTS[hud.activeProject.t] : null;
  const zoneInfo = hud.nearZone ? ZONES[hud.nearZone] : null;

  const handleJoyPointer = (clientX: number, clientY: number) => {
    const el = joyBoxRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const dx = clientX - (r.left + r.width / 2);
    const dy = clientY - (r.top + r.height / 2);
    const maxDist = 36;
    const d = Math.min(Math.hypot(dx, dy), maxDist);
    const a = Math.atan2(dy, dx);
    onJoystick((Math.cos(a) * d) / maxDist, (Math.sin(a) * d) / maxDist);
    if (knobRef.current) {
      knobRef.current.style.transform = `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`;
    }
  };

  const resetJoy = () => {
    onJoystick(0, 0);
    if (knobRef.current) {
      knobRef.current.style.transform = 'translate(0px, 0px)';
    }
  };

  return (
    <div className="fixed inset-0 z-10 pointer-events-none">
      {/* Top-Left: Active Project & Contextual Mandor Note */}
      <div className="absolute top-3 left-3 max-w-[min(420px,56vw)] pointer-events-auto">
        <div className="bg-[#0b192a]/92 border-2 border-amber-400/70 rounded-xl px-3.5 py-2.5 shadow-lg">
          <div className="flex items-baseline justify-between gap-3">
            <span className="font-display text-xl font-bold tracking-wide text-amber-300 leading-tight">
              {activeSpec ? activeSpec.objectName : 'Belum Ada Proyek'}
            </span>
            {activeSpec && (
              <span className="font-mono-num text-xs font-semibold text-sky-200 whitespace-nowrap">
                {hud.selectedIndices.length}/{activeSpec.rodCount} batang · ×{activeSpec.multiplier} Ep
              </span>
            )}
          </div>
          <div className="text-xs text-slate-200 mt-0.5 leading-snug">
            {activeSpec
              ? `${activeSpec.name} — ${activeSpec.hint}`
              : 'Dekati Rumah Lelang (kiri) untuk merebut kontrak proyek.'}
          </div>
        </div>

        {/* Transient Mandor / Event Message */}
        {hud.message && (
          <div
            className={`mt-2 rounded-lg px-3 py-1.5 text-xs font-medium border shadow-md max-w-[380px] ${
              hud.messageTone === 'warn'
                ? 'bg-red-950/92 border-red-400/70 text-red-100'
                : hud.messageTone === 'good'
                  ? 'bg-emerald-950/92 border-emerald-400/70 text-emerald-100'
                  : 'bg-[#0b192a]/90 border-slate-600/80 text-slate-200'
            }`}
          >
            {hud.message}
          </div>
        )}
      </div>

      {/* Top-Right: Timer, Standings, Utility Controls */}
      <div className="absolute top-3 right-3 flex flex-col items-end gap-2 pointer-events-auto">
        <div className="flex items-center gap-1.5">
          <div className="bg-[#0b192a]/92 border-2 border-amber-400/70 rounded-xl px-3 py-1.5 shadow-lg flex items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Sisa Waktu
            </span>
            <span
              className={`font-mono-num text-lg font-bold ${
                hud.remainingSec <= 60 ? 'text-rose-400' : 'text-amber-300'
              }`}
            >
              {timeText}
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'Nyalakan suara' : 'Bisukan suara'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-10 h-10 rounded-xl bg-[#0b192a]/92 border border-slate-600/80 hover:border-amber-400 text-slate-100 flex items-center justify-center shadow-lg cursor-pointer"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Jeda permainan"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-10 h-10 rounded-xl bg-[#0b192a]/92 border border-slate-600/80 hover:border-amber-400 text-slate-100 flex items-center justify-center shadow-lg cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* Compact Standings Card */}
        <div className="bg-[#0b192a]/92 border border-slate-600/80 rounded-xl px-3 py-2 shadow-lg min-w-[205px]">
          <div className="space-y-1">
            {hud.standings.map((row, i) => (
              <div
                key={row.id}
                className={`flex items-center justify-between gap-3 text-xs font-medium ${
                  row.isMe ? 'text-amber-300 font-bold' : 'text-slate-200'
                }`}
              >
                <span className="truncate">
                  {i + 1}. {row.name}
                </span>
                <span className="font-mono-num whitespace-nowrap">
                  {row.money} Ep · {row.fl} Fl
                </span>
              </div>
            ))}
          </div>
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenModal('skor');
            }}
            className="mt-2 w-full py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            Lihat Besi Pemain
          </button>
        </div>
      </div>

      {/* Floating Payout Feedback */}
      {hud.payoutFlash && (
        <div
          key={hud.payoutFlash.id}
          className="fixed left-1/2 top-1/3 z-30 pointer-events-none text-center animate-payout"
        >
          <div className="font-display text-6xl font-extrabold text-amber-300 drop-shadow-[0_4px_10px_rgba(0,0,0,0.85)] tabular-nums">
            +{hud.payoutFlash.amount} Ep
          </div>
          <div className="text-sm font-semibold text-white drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]">
            {hud.payoutFlash.label} selesai!
          </div>
        </div>
      )}

      {/* Touch Virtual Joystick (Mobile / Touchscreens) */}
      <div
        ref={joyBoxRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          handleJoyPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (e.buttons || e.pressure > 0) handleJoyPointer(e.clientX, e.clientY);
        }}
        onPointerUp={resetJoy}
        onPointerCancel={resetJoy}
        className="md:hidden fixed left-4 bottom-24 w-24 h-24 rounded-full bg-[#0b192a]/80 border-2 border-amber-400/70 flex items-center justify-center pointer-events-auto touch-none"
        aria-label="Kontrol gerak"
      >
        <div
          ref={knobRef}
          className="w-10 h-10 rounded-full bg-amber-400 shadow-md pointer-events-none"
        />
      </div>

      {/* Bottom Unified Steel Sack & Zone Action Dock */}
      <div className="fixed bottom-3 left-1/2 -translate-x-1/2 w-[min(920px,96vw)] pointer-events-auto">
        <div className="bg-[#0b192a]/94 border-2 border-amber-400/75 rounded-2xl px-4 py-2.5 shadow-2xl flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Steel Rods Inventory */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center justify-between text-[11px] text-slate-300 mb-1.5">
              <span className="font-semibold">
                Karung Baja Ringan ({hud.inv.length}/8 batang)
              </span>
              <span className="font-mono-num text-amber-300 font-bold">
                Saldo: {hud.money} Ep
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {hud.inv.length === 0 && (
                <span className="text-xs text-slate-400">
                  Karung kosong — beli besi di Pasar Besi!
                </span>
              )}
              {hud.inv.map((len, idx) => {
                const isSel = hud.selectedIndices.includes(idx);
                return (
                  <button
                    key={`${idx}-${len}`}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onToggleRod(idx);
                    }}
                    style={{ width: `${Math.max(44, Math.min(len * 10 + 18, 128))}px` }}
                    className={`h-7 px-2 rounded flex items-center justify-between text-xs font-bold font-mono-num text-slate-900 transition-transform cursor-pointer steel-rod-bar ${
                      isSel ? 'selected -translate-y-0.5' : 'hover:-translate-y-0.5'
                    }`}
                    aria-pressed={isSel}
                    aria-label={`Pilih batang baja ${len} meter (slot ${idx + 1})`}
                  >
                    <span className="text-[10px] opacity-60">{idx + 1}</span>
                    <span>{len}m</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Primary Proximity Zone CTA */}
          <div className="shrink-0 flex items-center">
            <button
              type="button"
              tabIndex={-1}
              disabled={!zoneInfo || Boolean(hud.modal) || hud.busy}
              onClick={(e) => {
                e.currentTarget.blur();
                onZoneAction();
              }}
              className={`w-full sm:w-auto px-5 py-3 rounded-xl font-display text-xl font-bold tracking-wide transition cursor-pointer whitespace-nowrap ${
                zoneInfo && !hud.busy
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-[0_3px_0_#b45309]'
                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              {hud.busy
                ? 'Merakit…'
                : zoneInfo
                  ? zoneInfo.buttonLabel
                  : 'Dekati Lokasi'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
