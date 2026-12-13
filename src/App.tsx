import { useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio';
import { SkywardEngine } from './game/SkywardEngine';
import { FloatingPopup, HudSnapshot } from './game/types';

const INITIAL_HUD: HudSnapshot = {
  state: 'perched',
  altitudeMeters: 0,
  score: 0,
  multiplier: 1,
  bestAltitude: 0,
  layerName: 'Canopy Perch',
  layerColor: '#36693C',
  berriesCollected: 0,
  berryStreak: 0,
  hasShield: false,
  cameraMode: 'diorama',
  gameoverReason: '',
  isNewBest: false,
  milestoneBanner: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkywardEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);
  const [webglError, setWebglError] = useState<string>('');

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    try {
      const engine = new SkywardEngine(mount, {
        onHudUpdate: (snapshot) => setHud(snapshot),
        onPopupsUpdate: (nextPopups) => setPopups(nextPopups),
        onWebglError: (msg) => setWebglError(msg),
      });
      engineRef.current = engine;

      return () => {
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError('3D graphics could not be initialized in this browser.');
    }
  }, []);

  const handleStart = (e: React.MouseEvent) => {
    e.stopPropagation();
    engineRef.current?.flap();
  };

  const handleRetry = (e: React.MouseEvent) => {
    e.stopPropagation();
    engineRef.current?.resetGame();
    engineRef.current?.flap();
  };

  const handleRestart = (e: React.MouseEvent) => {
    e.stopPropagation();
    engineRef.current?.resetGame();
  };

  const handleToggleSound = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next = !soundEnabled;
    setSoundEnabled(next);
    soundEngine.setEnabled(next);
  };

  const handleToggleCamera = (e: React.MouseEvent) => {
    e.stopPropagation();
    engineRef.current?.toggleCameraMode();
  };

  return (
    <main
      id="stage"
      className="relative min-h-screen w-full overflow-hidden bg-light-surface"
    >
      {/* Dedicated Three.js WebGL Mount (isolated from React HUD updates) */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full cursor-pointer"
        aria-label="Skyward Perch interactive 3D game canvas"
      />

      {/* WebGL Context / Fallback Guard */}
      {webglError && (
        <div className="fixed inset-0 z-40 flex items-center justify-center p-6 bg-light-surface">
          <div className="bg-light-surface-container-lowest border-2 border-bark-ink rounded-lg p-6 shadow-[0_4px_0_0_#3D2B1F] max-w-md text-center">
            <h2 className="font-headline text-2xl font-bold text-light-on-surface mb-2">
              Skyward Perch
            </h2>
            <p className="font-body text-sm text-light-on-surface-variant">
              {webglError}
            </p>
          </div>
        </div>
      )}

      {/* 3D-to-Screen Floating Score & Event Popups */}
      <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
        {popups.map((pop) => (
          <div
            key={pop.id}
            style={{
              transform: `translate3d(${pop.x}px, ${pop.y}px, 0) translate(-50%, -50%)`,
              opacity: pop.opacity,
              color: pop.color,
              textShadow: '1px 1px 0 #FDF9F1, -1px -1px 0 #FDF9F1',
            }}
            className="absolute top-0 left-0 font-mono text-base font-bold whitespace-nowrap tabular-nums"
          >
            {pop.text}
          </div>
        ))}
      </div>

      {/* Floating Top HUD */}
      <header className="relative z-20 flex flex-wrap items-start justify-between gap-4 p-4 sm:p-6 pointer-events-none">
        {/* Top-Left: Altitude, Score & Multiplier */}
        <div
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="pointer-events-auto bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink rounded-md px-4 sm:px-6 py-2 shadow-[0_3px_0_0_#3D2B1F] flex items-center gap-4 sm:gap-6"
        >
          <div className="flex flex-col">
            <span className="font-label text-[12px] leading-4 tracking-[0.25px] font-semibold text-light-on-surface-variant">
              ALTITUDE
            </span>
            <span
              id="hud-altitude"
              className="font-mono text-xl sm:text-[28px] sm:leading-[32px] tracking-[-0.5px] font-bold text-light-tertiary tabular-nums"
            >
              {hud.altitudeMeters} m
            </span>
          </div>

          <div className="w-0.5 h-10 bg-light-outline-variant" />

          <div className="flex flex-col">
            <div className="flex items-center gap-2">
              <span className="font-label text-[12px] leading-4 tracking-[0.25px] font-semibold text-light-on-surface-variant">
                SCORE
              </span>
              <span
                id="hud-multiplier"
                role="status"
                className="inline-flex items-center justify-center px-2 py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container border border-bark-ink"
              >
                <span
                  id="hud-multiplier-text"
                  className="font-label text-[12px] leading-4 font-semibold tabular-nums"
                >
                  {hud.multiplier}x
                </span>
              </span>
            </div>
            <span
              id="hud-score"
              className="font-mono text-xl sm:text-[28px] sm:leading-[32px] tracking-[-0.5px] font-bold text-light-primary tabular-nums"
            >
              {hud.score.toLocaleString()} pts
            </span>
          </div>

          <div className="w-0.5 h-10 bg-light-outline-variant hidden sm:block" />

          <div className="hidden sm:flex flex-col">
            <span className="font-label text-[12px] leading-4 tracking-[0.25px] font-semibold text-light-on-surface-variant">
              BEST
            </span>
            <span
              id="hud-best"
              className="font-mono text-[16px] leading-[20px] font-semibold text-light-on-surface tabular-nums"
            >
              {hud.bestAltitude} m
            </span>
          </div>

          {hud.hasShield && (
            <>
              <div className="w-0.5 h-10 bg-light-outline-variant" />
              <div className="flex items-center gap-1.5 text-light-secondary">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  shield
                </span>
                <span className="font-label text-xs font-semibold whitespace-nowrap">
                  Shield
                </span>
              </div>
            </>
          )}
        </div>

        {/* Top-Right: Sky Layer + Camera Mode, Sound & Restart Controls */}
        <div className="pointer-events-auto flex items-center gap-2">
          <div className="bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink rounded-full px-4 py-2 shadow-[0_3px_0_0_#3D2B1F] flex items-center gap-2">
            <span
              role="status"
              aria-label="Current sky layer"
              style={{ backgroundColor: hud.layerColor }}
              className="inline-block w-2.5 h-2.5 rounded-full border border-bark-ink"
            />
            <span
              id="hud-layer"
              className="font-label text-[12px] leading-4 tracking-[0.25px] font-semibold text-light-on-surface whitespace-nowrap"
            >
              {hud.layerName}
            </span>
          </div>

          <button
            id="btn-camera"
            type="button"
            onClick={handleToggleCamera}
            aria-label="Switch 3D camera perspective"
            title={`Camera: ${hud.cameraMode === 'diorama' ? 'Diorama 3D' : 'Chase 3D'} (Press C)`}
            className="inline-flex items-center justify-center gap-1.5 h-11 px-3.5 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink shadow-[0_3px_0_0_#3D2B1F] hover:bg-light-surface-container active:translate-y-[2px] active:shadow-[0_1px_0_0_#3D2B1F] transition-transform duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {hud.cameraMode === 'diorama' ? 'view_in_ar' : 'flight_takeoff'}
            </span>
            <span className="hidden md:inline font-label text-xs font-semibold">
              {hud.cameraMode === 'diorama' ? 'Diorama' : 'Chase'}
            </span>
          </button>

          <button
            id="btn-sound"
            type="button"
            onClick={handleToggleSound}
            aria-label="Toggle sound effects"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink shadow-[0_3px_0_0_#3D2B1F] hover:bg-light-surface-container active:translate-y-[2px] active:shadow-[0_1px_0_0_#3D2B1F] transition-transform duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">
              {soundEnabled ? 'volume_up' : 'volume_off'}
            </span>
          </button>

          <button
            id="btn-restart"
            type="button"
            onClick={handleRestart}
            aria-label="Return to tree branch"
            className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink shadow-[0_3px_0_0_#3D2B1F] hover:bg-light-surface-container active:translate-y-[2px] active:shadow-[0_1px_0_0_#3D2B1F] transition-transform duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px]">refresh</span>
          </button>
        </div>
      </header>

      {/* Milestone Unlocked Toast */}
      {hud.milestoneBanner && hud.state === 'flying' && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
          <div className="bg-light-surface-container-lowest text-light-tertiary border-2 border-bark-ink rounded-full px-5 py-1.5 shadow-[0_3px_0_0_#3D2B1F] font-mono text-sm font-bold whitespace-nowrap">
            {hud.milestoneBanner}
          </div>
        </div>
      )}

      {/* Start Overlay: Positioned on the right so the perched 3D cardinal & oak tree on the left remain visible */}
      <section
        id="start-overlay"
        aria-label="Start game"
        hidden={hud.state !== 'perched'}
        className="relative z-20 flex items-center justify-center md:justify-end px-6 sm:px-8 pt-6 md:pt-12 pointer-events-none"
      >
        <article
          data-component-id="card-action"
          data-component-type="card"
          data-component-variant="action"
          className="pointer-events-auto bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink rounded-lg p-6 sm:p-8 shadow-[0_4px_0_0_#3D2B1F] max-w-md w-full flex flex-col gap-4 md:mr-8"
        >
          <header className="flex flex-col gap-1">
            <h1 className="font-display text-[36px] leading-[42px] sm:text-[52px] sm:leading-[58px] tracking-[-1px] font-extrabold text-light-on-surface text-balance">
              Skyward Perch
            </h1>
            <p className="font-body text-[16px] leading-[24px] text-light-on-surface-variant text-pretty">
              Launch from the oak branch and soar into 3D cloud layers. Every sky layer multiplies your points.
            </p>
          </header>

          <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-light-primary"
                aria-hidden="true"
              >
                circle
              </span>
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface">
                Space / Click to flap
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-light-secondary"
                aria-hidden="true"
              >
                swap_horiz
              </span>
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface">
                A / D or Arrows to steer
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-light-tertiary"
                aria-hidden="true"
              >
                south
              </span>
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface">
                S / Down to dive
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-sun-gold"
                aria-hidden="true"
              >
                view_in_ar
              </span>
              <span className="font-body text-[14px] leading-[20px] text-light-on-surface">
                C for 3D Chase Cam
              </span>
            </div>
          </div>

          <footer className="flex items-center gap-4">
            <button
              id="btn-start"
              type="button"
              onClick={handleStart}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-light-primary text-light-on-primary border-2 border-bark-ink shadow-[0_3px_0_0_#3D2B1F] hover:bg-light-primary-container active:translate-y-[2px] active:shadow-[0_1px_0_0_#3D2B1F] transition-transform duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                flutter_dash
              </span>
              <span className="font-label text-[15px] leading-[20px] font-semibold">
                Take Flight
              </span>
            </button>
            <span className="font-label text-[12px] leading-4 font-semibold text-light-on-surface-variant">
              or press Space
            </span>
          </footer>
        </article>
      </section>

      {/* Game Over Overlay */}
      <section
        id="gameover-overlay"
        aria-label="Flight summary"
        hidden={hud.state !== 'gameover'}
        className="fixed inset-0 z-30 flex items-center justify-center p-6 bg-light-surface/65"
      >
        <article
          data-component-id="card-action"
          data-component-type="card"
          data-component-variant="action"
          className="bg-light-surface-container-lowest text-light-on-surface border-2 border-bark-ink rounded-lg p-8 shadow-[0_4px_0_0_#3D2B1F] max-w-md w-full flex flex-col gap-4"
        >
          <header className="flex flex-col gap-1">
            <h2 className="font-headline text-[32px] leading-[38px] sm:text-[36px] sm:leading-[42px] tracking-[-0.5px] font-bold text-light-on-surface">
              Flight Complete
            </h2>
            <p
              id="gameover-subtitle"
              className="font-body text-[14px] leading-[20px] text-light-on-surface-variant"
            >
              {hud.gameoverReason ||
                'You soared above the canopy into fresh cloud layers.'}
            </p>
          </header>

          <div className="grid grid-cols-2 gap-4">
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
              <span className="font-label text-[12px] leading-4 font-semibold text-light-on-surface-variant">
                PEAK ALTITUDE
              </span>
              <span
                id="final-altitude"
                className="font-mono text-[26px] leading-[32px] font-bold text-light-tertiary tabular-nums"
              >
                {hud.altitudeMeters} m
              </span>
            </div>
            <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-4 flex flex-col gap-1">
              <span className="font-label text-[12px] leading-4 font-semibold text-light-on-surface-variant">
                TOTAL SCORE
              </span>
              <span
                id="final-score"
                className="font-mono text-[26px] leading-[32px] font-bold text-light-primary tabular-nums"
              >
                {hud.score.toLocaleString()} pts
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs font-label font-semibold text-light-on-surface-variant px-1">
            <span>Berries gathered: {hud.berriesCollected}</span>
            <span>Reached: {hud.layerName}</span>
          </div>

          <footer className="flex items-center justify-between gap-4 pt-1">
            <button
              id="btn-retry"
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-light-secondary text-light-on-secondary border-2 border-bark-ink shadow-[0_3px_0_0_#3D2B1F] hover:opacity-95 active:translate-y-[2px] active:shadow-[0_1px_0_0_#3D2B1F] transition-transform duration-120 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-tertiary whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                flutter_dash
              </span>
              <span className="font-label text-[15px] leading-[20px] font-semibold">
                Fly Again
              </span>
            </button>
            <span
              id="final-best-note"
              className="font-label text-[12px] leading-4 font-semibold text-light-on-surface-variant tabular-nums"
            >
              {hud.isNewBest ? 'New Record!' : `Best: ${hud.bestAltitude} m`}
            </span>
          </footer>
        </article>
      </section>

      {/* Subtle Bottom Flight Hint during active play */}
      <div
        id="flight-hint"
        hidden={hud.state !== 'flying'}
        className="fixed bottom-5 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[92vw]"
      >
        <div className="bg-light-surface-container-lowest border border-bark-ink rounded-full px-4 py-1.5 shadow-[0_2px_0_0_#3D2B1F]">
          <span className="font-label text-[12px] leading-4 font-semibold text-light-on-surface-variant whitespace-nowrap block truncate">
            Catch sage updrafts, golden berries &amp; bounce clouds • Dodge dark storm clouds
          </span>
        </div>
      </div>
    </main>
  );
}
