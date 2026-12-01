import { useEffect, useRef } from "react";
import { motion } from "motion/react";
import { cn } from "../lib/cn";
import { TeamAvatar } from "./TeamAvatar";

export interface LineupEntry {
  id: string;
  name: string;
  color: string;
}

interface LineupBoardProps {
  /** Entries in running order; `null` = not drawn yet. */
  slots: (LineupEntry | null)[];
  activeIndex: number;
  doneBefore: number;
  /** Tag on the highlighted row: "jetzt" while presenting, "neu" while drawing. */
  activeLabel: string;
}

export function LineupBoard({ slots, activeIndex, doneBefore, activeLabel }: LineupBoardProps) {
  const activeRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [activeIndex]);

  return (
    <aside className="flex min-h-0 flex-col rounded-modal border border-line bg-surface/90 p-5 shadow-1 backdrop-blur">
      <h2 className="mb-4 text-display-sm font-extrabold">Reihenfolge</h2>
      <ol className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {slots.map((entry, i) => {
          const active = i === activeIndex;
          const done = i < doneBefore;
          return (
            <li
              key={i}
              ref={active ? activeRef : undefined}
              className={cn(
                "flex items-center gap-3 rounded-card border px-3 py-2 transition duration-200 ease-standard",
                entry ? "border-line" : "border-dashed border-line",
                active && "border-accent bg-accent-soft shadow-0",
                done && "opacity-50",
              )}
            >
              <span className={cn("w-6 text-right font-extrabold tabular-nums", active ? "text-accent" : "text-ink-soft")}>
                {i + 1}
              </span>
              {entry ? (
                <motion.div
                  initial={{ opacity: 0, x: -40, scale: 0.8 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 18 }}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <TeamAvatar name={entry.name} color={entry.color} className="text-[2rem]" />
                  <span className={cn("min-w-0 flex-1 truncate font-bold", done && "line-through")}>{entry.name}</span>
                  {done && <span className="text-sm text-ink-soft">fertig</span>}
                  {active && <span className="text-sm font-bold text-accent">{activeLabel}</span>}
                </motion.div>
              ) : (
                <span className="flex-1 py-1 text-ink-soft">noch offen</span>
              )}
            </li>
          );
        })}
      </ol>
    </aside>
  );
}
