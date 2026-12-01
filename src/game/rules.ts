import type {
  AuctionCard,
  DifficultyLevel,
  PlayerStandingRow,
  ProjectSpec,
  ProjectType,
  ZoneId,
} from './types';

export const PROJECTS: Record<ProjectType, ProjectSpec> = {
  persegi: {
    id: 'persegi',
    name: 'Persegi (4 batang)',
    objectName: 'Lantai Teras',
    hint: 'Empat sisi harus sama panjang.',
    rodCount: 4,
    multiplier: 1,
  },
  pp: {
    id: 'pp',
    name: 'Persegi Panjang (4 batang)',
    objectName: 'Pagar Rumah',
    hint: 'Dua pasang sisi sama: a, a, b, b (a ≠ b).',
    rodCount: 4,
    multiplier: 1,
  },
  siku: {
    id: 'siku',
    name: 'Segitiga Siku-Siku (3 batang)',
    objectName: 'Tangga Bersandar',
    hint: 'Ingat Pythagoras: a² + b² = c². Sisi terpanjang itu c!',
    rodCount: 3,
    multiplier: 2,
  },
  sk: {
    id: 'sk',
    name: 'Segitiga Sama Kaki (3 batang)',
    objectName: 'Kuda-Kuda Atap',
    hint: 'Dua sisi sama, dan dua sisi pendek harus bisa menutup.',
    rodCount: 3,
    multiplier: 1,
  },
  trap: {
    id: 'trap',
    name: 'Trapesium Siku-Siku (4 batang)',
    objectName: 'Meja Gambar',
    hint: 'Dua sisi sejajar a < b, sisi tegak h, sisi miring c: c² = h² + (b − a)².',
    rodCount: 4,
    multiplier: 3,
  },
};

export const ZONES: Record<ZoneId, { x: number; z: number; r: number; label: string; buttonLabel: string }> = {
  lelang: { x: -17, z: -5, r: 6.2, label: 'Rumah Lelang', buttonLabel: 'Buka Daftar Lelang' },
  bengkel: { x: 17, z: -5, r: 6.2, label: 'Bengkel Tukang Las', buttonLabel: 'Bicara dg Tukang Las' },
  pasar: { x: 16, z: 14, r: 6.2, label: 'Pasar Besi Bekas', buttonLabel: 'Ke Pasar Besi' },
  pad: { x: 0, z: -9, r: 7.4, label: 'Area Konstruksi', buttonLabel: 'Bangun di Sini' },
};

export const PAD_CENTER = { x: 0, z: -9 } as const;
export const SCALE_TO_WORLD = 0.42;
export const MAX_RODS = 8;
export const MAX_WELD_LENGTH = 30;
export const CUT_COST = 5;
export const WELD_COST = 30;
export const FINE_COST = 10;
export const FREELANCE_COOLDOWN_MS = 25000;
export const FREELANCE_BONUS_EP = 150;
export const AUCTION_ROTATE_MS = 15000;

export interface TrapezoidSolution {
  a: number;
  b: number;
  h: number;
  c: number;
}

export function findTrapezoid(lengths: number[]): TrapezoidSolution | null {
  if (lengths.length !== 4) return null;
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 4; j++) {
      if (i === j) continue;
      const rest = [0, 1, 2, 3]
        .filter((k) => k !== i && k !== j)
        .map((k) => lengths[k])
        .sort((x, y) => x - y);
      const c = lengths[i];
      const h = lengths[j];
      const a = rest[0];
      const b = rest[1];
      if (a < b && h > 0 && c * c === h * h + (b - a) * (b - a)) {
        return { a, b, h, c };
      }
    }
  }
  return null;
}

export function checkGeometry(
  type: ProjectType,
  lengths: number[]
): { ok: boolean; why?: string } {
  const s = [...lengths].sort((a, b) => a - b);
  const req = PROJECTS[type].rodCount;
  if (s.length !== req) {
    return { ok: false, why: `Proyek ini butuh ${req} batang.` };
  }
  if (s.some((v) => !Number.isFinite(v) || v <= 0)) {
    return { ok: false, why: 'Panjang batang harus lebih dari 0 m.' };
  }

  if (type === 'persegi') {
    return s[0] === s[3]
      ? { ok: true }
      : { ok: false, why: 'Keempat sisi harus sama panjang.' };
  }

  if (type === 'pp') {
    return s[0] === s[1] && s[2] === s[3] && s[1] < s[2]
      ? { ok: true }
      : { ok: false, why: 'Sisinya harus a, a, b, b dan a ≠ b.' };
  }

  if (type === 'siku') {
    const l = s[0] * s[0] + s[1] * s[1];
    const r = s[2] * s[2];
    return l === r
      ? { ok: true }
      : { ok: false, why: `${s[0]}² + ${s[1]}² = ${l}, padahal ${s[2]}² = ${r}. Tidak siku-siku!` };
  }

  if (type === 'sk') {
    const valid = (s[1] === s[2] && s[0] > 0) || (s[0] === s[1] && 2 * s[0] > s[2]);
    return valid
      ? { ok: true }
      : {
          ok: false,
          why: 'Dua sisi harus sama, dan jumlah dua sisi pendek harus lebih panjang dari sisi terpanjang.',
        };
  }

  return findTrapezoid(s)
    ? { ok: true }
    : {
        ok: false,
        why: 'Trapesium siku-siku: dua sisi sejajar (a < b), sisi tegak h, dan sisi miring c dengan c² = h² + (b − a)².',
      };
}

export function computePolygonPoints(type: ProjectType, lengths: number[]): [number, number][] {
  const s = [...lengths].sort((a, b) => a - b);
  if (type === 'persegi') {
    return [
      [0, 0],
      [s[0], 0],
      [s[0], s[0]],
      [0, s[0]],
    ];
  }
  if (type === 'pp') {
    return [
      [0, 0],
      [s[3], 0],
      [s[3], s[0]],
      [0, s[0]],
    ];
  }
  if (type === 'siku') {
    return [
      [0, 0],
      [s[0], 0],
      [0, s[1]],
    ];
  }
  if (type === 'sk') {
    const [b, l] = s[1] === s[2] ? [s[0], s[1]] : [s[2], s[0]];
    const h = Math.sqrt(Math.max(0.01, l * l - (b * b) / 4));
    return [
      [0, h],
      [b, h],
      [b / 2, 0],
    ];
  }
  const q = findTrapezoid(s);
  if (!q) {
    return [
      [0, 0],
      [s[0], 0],
      [s[1], s[2]],
      [0, s[2]],
    ];
  }
  return [
    [0, 0],
    [q.a, 0],
    [q.b, q.h],
    [0, q.h],
  ];
}

export function createRng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createDeck(seed: number): AuctionCard[] {
  const r = createRng(seed);
  const deck: Omit<AuctionCard, 'id'>[] = [];
  const weights: [ProjectType, number][] = [
    ['siku', 10],
    ['sk', 5],
    ['pp', 6],
    ['persegi', 5],
    ['trap', 5],
  ];
  for (let i = 0; i < 270; i++) {
    let x = r() * 31;
    for (const [k, w] of weights) {
      if (x < w) {
        deck.push({ t: k });
        break;
      }
      x -= w;
    }
  }
  for (let i = 0; i < 30; i++) {
    deck.push({ f: 1 });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = (r() * (i + 1)) | 0;
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck.map((c, id) => ({ ...c, id }));
}

export function randomRodBundle(rand: () => number = Math.random): number[] {
  return [0, 0, 0, 0, 0, 0].map(() => 2 + ((rand() * 12) | 0));
}

export function generateMarketStock(rand: () => number = Math.random): number[] {
  return [0, 0, 0, 0, 0]
    .map(() => 3 + ((rand() * 11) | 0))
    .sort((a, b) => a - b);
}

export function getAuctionWindowSlot(elapsedMs: number): number {
  return Math.max(0, Math.floor(elapsedMs / AUCTION_ROTATE_MS));
}

export function getVisibleAuctionCards(
  deck: AuctionCard[],
  slot: number,
  isClaimed: (cardId: number) => boolean
): AuctionCard[] {
  const out: AuctionCard[] = [];
  for (let id = slot; out.length < 4 && id < deck.length; id++) {
    if (!isClaimed(id)) {
      out.push(deck[id]);
    }
  }
  return out;
}

export function sumRods(rods: number[]): number {
  return rods.reduce((acc, v) => acc + v, 0);
}

export function calculateProjectPayout(type: ProjectType, lengths: number[]): number {
  return sumRods(lengths) * 10 * PROJECTS[type].multiplier;
}

export function combos(n: number, k: number): number[][] {
  const out: number[][] = [];
  const rec = (start: number, curr: number[]) => {
    if (curr.length === k) {
      out.push(curr.slice());
      return;
    }
    for (let i = start; i < n; i++) {
      curr.push(i);
      rec(i + 1, curr);
      curr.pop();
    }
  };
  rec(0, []);
  return out;
}

export interface SolveMatch {
  cardIndex: number;
  indices: number[];
  reward: number;
}

export function solveBestCombo(
  inv: number[],
  board: AuctionCard[],
  pickRandom: boolean,
  rand: () => number = Math.random
): SolveMatch | null {
  const matches: SolveMatch[] = [];
  board.forEach((card, cardIndex) => {
    if (card.f || !card.t) return;
    const req = PROJECTS[card.t].rodCount;
    for (const ix of combos(inv.length, req)) {
      const v = ix.map((idx) => inv[idx]);
      if (checkGeometry(card.t, v).ok) {
        matches.push({
          cardIndex,
          indices: ix,
          reward: calculateProjectPayout(card.t, v),
        });
      }
    }
  });
  if (!matches.length) return null;
  if (pickRandom) {
    return matches[(rand() * matches.length) | 0];
  }
  return matches.reduce((best, cur) => (cur.reward > best.reward ? cur : best));
}

export function computeFinalStandings(rows: PlayerStandingRow[]): {
  standings: PlayerStandingRow[];
  rank: number;
  verdict: string;
} {
  const copy = rows.map((r) => ({ ...r, bonusAwarded: false }));
  const maxFl = Math.max(...copy.map((r) => r.fl));
  copy.forEach((r) => {
    if (maxFl > 0 && r.fl === maxFl) {
      r.money += FREELANCE_BONUS_EP;
      r.bonusAwarded = true;
    }
  });
  copy.sort((a, b) => b.money - a.money);
  const rank = copy.findIndex((r) => r.isMe);
  const verdict =
    rank === 0
      ? 'Juara! Pulang kampung disambut satu RT dengan spanduk “Selamat Datang Perantau Sukses”!'
      : rank === 1
        ? 'Runner-up! Pulang dengan kepala tegak—hasilnya cukup buat renovasi dapur Mak.'
        : 'Pulang pelan-pelan membawa pengalaman baru. Besok kita rebut proyek lebih cepat lagi!';
  return { standings: copy, rank, verdict };
}

export const BOT_LEVEL_CONFIG: Record<
  DifficultyLevel,
  { speed: number; thinkRangeSec: [number, number]; canWeld: boolean; workSec: number; pickRandom: boolean }
> = {
  e: { speed: 0.65, thinkRangeSec: [5.5, 9], canWeld: false, workSec: 12, pickRandom: true },
  m: { speed: 0.9, thinkRangeSec: [2.8, 5.5], canWeld: true, workSec: 7.5, pickRandom: false },
  h: { speed: 1.18, thinkRangeSec: [1.0, 2.6], canWeld: true, workSec: 4.5, pickRandom: false },
};
