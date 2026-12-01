import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, type TargetAndTransition } from "motion/react";
import confetti from "canvas-confetti";
import { TeamAvatar } from "../components/TeamAvatar";
import { cn } from "../lib/cn";
import { teamColor } from "../lib/palette";
import { formatPoints, rankTeams, sheetTeams, totalMax, type RankRow } from "../lib/scoring";
import { fanfare, roll, tick } from "../lib/sound";
import { useLottery } from "../store/lottery";

/** How long the suspense lasts before the name shows, by position (0 = winner). */
const SUSPENSE_MS = (i: number) => (i === 0 ? 3200 : i === 1 ? 2400 : i === 2 ? 1900 : 1200);
/** How long the revealed card stays in the spotlight before it takes its place. */
const HOLD_MS = (i: number) => (i === 0 ? 6500 : i <= 2 ? 2600 : 1700);

type Step = "suspense" | "reveal";

const reduceMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function shoot(colors: string[], power = 1) {
  if (reduceMotion()) return;
  const base = { colors, disableForReducedMotion: true, ticks: 260, scalar: 1.2 };
  void confetti({ ...base, particleCount: Math.round(80 * power), spread: 90, startVelocity: 50 * power, origin: { x: 0.5, y: 0.45 } });
  void confetti({ ...base, particleCount: Math.round(50 * power), angle: 60, spread: 65, origin: { x: 0, y: 0.8 } });
  void confetti({ ...base, particleCount: Math.round(50 * power), angle: 120, spread: 65, origin: { x: 1, y: 0.8 } });
}

/** Counts from 0 up to the score. */
function CountUp({ value, ms = 900 }: { value: number; ms?: number }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      setShown(value * (1 - (1 - t) ** 3));
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return <>{formatPoints(Math.round(shown * 100) / 100)}</>;
}

/** Light rays turning behind a card. */
function Rays({ color, className }: { color: string; className?: string }) {
  return (
    <motion.div
      aria-hidden
      className={cn("pointer-events-none absolute rounded-full", className)}
      style={{
        background: `repeating-conic-gradient(from 0deg, ${color}55 0deg 9deg, transparent 9deg 24deg)`,
        maskImage: "radial-gradient(circle, black 30%, transparent 70%)",
        WebkitMaskImage: "radial-gradient(circle, black 30%, transparent 70%)",
      }}
      initial={{ opacity: 0, scale: 0.6, rotate: 0 }}
      animate={{ opacity: 1, scale: 1, rotate: 360 }}
      transition={{ opacity: { duration: 0.5 }, scale: { duration: 0.6 }, rotate: { duration: 24, repeat: Infinity, ease: "linear" } }}
    />
  );
}

interface CardProps {
  row: RankRow;
  index: number;
  color: string;
  maxTotal: number;
}

/** Where the spotlight card flies when it leaves: towards the team's spot. */
function flyTo(index: number): TargetAndTransition {
  const to = index === 1 ? { x: "-24vw", y: "22vh" } : index === 2 ? { x: "6vw", y: "26vh" } : { x: "30vw", y: "0vh" };
  return { ...to, scale: 0.3, opacity: 0, transition: { duration: 0.55, ease: [0.5, 0, 0.75, 0] } };
}

/** The team in the spotlight: first only the place, then the name pops up. */
function Spotlight({ row, index, color, maxTotal, step }: CardProps & { step: Step }) {
  const podium = index <= 2;
  return (
    <motion.div className="absolute inset-0 z-20 flex items-center justify-center" exit={{ opacity: 1 }}>
      <motion.div
        aria-hidden
        className="absolute inset-0 rounded-modal bg-grey-100/35"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0, transition: { duration: 0.5 } }}
      />
      {step === "reveal" && podium && <Rays color={color} className="size-[min(90vh,90vw)]" />}
      {step === "suspense" ? (
        <motion.div
          key="suspense"
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.15 } }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
          className="relative flex flex-col items-center rounded-modal border border-line bg-surface px-[6vw] py-[5vh] text-center shadow-5"
        >
          <p className="text-[clamp(1.25rem,3vh,2rem)] font-bold text-ink-soft">Platz</p>
          <p className="text-[clamp(5rem,20vh,14rem)] leading-none font-extrabold text-accent tabular-nums">{row.place}</p>
          <motion.p
            className="mt-[2vh] text-[clamp(2rem,7vh,5rem)] leading-none font-extrabold text-ink-soft"
            animate={{ scale: [1, 1.15, 1], opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 0.6, repeat: Infinity }}
          >
            ?
          </motion.p>
        </motion.div>
      ) : (
        <motion.div
          key="reveal"
          initial={{ opacity: 0, scale: 0.3, rotate: -6 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={flyTo(index)}
          transition={{ type: "spring", stiffness: 240, damping: 15 }}
          className="relative flex max-w-[80vw] flex-col items-center rounded-modal border-4 bg-surface px-[5vw] py-[4vh] text-center shadow-5"
          style={{ borderColor: color }}
        >
          <p className="rounded-full bg-accent-soft px-5 py-1 text-[clamp(1rem,2.6vh,1.75rem)] font-bold">Platz {row.place}</p>
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.1, type: "spring", stiffness: 300, damping: 14 }}>
            <TeamAvatar name={row.team.name} color={color} className="mt-[2.5vh] text-[clamp(4rem,13vh,9rem)]" />
          </motion.div>
          <h2 className="mt-[2vh] text-[clamp(2.5rem,9vh,6.5rem)] leading-[1.05] font-extrabold break-words text-balance">{row.team.name}</h2>
          <p className="mt-[1.5vh] text-[clamp(1.5rem,5vh,3.5rem)] font-extrabold tabular-nums" style={{ color }}>
            <CountUp value={row.score} />
            <span className="ml-2 text-[0.5em] font-bold text-ink-soft">von {maxTotal} Punkten</span>
          </p>
        </motion.div>
      )}
    </motion.div>
  );
}

/** Full-stage moment for the winner. */
function WinnerTakeover({ row, maxTotal }: { row: RankRow; maxTotal: number }) {
  return (
    <motion.div
      className="absolute inset-0 z-30 flex items-center justify-center overflow-hidden rounded-modal"
      style={{ background: "radial-gradient(circle at 50% 45%, color-mix(in srgb, var(--accent) 75%, white) 0%, var(--accent) 45%, color-mix(in srgb, var(--accent) 55%, black) 100%)" }}
      initial={{ opacity: 0, scale: 1.05 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Rays color="#ffffff" className="size-[160vmax]" />
      <motion.div
        className="relative flex flex-col items-center px-[5vw] text-center text-white"
        initial={{ scale: 0.2, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 12, delay: 0.15 }}
      >
        <motion.p
          className="text-[clamp(1.5rem,4vh,3rem)] font-extrabold tracking-wide"
          animate={{ scale: [1, 1.08, 1] }}
          transition={{ duration: 1.2, repeat: Infinity }}
        >
          Platz 1
        </motion.p>
        <h2 className="mt-[2vh] text-[clamp(3.5rem,14vh,10rem)] leading-[1] font-extrabold break-words text-balance drop-shadow-[0_6px_24px_rgba(0,0,0,0.35)]">
          {row.team.name}
        </h2>
        <p className="mt-[3vh] text-[clamp(1.75rem,6vh,4rem)] font-extrabold tabular-nums">
          <CountUp value={row.score} ms={1400} />
          <span className="ml-2 text-[0.5em] font-bold opacity-80">von {maxTotal} Punkten</span>
        </p>
        <p className="mt-[3vh] text-[clamp(1.25rem,3.5vh,2.5rem)] font-bold opacity-90">Herzlichen Glückwunsch!</p>
      </motion.div>
    </motion.div>
  );
}

/** A team on its pedestal (top three). */
function Pedestal({ row, index, color, settled, active }: { row?: RankRow; index: number; color: string; settled: boolean; active: boolean }) {
  const height = index === 0 ? "62%" : index === 1 ? "46%" : "34%";
  const winner = index === 0;
  const placed = Boolean(row) && settled && !active;
  return (
    <div className="flex h-full min-w-0 flex-1 flex-col justify-end">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-end pb-[1.5vh]">
        {row && placed ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.4, y: -40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.3 }}
            className="flex max-w-full flex-col items-center text-center"
          >
            <TeamAvatar name={row.team.name} color={color} className={winner ? "text-[clamp(3rem,10vh,7rem)]" : "text-[clamp(2.25rem,7vh,5rem)]"} />
            <p
              className={cn("mt-[1vh] max-w-full px-2 leading-tight font-extrabold break-words text-balance", winner && "text-accent")}
              style={{ fontSize: winner ? "clamp(1.5rem, 4.5vh, 3.25rem)" : "clamp(1.1rem, 3.2vh, 2.25rem)" }}
            >
              {row.team.name}
            </p>
            <p className="font-bold text-ink-soft tabular-nums" style={{ fontSize: "clamp(0.9rem, 2.4vh, 1.6rem)" }}>
              {formatPoints(row.score)} Punkte
            </p>
          </motion.div>
        ) : (
          <p className="font-extrabold text-ink-soft/40" style={{ fontSize: "clamp(2rem, 7vh, 5rem)" }}>
            ?
          </p>
        )}
      </div>
      <div
        className={cn(
          "flex items-start justify-center rounded-t-modal border-x border-t pt-[1.5vh] font-extrabold tabular-nums transition-shadow duration-[600ms]",
          winner ? "border-accent bg-accent text-white" : "border-line bg-surface text-ink",
          placed && winner && "shadow-[0_0_60px_rgba(226,0,116,0.55)]",
        )}
        style={{ height, fontSize: "clamp(2rem, 8vh, 6rem)" }}
      >
        {row?.place ?? index + 1}
      </div>
    </div>
  );
}

/**
 * The final ranking on the projector. Each place first appears as a big
 * "Platz X ?" with a drum roll, then the team pops up and flies to its spot:
 * places from 4 on into the list on the right, the top three onto the podium.
 * The winner gets the whole stage.
 */
export function RankingStage() {
  const jury = useLottery((s) => s.jury);
  const shown = useLottery((s) => s.rankShown);
  const maxPoints = useLottery((s) => s.maxPoints);
  const juryCount = useLottery((s) => s.juryCount);
  const accent = useLottery((s) => s.accent);
  const eventTitle = useLottery((s) => s.eventTitle);

  const all = useMemo(() => sheetTeams(jury), [jury]);
  const rows = useMemo(() => rankTeams(all, jury).rows, [all, jury]);
  const colors = useMemo(() => new Map(all.map((t, i) => [t.id, teamColor(i, accent)])), [all, accent]);
  const n = rows.length;
  const maxTotal = totalMax(juryCount, maxPoints);
  const colorOf = (r?: RankRow) => (r ? (colors.get(r.team.id) ?? accent) : accent);

  // The reveal currently playing: index into rows (0 = winner) and its step.
  const [active, setActive] = useState<{ index: number; step: Step } | null>(null);
  const prev = useRef(shown);
  const timers = useRef<number[]>([]);
  const stopRoll = useRef<() => void>(() => {});

  useEffect(() => {
    const clear = () => {
      timers.current.forEach((t) => window.clearTimeout(t));
      timers.current = [];
      stopRoll.current();
    };
    const before = prev.current;
    prev.current = shown;
    clear();
    // Only a single step forward plays the show; "Alle zeigen", "Von vorn" or
    // a reload just show the result. A click during a reveal skips ahead.
    if (shown !== before + 1 || shown > n) {
      setActive(null);
      return clear;
    }
    const index = n - shown;
    const color = colorOf(rows[index]);
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, ms));
    setActive({ index, step: "suspense" });
    stopRoll.current = roll(SUSPENSE_MS(index) / 1000);
    at(SUSPENSE_MS(index), () => {
      stopRoll.current();
      setActive({ index, step: "reveal" });
      if (index === 0) {
        fanfare();
        shoot([accent, "#FFFFFF", "#FFB800", accent], 1.4);
        at(700, () => shoot([accent, "#FFFFFF", "#FFB800"], 1));
        at(1500, () => shoot([accent, "#FFFFFF", accent], 1.2));
        at(3000, () => shoot([accent, "#FFFFFF", "#FFB800"], 0.8));
      } else if (index <= 2) {
        tick(1100);
        at(120, () => tick(1500));
        shoot([color, "#FFFFFF", accent], 0.7);
      } else {
        tick(1000);
      }
    });
    at(SUSPENSE_MS(index) + HOLD_MS(index), () => setActive(null));
    return clear;
    // rows and colours don't change while the ranking is on stage
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown]);

  /** Index from which teams are revealed and already at their spot. */
  const settledFrom = n - shown + (active ? 1 : 0);
  const isSettled = (i: number) => i >= settledFrom;
  const list = rows.slice(3);
  const activeRow = active ? rows[active.index] : undefined;

  return (
    <div className="relative flex min-h-0 flex-1 gap-[2vw]">
      {/* Podium for the top three */}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <div className="text-center">
          {eventTitle && <p className="text-[clamp(1rem,2.4vh,1.5rem)] text-ink-soft">{eventTitle}</p>}
          <h1 className="text-[clamp(2rem,6vh,4.5rem)] leading-tight font-extrabold">Das Ergebnis</h1>
          {shown === 0 && <p className="mt-[1vh] text-[clamp(1rem,2.8vh,1.75rem)] text-ink-soft">Wir decken die Plätze von hinten auf.</p>}
        </div>
        <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 items-stretch gap-[1.5vw] pt-[2vh]">
          {[1, 0, 2].map((i) =>
            i < n ? (
              <Pedestal key={i} row={rows[i]} index={i} color={colorOf(rows[i])} settled={isSettled(i)} active={active?.index === i} />
            ) : (
              <div key={i} className="flex-1" />
            ),
          )}
        </div>
      </div>

      {/* Places 4 and below */}
      {list.length > 0 && (
        <ol className="flex min-h-0 w-[32%] max-w-[34rem] flex-col justify-center gap-[0.8vh]">
          {list.map((r, k) => {
            const i = k + 3;
            const visible = isSettled(i) && active?.index !== i;
            const text = { fontSize: "clamp(0.9rem, 2.6vh, 1.6rem)" };
            return (
              <li key={r.team.id} className="flex min-h-0 flex-1" style={{ maxHeight: "9vh" }}>
                {visible ? (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.6, x: -40 }}
                    animate={{ opacity: 1, scale: 1, x: 0 }}
                    transition={{ type: "spring", stiffness: 280, damping: 18, delay: 0.3 }}
                    className="flex w-full items-center gap-[0.8vw] rounded-card border border-line bg-surface px-[0.9vw] shadow-1"
                  >
                    <span className="w-[2.2em] shrink-0 text-center font-extrabold tabular-nums" style={text}>
                      {r.place}
                    </span>
                    <TeamAvatar name={r.team.name} color={colorOf(r)} className="text-[clamp(1.25rem,4vh,2.5rem)]" />
                    <span className="min-w-0 flex-1 truncate font-bold" style={text}>
                      {r.team.name}
                    </span>
                    <span className="shrink-0 font-extrabold text-ink-soft tabular-nums" style={{ fontSize: "clamp(0.85rem, 2.3vh, 1.4rem)" }}>
                      {formatPoints(r.score)}
                    </span>
                  </motion.div>
                ) : (
                  <div className="flex w-full items-center gap-[0.8vw] rounded-card border border-dashed border-line px-[0.9vw] opacity-60">
                    <span className="w-[2.2em] shrink-0 text-center font-extrabold text-ink-soft tabular-nums" style={text}>
                      {r.place}
                    </span>
                    <span className="font-bold text-ink-soft" style={text}>
                      ?
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      <AnimatePresence>
        {active && activeRow && (active.index !== 0 || active.step === "suspense") && (
          <Spotlight key={`spot-${active.index}`} row={activeRow} index={active.index} color={colorOf(activeRow)} maxTotal={maxTotal} step={active.step} />
        )}
        {active && activeRow && active.index === 0 && active.step === "reveal" && <WinnerTakeover key="winner" row={activeRow} maxTotal={maxTotal} />}
      </AnimatePresence>
    </div>
  );
}
