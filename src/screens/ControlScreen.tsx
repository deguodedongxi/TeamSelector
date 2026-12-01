import type { ReactNode } from "react";
import { Button } from "../components/Button";
import { openStage } from "../components/Header";
import { LineupBoard } from "../components/LineupBoard";
import { TimerDisplay } from "../components/Timer";
import { cn } from "../lib/cn";
import { nextStep, nowLabel, runNext, useLineup } from "../lib/flow";
import { useStageStatus } from "../lib/sync";
import { useNow } from "../lib/ticker";
import { useLottery } from "../store/lottery";

function Card({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-modal border border-line bg-surface/90 p-6 shadow-1 backdrop-blur", className)}>
      <h2 className="mb-3 text-sm font-bold text-ink-soft">{title}</h2>
      {children}
    </section>
  );
}

function Check({ ok, label, hint, action }: { ok: boolean | null; label: string; hint?: string; action?: ReactNode }) {
  return (
    <li className="flex items-center gap-3">
      <span
        aria-hidden
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-sm font-extrabold text-white",
          ok === null ? "bg-grey-40" : ok ? "bg-success" : "bg-error",
        )}
      >
        {ok === null ? "–" : ok ? "✓" : "!"}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-bold">{label}</span>
        {hint && <span className="block text-sm text-ink-soft">{hint}</span>}
      </span>
      {action}
    </li>
  );
}

interface ControlScreenProps {
  floatingOpen: boolean;
  onFloating: () => void;
}

/** The operator's window: drives the show, the audience never sees it. */
export function ControlScreen({ floatingOpen, onFloating }: ControlScreenProps) {
  const s = useLottery();
  const stage = useStageStatus();
  const now = useNow();
  const lineup = useLineup();
  const step = nextStep(s);

  const done = s.phase === "show" && s.current >= s.order.length;
  const timerOn = s.onStage && s.timer.totalMs > 0;
  // A draw normally ends by itself on the stage. Offer a way out if it can't.
  // The marble race alone runs 20 s, so wait clearly longer than that.
  const drawStuck = s.drawing && (!stage || now - s.drawing.seq > 30_000);
  const hasVideo = s.video.kind !== "none";
  const floating = floatingOpen || Boolean(stage?.floating);

  const restart = () => {
    if (window.confirm("Neu auslosen? Die bisherige Reihenfolge wird verworfen.")) s.beginDraw();
  };

  return (
    <div className="mx-auto grid w-full max-w-7xl flex-1 content-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="flex flex-col gap-6">
        <Card title="Jetzt auf der Bühne">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <p className="text-display-xl font-extrabold">{nowLabel(s)}</p>
            <p className="text-display-md font-extrabold text-ink-soft tabular-nums">
              {new Date(now).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {done ? (
              <>
                <Button className="px-10 py-4 text-xl font-bold" onClick={restart}>
                  Neu auslosen
                </Button>
                <Button variant="secondary" onClick={() => (window.location.hash = "#/auswertung")}>
                  Zur Auswertung
                </Button>
                <Button variant="secondary" onClick={s.backToSetup}>
                  Zurück zum Setup
                </Button>
              </>
            ) : (
              <Button className="px-10 py-4 text-xl font-bold" disabled={!step.run} onClick={runNext}>
                {step.label}
              </Button>
            )}
            {hasVideo && !s.videoOpen && (
              <Button
                variant="secondary"
                disabled={Boolean(s.drawing)}
                title={s.drawing ? "Geht wieder, sobald die Ziehung fertig ist" : undefined}
                onClick={s.openVideo}
              >
                Video zeigen
              </Button>
            )}
            {s.phase === "ranking" && (
              <>
                <Button variant="secondary" onClick={() => (window.location.hash = "#/auswertung")}>
                  Auswertung öffnen
                </Button>
                <Button variant="ghost" onClick={s.hideRanking}>
                  Ranking beenden
                </Button>
              </>
            )}
            {drawStuck && (
              <Button variant="secondary" onClick={s.reveal}>
                Ziehung überspringen
              </Button>
            )}
          </div>
          {!done && (
            <p className="mt-3 text-sm text-ink-soft">
              Leertaste, Pfeil rechts oder Klicker · T für den Timer · funktioniert auch im Bühnenfenster
            </p>
          )}
          {!stage && (
            <p className="mt-3 font-bold text-error">
              Kein Bühnenfenster offen. Animationen, Video und Ton laufen nur dort.
            </p>
          )}
        </Card>

        {s.videoOpen && (
          <Card title="Video läuft auf der Bühne">
            <div className="flex flex-wrap gap-3">
              <Button variant="secondary" onClick={() => s.sendVideo("pause")}>
                Pause
              </Button>
              <Button variant="secondary" onClick={() => s.sendVideo("play")}>
                Abspielen
              </Button>
              <Button variant="secondary" onClick={() => s.sendVideo("restart")}>
                Von vorn
              </Button>
            </div>
            <p className="mt-3 text-sm text-ink-soft">Danach zeigt die Bühne wieder, was vorher dort war.</p>
            {stage?.videoMuted && (
              <p className="mt-3 font-bold text-error">
                Das Video läuft ohne Ton. Klick einmal ins Bühnenfenster und starte es von vorn.
              </p>
            )}
          </Card>
        )}

        {timerOn && (
          <Card title="Timer">
            <TimerDisplay size="md" className="max-w-md" />
            <div className="mt-4 flex flex-wrap gap-3">
              <Button onClick={s.timerToggle} title="Taste T">
                {s.timer.status === "running" ? "Pause" : s.timer.status === "paused" ? "Weiter" : "Timer starten"}
              </Button>
              <Button variant="secondary" onClick={() => s.timerAdjust(-30_000)}>
                −30 s
              </Button>
              <Button variant="secondary" onClick={() => s.timerAdjust(30_000)}>
                +30 s
              </Button>
              <Button variant="ghost" onClick={s.timerReset}>
                Zurücksetzen
              </Button>
            </div>
          </Card>
        )}

        <Card title="Checkliste vor dem Start">
          <ul className="flex flex-col gap-3">
            <Check
              ok={Boolean(stage)}
              label="Bühnenfenster"
              hint={stage ? "Verbunden. Zieh es auf den Beamer." : "Öffnen und auf den Beamer ziehen."}
              action={
                !stage && (
                  <Button variant="secondary" className="px-4 py-2" onClick={openStage}>
                    Öffnen
                  </Button>
                )
              }
            />
            <Check
              ok={stage ? stage.fullscreen : null}
              label="Vollbild"
              hint={stage?.fullscreen ? undefined : "Im Bühnenfenster F drücken."}
            />
            <Check
              ok={stage ? stage.audio : null}
              label="Ton freigeschaltet"
              hint={stage?.audio ? undefined : "Einmal ins Bühnenfenster klicken, sonst bleibt das Video stumm."}
            />
            <Check
              ok={s.video.kind === "none" ? null : stage ? stage.videoReady : null}
              label="Video"
              hint={
                s.video.kind === "none"
                  ? "Kein Video eingestellt."
                  : `${s.video.kind === "file" ? s.video.name : "Link, braucht Internet."} Startet nur über „Video zeigen“.`
              }
            />
            <Check
              ok={s.pitchSeconds > 0 ? floating : null}
              label="Schwebendes Timer-Fenster"
              hint="Bleibt sichtbar, wenn ein Team seine eigene Website zeigt. Auf den Beamer ziehen."
              action={
                <Button variant="secondary" className="px-4 py-2" onClick={onFloating}>
                  {floatingOpen ? "Schließen" : "Öffnen"}
                </Button>
              }
            />
          </ul>
        </Card>
      </div>

      {s.phase === "show" ? (
        <LineupBoard
          slots={lineup.slots}
          activeIndex={lineup.activeIndex}
          doneBefore={lineup.doneBefore}
          activeLabel={lineup.activeLabel}
        />
      ) : (
        <Card title="Ablauf" className="self-start">
          <ol className="flex flex-col gap-2">
            {[
              ["lobby", "Lobby"],
              ["show", s.mode === "all" ? "Auslosung, dann alle Pitches" : "Ziehen und pitchen im Wechsel"],
            ].map(([phase, label], i) => (
              <li
                key={phase}
                className={cn(
                  "flex items-center gap-3 rounded-card border px-3 py-2",
                  s.phase === phase ? "border-accent bg-accent-soft font-bold" : "border-line text-ink-soft",
                )}
              >
                <span className="w-5 text-right font-extrabold tabular-nums">{i + 1}</span>
                {label}
              </li>
            ))}
          </ol>
          <p className="mt-4 text-sm text-ink-soft">
            {s.teams.length} Teams · Pitch {Math.round(s.pitchSeconds / 6) / 10} min
          </p>
        </Card>
      )}
    </div>
  );
}
