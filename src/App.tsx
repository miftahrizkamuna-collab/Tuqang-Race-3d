import { useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LocationModal } from './components/LocationModal';
import { StatusModals } from './components/StatusModals';
import { TitleScreen } from './components/TitleScreen';
import { generateMarketStock, randomRodBundle } from './game/rules';
import type { GameHudState } from './game/types';
import { WorldEngine } from './scene/WorldEngine';

const INITIAL_HUD: GameHudState = {
  phase: 'title',
  config: { difficulty: 'm', durationMinutes: 15 },
  money: 100,
  err: 0,
  fl: 0,
  flCooldownSec: 0,
  dn: 0,
  inv: randomRodBundle(),
  selectedIndices: [],
  activeProject: null,
  nearZone: null,
  busy: false,
  message: '',
  messageTone: 'info',
  remainingSec: 15 * 60,
  auctionCards: [],
  auctionRefreshSec: 15,
  marketStock: generateMarketStock(),
  standings: [],
  modal: null,
  muted: false,
  payoutFlash: null,
  finalSummary: null,
};

export function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<WorldEngine | null>(null);
  const [hud, setHud] = useState<GameHudState>(INITIAL_HUD);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    document.body.dataset.state = 'title';
    const engine = new WorldEngine(container, (nextState) => {
      setHud(nextState);
    });
    engineRef.current = engine;

    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startGame();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b192a]">
      {/* Isolated WebGL Viewport Container */}
      <div
        ref={mountRef}
        data-testid="world-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {hud.phase === 'title' && (
        <TitleScreen
          config={hud.config}
          onChangeConfig={(next) => engineRef.current?.setConfig(next)}
          onStart={() => engineRef.current?.startGame()}
        />
      )}

      {hud.phase === 'playing' && (
        <GameHud
          hud={hud}
          onToggleRod={(idx) => engineRef.current?.toggleRodSelection(idx)}
          onZoneAction={() => engineRef.current?.triggerNearZoneAction()}
          onOpenModal={(m) => engineRef.current?.openModal(m)}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onPause={() => engineRef.current?.pauseGame()}
          onJoystick={(x, z) => engineRef.current?.setJoystick(x, z)}
        />
      )}

      {hud.phase === 'playing' && hud.modal && (
        <LocationModal
          hud={hud}
          onClose={() => engineRef.current?.closeModal()}
          onClaimCard={(id) => engineRef.current?.claimAuctionCard(id)}
          onToggleRod={(idx) => engineRef.current?.toggleRodSelection(idx)}
          onCutRod={(splitLen) => engineRef.current?.cutRod(splitLen)}
          onWeldRods={() => engineRef.current?.weldRods()}
          onBuyMarket={(slotIdx) => engineRef.current?.buyMarketRod(slotIdx)}
          onSellSelected={() => engineRef.current?.sellSelectedRod()}
        />
      )}

      <StatusModals
        hud={hud}
        onResume={() => engineRef.current?.resumeGame()}
        onRestart={() => engineRef.current?.startGame()}
        onReturnTitle={() => engineRef.current?.returnToTitle()}
      />
    </main>
  );
}

export default App;
