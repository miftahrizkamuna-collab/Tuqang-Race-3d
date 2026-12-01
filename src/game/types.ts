export type ProjectType = 'persegi' | 'pp' | 'siku' | 'sk' | 'trap';

export type DifficultyLevel = 'e' | 'm' | 'h';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export type ZoneId = 'lelang' | 'bengkel' | 'pasar' | 'pad';

export type ModalId = ZoneId | 'skor' | null;

export interface ProjectSpec {
  id: ProjectType;
  name: string;
  objectName: string;
  hint: string;
  rodCount: number;
  multiplier: number;
}

export interface AuctionCard {
  id: number;
  t?: ProjectType;
  f?: 1;
}

export interface ActiveProject {
  id: number;
  t: ProjectType;
}

export interface BotPlan {
  id: number;
  t?: ProjectType;
  fl?: 1;
  ix?: number[];
  r?: number;
  w?: number;
  inv2?: number[];
}

export interface BotEntity {
  id: string;
  name: string;
  speedFactor: number;
  money: number;
  fl: number;
  dn: number;
  inv: number[];
  cl: Record<number, number>;
  state: 'idle' | 'toL' | 'toB' | 'toP' | 'work' | 'toM';
  nextThinkAt: number;
  flAt: number;
  workEndAt: number;
  plan: BotPlan | null;
  targetX: number | null;
  targetZ: number | null;
  walkPhase: number;
  x: number;
  z: number;
  rotY: number;
}

export interface PlayerStandingRow {
  id: string;
  name: string;
  money: number;
  fl: number;
  dn: number;
  inv: number[];
  isMe: boolean;
  bonusAwarded?: boolean;
}

export interface GameConfig {
  difficulty: DifficultyLevel;
  durationMinutes: number;
}

export interface GameHudState {
  phase: GamePhase;
  config: GameConfig;
  money: number;
  err: number;
  fl: number;
  flCooldownSec: number;
  dn: number;
  inv: number[];
  selectedIndices: number[];
  activeProject: ActiveProject | null;
  nearZone: ZoneId | null;
  busy: boolean;
  message: string;
  messageTone: 'info' | 'good' | 'warn';
  remainingSec: number;
  auctionCards: AuctionCard[];
  auctionRefreshSec: number;
  marketStock: number[];
  standings: PlayerStandingRow[];
  modal: ModalId;
  muted: boolean;
  payoutFlash: { id: number; amount: number; label: string } | null;
  finalSummary: {
    standings: PlayerStandingRow[];
    rank: number;
    verdict: string;
    totalBuilt: number;
    errors: number;
  } | null;
}
