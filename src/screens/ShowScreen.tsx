import { useCallback, useEffect, useRef } from "react";
import { AnimatePresence, motion } from "motion/react";
import { useLottery } from "../store/lottery";
import { useLineup } from "../lib/flow";
import { fanfare } from "../lib/sound";
import { burst } from "../stage/confetti";
import { RaceStage } from "../stage/race/RaceStage";
import { LineupBoard } from "../components/LineupBoard";
import { RevealCard } from "../components/RevealCard";
import { TeamAvatar } from "../components/TeamAvatar";
import { TimerDisplay } from "../components/Timer";

const AUTO_NEXT_MS = 2600;

/**
 * Draw and pitches as the audience sees them. It has no controls of its own:
 * every step comes from the store, driven by the control window or the keyboard.
 */
export function ShowScreen() {
  const order = useLottery((s) => s.order);
  const revealed = useLottery((s) => s.revealed);
  const current = useLottery((s) => s.current);
  const mode = useLottery((s) => s.mode);
  const dark = useLottery((s) => s.dark);
  const drawing = useLottery((s) => s.drawing);
  const onStage = useLottery((s) => s.onStage);
  const { at, remaining, slots, activeIndex, doneBefore, activeLabel, done, lastReveal } = useLineup();

  const n = order.length;
  const presenting = onStage && !done;
  const cardOpen = !drawing && revealed > 0;
  const autoTimer = useRef(0);

  const onDrawDone = useCallback(() => {
    const before = useLottery.getState();
    if (!before.drawing) return;
    before.reveal();
    fanfare();
    const s = useLottery.getState();
    burst([s.accent, "#FFFFFF", "#FF8A1F"]);
    // "Alle vorab" keeps drawing by itself until the order is complete.
    if (s.mode === "all" && s.revealed < s.order.length) {
      window.clearTimeout(autoTimer.current);
      autoTimer.current = window.setTimeout(() => useLottery.getState().startDraw(), AUTO_NEXT_MS);
    }
  }, []);

  useEffect(() => () => window.clearTimeout(autoTimer.current), []);

  // After a double reveal (two teams left) the card shows the winner; the
  // last place is named underneath.
  const shown = presenting ? current : revealed - lastReveal;
  const cardTeam = at(shown);
  const cardPlace = shown + 1;
  const lastPlace = !presenting && lastReveal === 2 ? at(revealed - 1) : undefined;
  const upNext = presenting && mode === "all" ? at(current + 1) : undefined;

  return (
    <div className="grid min-h-0 flex-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[minmax(0,1fr)]">
      <section className="relative flex min-h-[22rem] flex-col items-center justify-center">
        {done ? (
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex max-w-2xl flex-col items-center rounded-modal border border-line bg-surface px-10 py-12 text-center shadow-3"
          >
            <h1 className="text-display-2xl font-extrabold">Das war's</h1>
            <p className="mt-3 text-xl text-ink-soft">Alle {n} Teams haben präsentiert. Danke an alle.</p>
          </motion.div>
        ) : presenting && cardTeam ? (
          <RevealCard key={cardTeam.id} name={cardTeam.name} color={cardTeam.color} place={cardPlace} total={n}>
            <TimerDisplay />
            {upNext && (
              <p className="mt-8 flex items-center gap-3 text-lg text-ink-soft">
                Danach
                <TeamAvatar name={upNext.name} color={upNext.color} className="text-[2rem]" />
                <span className="font-bold text-ink">{upNext.name}</span>
              </p>
            )}
          </RevealCard>
        ) : (
          <>
            <div
              className={
                "flex h-full max-h-full w-full items-center justify-center transition duration-[600ms] ease-standard " +
                (cardOpen ? "scale-95 opacity-25" : "")
              }
            >
              <RaceStage teams={remaining} total={n} draw={drawing} onDone={onDrawDone} dark={dark} />
            </div>
            <AnimatePresence>
              {cardOpen && cardTeam && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <RevealCard key={cardTeam.id} name={cardTeam.name} color={cardTeam.color} place={cardPlace} total={n}>
                    {lastPlace && (
                      <p className="mt-8 flex flex-wrap items-center justify-center gap-3 text-xl text-ink-soft">
                        Damit hat Startplatz {n}
                        <TeamAvatar name={lastPlace.name} color={lastPlace.color} className="text-[2.25rem]" />
                        <span className="font-bold text-ink">{lastPlace.name}</span>
                      </p>
                    )}
                  </RevealCard>
                </div>
              )}
            </AnimatePresence>
          </>
        )}
      </section>

      <LineupBoard slots={slots} activeIndex={activeIndex} doneBefore={doneBefore} activeLabel={activeLabel} />
    </div>
  );
}
