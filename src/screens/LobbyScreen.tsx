import { motion } from "motion/react";
import { Logos } from "../components/Header";
import { useFullscreen } from "../lib/keys";
import { useNow } from "../lib/ticker";
import { DEFAULT_TITLE, useLottery } from "../store/lottery";

/** Milliseconds until today's "HH:MM"; null when unset or already passed. */
function untilStart(startTime: string, now: number): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(startTime);
  if (!m) return null;
  const target = new Date(now);
  target.setHours(Number(m[1]), Number(m[2]), 0, 0);
  const left = target.getTime() - now;
  return left > 0 ? left : null;
}

function countdown(ms: number): string {
  const sec = Math.ceil(ms / 1000);
  const h = Math.floor(sec / 3600);
  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, "0");
  const ss = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

/** The landing page the audience sees while everyone is still arriving. */
export function LobbyScreen() {
  const eventTitle = useLottery((s) => s.eventTitle);
  const showTitle = useLottery((s) => s.showTitle);
  const hasLogo = useLottery((s) => s.logos.some(Boolean));
  const startTime = useLottery((s) => s.startTime);
  const teams = useLottery((s) => s.teams.filter((t) => t.name.trim()).length);
  const now = useNow();
  const fullscreen = useFullscreen();
  const left = untilStart(startTime, now);

  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      {hasLogo && (
        <div className="mb-12 flex items-center gap-6">
          <Logos className="h-24 max-w-80 object-contain" crossClassName="text-5xl text-ink-soft" />
        </div>
      )}

      {eventTitle && <p className="text-[clamp(1.5rem,3vw,2.5rem)] text-ink-soft">{eventTitle}</p>}
      <h1 className="text-[clamp(4rem,11vw,10rem)] leading-none font-extrabold text-balance">{showTitle || DEFAULT_TITLE}</h1>

      <div className="mt-10 flex items-center gap-4 rounded-full bg-accent-soft px-8 py-4">
        <span className="flex gap-2" aria-hidden>
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              className="size-3 rounded-full bg-accent"
              animate={{ opacity: [0.25, 1, 0.25] }}
              transition={{ duration: 1.4, repeat: Infinity, delay: i * 0.25 }}
            />
          ))}
        </span>
        <p className="text-[clamp(1.5rem,3vw,2.5rem)] font-extrabold">
          {left === null ? "Gleich geht's los" : <>Los geht's in <span className="tabular-nums">{countdown(left)}</span></>}
        </p>
      </div>

      {teams > 0 && <p className="mt-8 text-2xl text-ink-soft">{teams} Teams. Das Los entscheidet, wer wann pitcht.</p>}

      {!fullscreen && (
        <p className="absolute bottom-6 text-sm text-ink-soft">
          F für Vollbild · Pfeil rechts startet · P öffnet das schwebende Timer-Fenster
        </p>
      )}
    </div>
  );
}
