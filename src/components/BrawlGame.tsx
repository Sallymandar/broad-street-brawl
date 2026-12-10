import { useEffect, useRef, useState } from "react";
import { Brawl, type Hud } from "@/game/engine";
import { ROSTER, type MayorId } from "@/game/roster";

const EMPTY: Hud = {
  name: "",
  hp: 1,
  maxHp: 1,
  special: 0,
  score: 0,
  best: 0,
  wave: 1,
  waves: 3,
  combo: 0,
  banner: "",
  pipe: false,
};

export function BrawlGame() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Brawl | null>(null);
  const hudRef = useRef(EMPTY);
  const [phase, setPhase] = useState<"title" | "play" | "win" | "lose">("title");
  const [pick, setPick] = useState<MayorId>("rizzo");
  const [hud, setHud] = useState<Hud>(EMPTY);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const game = new Brawl(canvas, {
      onPhase: setPhase,
      onHud: (next) => {
        hudRef.current = next;
      },
    });
    gameRef.current = game;
    const id = window.setInterval(() => {
      setHud(hudRef.current);
    }, 120);
    return () => {
      window.clearInterval(id);
      game.destroy();
      gameRef.current = null;
    };
  }, []);

  const mayor = ROSTER.find((m) => m.id === pick) ?? ROSTER[1];
  const hpPct = Math.max(0, Math.round((hud.hp / hud.maxHp) * 100));

  function hold(code: string, down: boolean) {
    gameRef.current?.hold(code, down);
  }

  return (
    <main className="flex min-h-screen flex-col bg-bg text-fg">
      <header className="flex items-end justify-between gap-4 border-b border-border px-4 py-3 sm:px-6">
        <div>
          <p className="text-xs font-semibold tracking-widest text-accent uppercase">Kensington strip</p>
          <h1 className="font-display text-3xl leading-none text-fg sm:text-4xl">Broad Street Brawl</h1>
        </div>
        <p className="text-right text-sm text-muted">
          Best
          <span className="mt-1 block font-display text-2xl text-fg">{hud.best}</span>
        </p>
      </header>

      <div className="relative min-h-72 flex-1 bg-bg">
        <canvas ref={canvasRef} className="absolute inset-0 h-full w-full touch-none" />

        {phase === "play" && (
          <div className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-3 sm:p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-fg">{hud.name}</p>
                <div className="mt-1 h-3 w-full max-w-xs overflow-hidden rounded-full bg-surface">
                  <div className="h-full bg-primary" style={{ width: `${hpPct}%` }} />
                </div>
                <div className="mt-1 h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-surface">
                  <div className="h-full bg-accent" style={{ width: `${hud.special}%` }} />
                </div>
              </div>
              <div className="text-right">
                <p className="font-display text-3xl leading-none text-fg">{hud.score}</p>
                <p className="text-xs text-muted">
                  Wave {hud.wave}/{hud.waves}
                  {hud.pipe ? " · pipe" : ""}
                  {hud.combo > 1 ? ` · x${hud.combo}` : ""}
                </p>
              </div>
            </div>
            {hud.banner ? (
              <p className="font-display text-2xl text-accent drop-shadow-sm">{hud.banner}</p>
            ) : null}
          </div>
        )}

        {phase === "title" && (
          <div className="pointer-events-none absolute inset-0 overflow-y-auto p-3 sm:p-5">
            <div className="pointer-events-auto max-w-xl rounded-lg border border-border bg-surface/95 p-4">
            <p className="text-sm text-muted sm:text-base">
              Four mayors. One wet street. Walk the lane, punch the ward muscle, and spend a full meter on the scandal that made the name.
            </p>
            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {ROSTER.map((m) => {
                const on = m.id === pick;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPick(m.id)}
                    className={
                      "rounded-lg border p-3 text-left " +
                      (on ? "border-primary bg-bg" : "border-border bg-bg/40")
                    }
                  >
                    <span className="text-xs font-semibold tracking-wide text-accent uppercase">{m.years}</span>
                    <span className="mt-1 block font-display text-xl leading-none text-fg">{m.name}</span>
                    <span className="mt-2 block text-sm text-muted">{m.blurb}</span>
                    <span className="mt-2 block text-sm text-fg">
                      {m.special}
                      <span className="text-muted"> — {m.specialHint}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              className="mt-4 rounded-lg bg-primary px-5 py-3 font-display text-2xl text-fg"
              onClick={() => gameRef.current?.start(pick)}
            >
              Take the street as {mayor.name.split(" ").slice(-1)}
            </button>
            <p className="mt-3 text-sm text-muted">
              Move with A D or arrows. W and S change lane. J or Space punches. L spends the meter.
            </p>
            </div>
          </div>
        )}

        {(phase === "win" || phase === "lose") && (
          <div className="absolute inset-0 flex items-center justify-center bg-bg/75 p-4">
            <div className="w-full max-w-md rounded-lg border border-border bg-surface p-6 text-center">
              <p className="font-display text-4xl text-fg">{phase === "win" ? "Ward cleared" : "Down on the sidewalk"}</p>
              <p className="mt-2 text-muted">Score {hud.score}</p>
              <button
                type="button"
                className="mt-5 rounded-lg bg-primary px-5 py-3 font-display text-2xl text-fg"
                onClick={() => gameRef.current?.start(pick)}
              >
                Run it back
              </button>
              <button
                type="button"
                className="mt-3 block w-full text-sm text-muted"
                onClick={() => {
                  gameRef.current?.toTitle();
                  setPhase("title");
                }}
              >
                Pick another mayor
              </button>
            </div>
          </div>
        )}
      </div>

      {phase === "play" && (
        <div className="grid grid-cols-[1fr_auto] gap-3 border-t border-border bg-surface p-3 sm:hidden">
          <div className="grid grid-cols-3 gap-2">
            <span />
            <Touch label="Up" code="KeyW" onHold={hold} />
            <span />
            <Touch label="Left" code="KeyA" onHold={hold} />
            <Touch label="Down" code="KeyS" onHold={hold} />
            <Touch label="Right" code="KeyD" onHold={hold} />
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              className="h-14 rounded-lg bg-primary px-4 font-display text-xl text-fg"
              onPointerDown={(e) => {
                e.preventDefault();
                gameRef.current?.pressAttack();
              }}
            >
              Punch
            </button>
            <button
              type="button"
              className="h-14 rounded-lg bg-accent px-4 font-display text-xl text-bg"
              onPointerDown={(e) => {
                e.preventDefault();
                gameRef.current?.pressSpecial();
              }}
            >
              Meter
            </button>
          </div>
        </div>
      )}
    </main>
  );
}

function Touch({
  label,
  code,
  onHold,
}: {
  label: string;
  code: string;
  onHold: (code: string, down: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="h-14 rounded-lg border border-border bg-bg font-semibold text-fg"
      onPointerDown={(e) => {
        e.preventDefault();
        onHold(code, true);
      }}
      onPointerUp={() => onHold(code, false)}
      onPointerCancel={() => onHold(code, false)}
      onPointerLeave={() => onHold(code, false)}
    >
      {label}
    </button>
  );
}
