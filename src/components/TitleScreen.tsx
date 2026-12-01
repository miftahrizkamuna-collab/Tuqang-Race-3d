import React from 'react';
import type { DifficultyLevel, GameConfig } from '../game/types';

interface TitleScreenProps {
  config: GameConfig;
  onChangeConfig: (next: Partial<GameConfig>) => void;
  onStart: () => void;
}

const LEVELS: { id: DifficultyLevel; label: string; desc: string }[] = [
  { id: 'e', label: 'Mudah', desc: 'Bot santai, tidak mengelas' },
  { id: 'm', label: 'Sedang', desc: 'Bot cekatan & bisa mengelas' },
  { id: 'h', label: 'Sulit', desc: 'Bot cepat & incar bayaran tertinggi' },
];

const DURATIONS = [10, 15, 20, 30];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  config,
  onChangeConfig,
  onStart,
}) => {
  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10 bg-gradient-to-r from-[#081321]/90 via-[#0b192a]/50 to-transparent">
      {/* Top Safe Spacer */}
      <div className="flex items-center justify-between">
        <div className="text-xs font-medium tracking-wider text-amber-300/80 uppercase">
          Jakarta Construction Plaza · Simulasi Geometri Real-Time
        </div>
      </div>

      {/* Main Focal Content anchored on calm left-side negative space */}
      <div className="max-w-lg space-y-6">
        {/* Custom Inline SVG Title Lockup */}
        <div className="space-y-3">
          <svg
            viewBox="0 0 420 96"
            className="w-full max-w-[380px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.6)]"
            role="img"
            aria-label="TuQang Race 3D"
          >
            {/* Steel Set-Square & Helmet Crest */}
            <g transform="translate(4, 8)">
              <polygon
                points="0,72 72,72 0,8"
                fill="#0f2744"
                stroke="#f59e0b"
                strokeWidth="3.5"
                strokeLinejoin="round"
              />
              <polygon points="14,58 44,58 14,32" fill="#1e3a5f" stroke="#93c5fd" strokeWidth="1.8" />
              <path
                d="M16 20 C16 8, 52 8, 52 20 Z"
                fill="#fbbf24"
                stroke="#78350f"
                strokeWidth="2"
              />
              <rect x="12" y="19" width="44" height="5" rx="2.5" fill="#f59e0b" />
            </g>

            {/* Display Title */}
            <text
              x="92"
              y="50"
              fill="#ffffff"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="800"
              fontSize="48"
              letterSpacing="1.5"
            >
              TUQANG RACE
            </text>
            <rect x="92" y="60" width="228" height="3" fill="#f59e0b" />
            <text
              x="92"
              y="82"
              fill="#fbbf24"
              fontFamily="'Barlow Condensed', sans-serif"
              fontWeight="700"
              fontSize="22"
              letterSpacing="4"
            >
              EDISI KONSTRUKSI 3D
            </text>
          </svg>

          <p className="text-sm md:text-base text-slate-200 leading-relaxed max-w-md">
            Perantau tukang di Jakarta dengan sekarung baja ringan bekas. Rebut kontrak di Rumah Lelang, potong &amp; las di bengkel, lalu bangun struktur tepat di Area Konstruksi.
          </p>
        </div>

        {/* Compact Settings Panel */}
        <div className="bg-[#0d1f35]/95 border border-amber-400/40 rounded-xl p-4 space-y-4 shadow-2xl">
          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Level Lawan Komputer
            </div>
            <div className="grid grid-cols-3 gap-2">
              {LEVELS.map((lv) => {
                const active = config.difficulty === lv.id;
                return (
                  <button
                    key={lv.id}
                    type="button"
                    onClick={() => onChangeConfig({ difficulty: lv.id })}
                    className={`px-3 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {lv.label}
                  </button>
                );
              })}
            </div>
            <div className="mt-1.5 text-xs text-slate-400">
              {LEVELS.find((l) => l.id === config.difficulty)?.desc}
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-300 mb-2">
              Durasi Pertandingan
            </div>
            <div className="grid grid-cols-4 gap-2">
              {DURATIONS.map((dur) => {
                const active = config.durationMinutes === dur;
                return (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => onChangeConfig({ durationMinutes: dur })}
                    className={`px-2 py-2 rounded-lg text-sm font-semibold tabular-nums transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-amber-400 text-slate-950 shadow-sm'
                        : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {dur} mnt
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="w-full py-3.5 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-display text-2xl font-bold tracking-wide transition cursor-pointer shadow-[0_4px_0_#b45309]"
          >
            Mulai Bekerja
          </button>
        </div>
      </div>

      {/* Bottom Safe Control Hint */}
      <div className="text-xs text-slate-300/90 font-medium">
        WASD / Panah: Gerak · 1–8: Pilih Baja Ringan · Spasi / E: Aksi Lokasi · Esc / P: Jeda · Enter: Mulai
      </div>
    </div>
  );
};
