import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { initials, lighten, readableOn, teamPalette } from "../../lib/palette";
import { shuffle } from "../../lib/shuffle";
import { loadClip, playClip, tick, warmUpAudio } from "../../lib/sound";
import { useLottery } from "../../store/lottery";
import type { StageProps, StageTeam } from "../types";
import { useFitBox } from "../useFitBox";
import {
  BOOSTERS,
  BUMPERS,
  COUNT_MS,
  FINISH_X,
  FLOWS,
  HOME,
  KICKERS,
  PEGS,
  RACE_AT_MS,
  REVEAL_MS,
  RaceRun,
  SHELF,
  SHUFFLE_MS,
  STEP_MS,
  TARGETS,
  VIEW,
  WALLS,
  WHEELS,
  boosterOn,
  excitement,
  leaderTrack,
  marbleRadius,
  recordBuffer,
  settle,
  wheelAngle,
  yOn,
  type Booster,
  type Race,
  type Segment,
  type Snapshot,
} from "./sim";

const T = 12;
const FLASH_STEPS = 14;
/** 20 s soundtrack, from the click until the winner pops up (public/murmelbahn.mp3). */
const SOUNDTRACK_URL = `${import.meta.env.BASE_URL}murmelbahn.mp3`;

// Decoded once per window and kept across remounts. In step mode the race
// stage is rebuilt for every draw; decoding again each time meant the music
// was not ready when the draw started, so only the first draw had sound.
let soundtrackPromise: Promise<AudioBuffer | null> | null = null;
function getSoundtrack(): Promise<AudioBuffer | null> {
  soundtrackPromise ??= loadClip(SOUNDTRACK_URL).then((buf) => {
    if (!buf) soundtrackPromise = null; // try again next time
    return buf;
  });
  return soundtrackPromise;
}
const MAX_ATTEMPTS = 120;
/** How many usable races to compare before settling on the most exciting one. */
const CANDIDATES = 8;
/** Stop searching after this long even with fewer candidates. */
const SEARCH_BUDGET_MS = 4000;

type Phase = "idle" | "shuffle" | "countdown" | "race";

interface Hop {
  fromSlot: number;
  toSlot: number;
  delay: number;
  height: number;
}

interface Marble extends StageTeam {
  stripe: boolean;
}

interface Prepared {
  race: Race;
  track: Int16Array;
  score: number;
}

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

function randomSeed(): number {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return buf[0];
}

function prepare(race: Race): Prepared {
  return { race, track: leaderTrack(race), score: excitement(race).score };
}

/** Fallback when "Weiter" comes before the background search found anything. */
function computeNow(snapshot: Snapshot, buffer: Float32Array): Prepared | null {
  for (let i = 0; i < MAX_ATTEMPTS; i++) {
    const run = new RaceRun(snapshot, randomSeed(), buffer);
    run.advance(Number.MAX_SAFE_INTEGER);
    if (run.status === "ok") return prepare(run.result());
  }
  return null;
}

function fitText(g: CanvasRenderingContext2D, text: string, max: number): string {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

export function RaceStage({ teams, draw, onDone }: StageProps) {
  const { ref: boxRef, box } = useFitBox(VIEW.w / VIEW.h);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const accent = useLottery((s) => s.accent);
  const allTeams = useLottery((s) => s.teams);
  const [count, setCount] = useState<string | null>(null);
  const [hud, setHud] = useState<{ label: string; team: StageTeam } | null>(null);

  const n = teams.length;
  const snapshot = useMemo(() => settle(n), [n]);
  const radius = marbleRadius(n);
  const teamKey = teams.map((t) => t.id).join("|");

  // The palette repeats after ~10 colours; later teams get a white stripe, like
  // billiard balls, so two marbles never look the same.
  const marbles = useMemo(() => {
    const paletteSize = teamPalette(accent).length;
    const map = new Map<string, Marble>();
    for (const t of teams) {
      const index = allTeams.findIndex((x) => x.id === t.id);
      map.set(t.id, { ...t, stripe: index >= paletteSize });
    }
    return map;
  }, [teams, allTeams, accent]);
  const marblesRef = useRef(marbles);
  marblesRef.current = marbles;

  /** Which team sits on which start slot. */
  const slots = useRef<string[]>([]);
  const phase = useRef<Phase>("idle");
  const hops = useRef(new Map<string, Hop>());
  const t0 = useRef(0);
  const current = useRef<Prepared | null>(null);
  const pending = useRef<Prepared | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  // Decode the soundtrack up front. An <audio> element needs ~0.3 s to start
  // after play(), which would put the music behind the race; a decoded buffer
  // starts at once and can be placed to the millisecond.
  const stopSoundtrack = useRef<() => void>(() => {});
  const sound = useLottery((s) => s.sound);
  useEffect(() => {
    warmUpAudio();
    void getSoundtrack();
    return () => stopSoundtrack.current();
  }, []);
  // Muting during a race (M key or the control window) stops it right away.
  useEffect(() => {
    if (!sound) stopSoundtrack.current();
  }, [sound]);

  useEffect(() => {
    slots.current = shuffle(teams.map((t) => t.id));
    phase.current = "idle";
    current.current = null;
    hops.current.clear();
    setHud(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamKey]);

  // Simulate races in the background, in small slices, and keep the most
  // exciting usable one ready, so "Weiter" starts the show without delay.
  useEffect(() => {
    pending.current = null;
    let cancelled = false;
    let timer = 0;
    const buffer = recordBuffer(n);
    const started = performance.now();
    let attempts = 1;
    let usable = 0;
    let run = new RaceRun(snapshot, randomSeed(), buffer);
    const work = () => {
      if (cancelled) return;
      const slice = performance.now();
      while (performance.now() - slice < 8) {
        run.advance(40);
        if (run.status === "running") continue;
        if (run.status === "ok") {
          usable++;
          const candidate = prepare(run.result());
          if (!pending.current || candidate.score > pending.current.score) pending.current = candidate;
        }
        const enough = usable >= CANDIDATES || (usable > 0 && performance.now() - started > SEARCH_BUDGET_MS);
        if (enough || ++attempts > MAX_ATTEMPTS) return;
        run = new RaceRun(snapshot, randomSeed(), buffer);
      }
      timer = window.setTimeout(work, 0);
    };
    timer = window.setTimeout(work, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [snapshot, n]);

  // ——— Render loop ————————————————————————————————————————————————————————
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || box.w === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(box.w * dpr);
    canvas.height = Math.round(box.h * dpr);
    const g = canvas.getContext("2d")!;
    const scale = (box.w / VIEW.w) * dpr;
    let raf = 0;

    const flashUntil = new Float32Array(TARGETS.length).fill(-1);
    let boostUntil = new Float32Array(0);
    let hitCursor = 0;
    let boostCursor = 0;
    let lastPing = 0;
    let finishRung = false;
    let hudKey = "";
    let lastRace: Prepared | null = null;
    let accentColor = accent;
    let clock = 0;

    const slotPos = (slot: number) => ({ x: snapshot[slot * 3], y: snapshot[slot * 3 + 1] });

    const glow = (color: string, blur: number) => {
      g.shadowColor = color;
      g.shadowBlur = blur;
    };
    const noGlow = () => {
      g.shadowBlur = 0;
    };

    const rail = (s: Segment) => {
      g.lineCap = "round";
      g.strokeStyle = "#4b3742";
      g.lineWidth = T + 4;
      g.beginPath();
      g.moveTo(s.x1, s.y1);
      g.lineTo(s.x2, s.y2);
      g.stroke();
      g.strokeStyle = "#cdbac3";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(s.x1, s.y1 - 2);
      g.lineTo(s.x2, s.y2 - 2);
      g.stroke();
    };

    const chevron = (x: number, y: number, dir: number, size: number) => {
      g.beginPath();
      g.moveTo(x - size * dir, y - size);
      g.lineTo(x + size * 0.5 * dir, y);
      g.lineTo(x - size * dir, y + size);
      g.stroke();
    };

    const drawBooster = (b: Booster, on: boolean) => {
      const dir = Math.sign(b.to - b.from);
      const lo = Math.min(b.from, b.to);
      const hi = Math.max(b.from, b.to);
      // Pad on the rail
      g.lineCap = "round";
      g.lineWidth = 6;
      g.strokeStyle = on ? "#ffd400" : "rgba(255,212,0,0.25)";
      if (on) glow("#ffb800", 18);
      g.beginPath();
      g.moveTo(lo, yOn(b.seg, lo) - T / 2 - 2);
      g.lineTo(hi, yOn(b.seg, hi) - T / 2 - 2);
      g.stroke();
      // Arrows above it
      g.lineWidth = 4;
      for (let k = 0; k < 3; k++) {
        const x = lo + ((hi - lo) * (k + 1)) / 4;
        g.strokeStyle = on ? "#fff3b0" : "rgba(255,212,0,0.22)";
        chevron(x, yOn(b.seg, x) - T / 2 - 22, dir, 8);
      }
      noGlow();
    };

    const drawWheel = (index: number, step: number) => {
      const WHEEL = WHEELS[index];
      // Before the race the wheels rest in their start angle, so they don't jump at "Los".
      const a = wheelAngle(index, step >= 0 ? step + 1 : 0, Math.max(1, slots.current.length));
      g.save();
      g.translate(WHEEL.x, WHEEL.y);
      // Decorative ring of lights around the wheel
      for (let k = 0; k < 16; k++) {
        const t = (k / 16) * Math.PI * 2;
        const on = (k + index * 2 + Math.floor(clock / 90) * WHEEL.dir) % 4 === 0;
        g.fillStyle = on ? "#ffffff" : "rgba(255,255,255,0.15)";
        g.beginPath();
        g.arc(Math.cos(t) * (WHEEL.r + 12), Math.sin(t) * (WHEEL.r + 12), 2.6, 0, Math.PI * 2);
        g.fill();
      }
      g.rotate(a);
      g.lineCap = "round";
      for (let i = 0; i < WHEEL.spokes; i++) {
        const t = (i / WHEEL.spokes) * Math.PI * 2;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 8;
        glow(accentColor, 8);
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.cos(t) * WHEEL.r, Math.sin(t) * WHEEL.r);
        g.stroke();
        noGlow();
        g.fillStyle = accentColor;
        g.beginPath();
        g.arc(Math.cos(t) * WHEEL.r, Math.sin(t) * WHEEL.r, 5, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = accentColor;
      g.beginPath();
      g.arc(0, 0, 13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(0, 0, 5, 0, Math.PI * 2);
      g.fill();
      g.restore();
    };

    const drawBoard = (step: number) => {
      // Cabinet
      g.fillStyle = "#1d1218";
      g.beginPath();
      g.roundRect(VIEW.x + 2, VIEW.y + 2, VIEW.w - 4, VIEW.h - 4, 30);
      g.fill();
      g.lineWidth = 5;
      g.strokeStyle = accentColor;
      g.stroke();

      // Playfield with soft light from the top
      const field = g.createRadialGradient(500, 140, 40, 500, 380, 540);
      field.addColorStop(0, "#3a2330");
      field.addColorStop(1, "#1a0f15");
      g.fillStyle = field;
      g.beginPath();
      g.roundRect(120, 20, 760, 692, 18);
      g.fill();

      g.fillStyle = "rgba(226,0,116,0.08)";
      g.beginPath();
      g.arc(500, 180, 150, 0, Math.PI * 2);
      g.fill();

      // Chase lights around the cabinet
      const lit = Math.floor(clock / (phase.current === "race" ? 70 : 220));
      let k = 0;
      const bulb = (x: number, y: number) => {
        const on = (k + lit) % 4 === 0;
        g.fillStyle = on ? "#ffffff" : "rgba(255,255,255,0.18)";
        if (on) glow(accentColor, 10);
        g.beginPath();
        g.arc(x, y, 3.2, 0, Math.PI * 2);
        g.fill();
        noGlow();
        k++;
      };
      for (let y = 40; y <= 690; y += 32) bulb(108, y);
      for (let x = 140; x <= 860; x += 32) bulb(x, 714);
      for (let y = 690; y >= 40; y -= 32) bulb(892, y);
      for (let x = 860; x >= 140; x -= 32) bulb(x, 9);

      // Direction arrows painted on the playfield
      g.strokeStyle = "rgba(255,255,255,0.08)";
      g.lineWidth = 4;
      g.lineCap = "round";
      for (const f of FLOWS) {
        const xs = Math.min(f.seg.x1, f.seg.x2) + 50;
        const xe = Math.max(f.seg.x1, f.seg.x2) - 40;
        for (let x = xs; x < xe; x += 66) chevron(x, yOn(f.seg, x) - 34, f.dir, 8);
      }

      for (const w of WALLS) rail(w);

      // Turbo pads: they blink on their own schedule; before the race they
      // just show the pattern.
      const padStep = step >= 0 ? step : Math.floor(clock / STEP_MS);
      for (const b of BOOSTERS) drawBooster(b, boosterOn(b, padStep));

      // Pegs
      g.fillStyle = "#ffffff";
      glow("rgba(255,255,255,0.8)", 8);
      for (const p of PEGS) {
        g.beginPath();
        g.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        g.fill();
      }
      noGlow();

      // Pop bumpers (and kickers, if the course has any)
      TARGETS.forEach((t, i) => {
        const c = t.kind === "bumper" ? BUMPERS[t.index] : KICKERS[t.index];
        if (!c) return;
        const f = step >= 0 ? Math.max(0, Math.min(1, (flashUntil[i] - step) / FLASH_STEPS)) : 0;
        const s = 1 + 0.16 * f;
        g.save();
        g.translate(c.x, c.y);
        g.scale(s, s);
        glow(accentColor, 10 + 34 * f);
        g.fillStyle = f > 0.05 ? lighten(accentColor, 0.3) : accentColor;
        g.beginPath();
        g.arc(0, 0, c.r, 0, Math.PI * 2);
        g.fill();
        noGlow();
        g.strokeStyle = "#ffffff";
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, c.r - 6, 0, Math.PI * 2);
        g.stroke();
        g.fillStyle = f > 0.05 ? "#ffe3f1" : "#ffffff";
        g.beginPath();
        g.arc(0, 0, c.r * 0.55, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = accentColor;
        g.beginPath();
        g.arc(0, 0, c.r * 0.2, 0, Math.PI * 2);
        g.fill();
        g.restore();
      });

      WHEELS.forEach((_, i) => drawWheel(i, step));

      // Finish gate on the home straight
      const fy = yOn(HOME, FINISH_X) - T / 2;
      g.fillStyle = "#ffffff";
      g.fillRect(FINISH_X - 3, fy - 80, 6, 80);
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 6; col++) {
          g.fillStyle = (row + col) % 2 === 0 ? "#ffffff" : "#191919";
          g.fillRect(FINISH_X + 3 + col * 8, fy - 80 + row * 8, 8, 8);
        }
      }
      g.fillStyle = "#ffffff";
      g.font = "800 20px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "alphabetic";
      g.fillText("Ziel", FINISH_X + 27, fy - 88);
    };

    const drawMarble = (m: Marble, x: number, y: number, r: number, angle: number, boosted: number) => {
      g.save();
      g.translate(x, y);
      if (boosted > 0) {
        glow("#ffd400", 22 * boosted);
        g.fillStyle = `rgba(255,212,0,${0.55 * boosted})`;
        g.beginPath();
        g.arc(0, 0, r + 5, 0, Math.PI * 2);
        g.fill();
        noGlow();
      }
      g.beginPath();
      g.arc(1.5, r * 0.35, r * 0.95, 0, Math.PI * 2);
      g.fillStyle = "rgba(0,0,0,0.35)";
      g.fill();
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fillStyle = m.color;
      g.fill();
      g.rotate(angle);
      if (m.stripe) {
        g.save();
        g.beginPath();
        g.arc(0, 0, r, 0, Math.PI * 2);
        g.clip();
        g.fillStyle = "#ffffff";
        g.fillRect(-r, -r * 0.42, r * 2, r * 0.84);
        g.restore();
      }
      g.fillStyle = m.stripe ? "#191919" : readableOn(m.color);
      g.font = `800 ${r * 0.78}px system-ui, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(initials(m.name), 0, r * 0.05);
      g.rotate(-angle);
      g.beginPath();
      g.arc(-r * 0.35, -r * 0.4, r * 0.24, 0, Math.PI * 2);
      g.fillStyle = "rgba(255,255,255,0.45)";
      g.fill();
      g.restore();
    };

    /** Name tags hanging off each marble before the start: who is who. */
    const drawStartLabel = (m: Marble, x: number, y: number, r: number, alpha: number) => {
      const angle = (60 * Math.PI) / 180;
      g.save();
      g.globalAlpha = alpha;
      g.translate(x, y);
      g.rotate(angle);
      g.font = "700 14px system-ui, sans-serif";
      const room = Math.min(170, (866 - x - r) / Math.cos(angle) - 10);
      const text = fitText(g, m.name, Math.max(30, room - 18));
      const w = g.measureText(text).width + 18;
      g.fillStyle = m.color;
      g.beginPath();
      g.roundRect(r + 4, -11, w, 22, 11);
      g.fill();
      if (m.stripe) {
        g.strokeStyle = "#ffffff";
        g.lineWidth = 2;
        g.stroke();
      }
      g.fillStyle = readableOn(m.color);
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(text, r + 13, 1);
      g.restore();
    };

    const drawTag = (m: Marble, x: number, y: number, r: number) => {
      g.font = "700 15px system-ui, sans-serif";
      const text = fitText(g, m.name, 200);
      const w = g.measureText(text).width + 20;
      const h = 26;
      const tx = Math.min(Math.max(x - w / 2, 128), 872 - w);
      const ty = y - r - h - 10;
      g.fillStyle = m.color;
      g.beginPath();
      g.roundRect(tx, ty, w, h, 13);
      g.fill();
      g.beginPath();
      g.moveTo(x - 6, ty + h - 1);
      g.lineTo(x + 6, ty + h - 1);
      g.lineTo(x, ty + h + 7);
      g.closePath();
      g.fill();
      g.fillStyle = readableOn(m.color);
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText(text, tx + 10, ty + h / 2 + 1);
    };

    const drawRank = (rank: number, x: number, y: number, r: number) => {
      g.fillStyle = rank === 1 ? accentColor : "#ffffff";
      g.beginPath();
      g.arc(x, y - r - 13, 11, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rank === 1 ? "#ffffff" : "#191919";
      g.font = "800 13px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(rank), x, y - r - 12);
    };

    const frame = (now: number) => {
      accentColor = useLottery.getState().accent;
      clock = now;
      const p = phase.current;
      const prep = current.current;
      const rc = prep?.race ?? null;
      if (prep !== lastRace) {
        lastRace = prep;
        flashUntil.fill(-1);
        boostUntil = new Float32Array(rc?.count ?? 0).fill(-1);
        hitCursor = 0;
        boostCursor = 0;
        finishRung = false;
      }
      const sinceStart = now - t0.current;
      const raceMs = sinceStart - RACE_AT_MS;
      const step = p === "race" && rc ? Math.max(0, Math.min(Math.floor((raceMs * rc.rate) / STEP_MS), rc.steps - 1)) : -1;

      // Events up to this step: bumper flashes with a ping, turbo glows.
      if (rc && step >= 0) {
        while (hitCursor * 2 < rc.hits.length && rc.hits[hitCursor * 2] <= step) {
          const at = rc.hits[hitCursor * 2];
          flashUntil[rc.hits[hitCursor * 2 + 1]] = at + FLASH_STEPS;
          if (now - lastPing > 70 && step - at < 4) {
            lastPing = now;
            tick(1250 + rc.hits[hitCursor * 2 + 1] * 90);
          }
          hitCursor++;
        }
        while (boostCursor * 2 < rc.boosts.length && rc.boosts[boostCursor * 2] <= step) {
          const at = rc.boosts[boostCursor * 2];
          boostUntil[rc.boosts[boostCursor * 2 + 1]] = at + 30;
          if (now - lastPing > 70 && step - at < 4) {
            lastPing = now;
            tick(1700);
          }
          boostCursor++;
        }
      }

      g.setTransform(scale, 0, 0, scale, -VIEW.x * scale, -VIEW.y * scale);
      g.clearRect(VIEW.x, VIEW.y, VIEW.w, VIEW.h);
      drawBoard(step);

      // Start shelf: closed until "Los", then it slides apart into the walls.
      const open = p === "race" ? Math.min(1, raceMs / 130) : 0;
      if (open < 1) {
        const mid = (SHELF.x1 + SHELF.x2) / 2;
        const gap = (mid - SHELF.x1) * open;
        glow(accentColor, 14);
        g.strokeStyle = accentColor;
        g.lineWidth = T;
        g.lineCap = "round";
        g.beginPath();
        g.moveTo(SHELF.x1, SHELF.y1);
        g.lineTo(mid - gap, SHELF.y1);
        g.moveTo(mid + gap, SHELF.y1);
        g.lineTo(SHELF.x2, SHELF.y1);
        g.stroke();
        noGlow();
      }

      const r = radius;
      const map = marblesRef.current;
      if (p === "race" && rc && prep) {
        const base = step * rc.count * 3;
        for (let i = 0; i < rc.count; i++) {
          const m = map.get(slots.current[i]);
          if (!m) continue;
          const x = rc.frames[base + i * 3];
          const y = rc.frames[base + i * 3 + 1];
          const boosted = Math.max(0, Math.min(1, (boostUntil[i] - step) / 30));
          drawMarble(m, x, y, r, (x - snapshot[i * 3]) / r, boosted);
        }
        // Finishers get their rank; the first one is the winner.
        const finished = [...rc.finishSteps.keys()]
          .filter((i) => rc.finishSteps[i] >= 0 && rc.finishSteps[i] <= step)
          .sort((a, b) => rc.finishSteps[a] - rc.finishSteps[b]);
        finished.slice(0, 3).forEach((i, k) => drawRank(k + 1, rc.frames[base + i * 3], rc.frames[base + i * 3 + 1], r));

        const winnerIn = step >= rc.finishStep;
        const leader = prep.track[step];
        const tm = map.get(slots.current[leader]);
        if (tm && raceMs > 600 && !winnerIn) drawTag(tm, rc.frames[base + leader * 3], rc.frames[base + leader * 3 + 1], r);

        // Labels fade out right after the start.
        const fade = 1 - Math.min(1, raceMs / 450);
        if (fade > 0) {
          for (let i = 0; i < rc.count; i++) {
            const m = map.get(slots.current[i]);
            if (m) drawStartLabel(m, rc.frames[base + i * 3], rc.frames[base + i * 3 + 1], r, fade);
          }
        }

        if (winnerIn && !finishRung) {
          finishRung = true;
          tick(1180);
          window.setTimeout(() => tick(1580), 120);
        }
        const key = tm ? `${winnerIn ? "win" : "lead"}:${tm.id}` : "";
        if (key !== hudKey && raceMs > 600) {
          hudKey = key;
          setHud(tm ? { label: winnerIn ? "Im Ziel" : "Führung", team: tm } : null);
        }
      } else {
        const positions: { m: Marble; x: number; y: number; s: number }[] = [];
        slots.current.forEach((id, slot) => {
          const m = map.get(id);
          if (!m) return;
          const hop = hops.current.get(id);
          let { x, y } = slotPos(slot);
          let s = 1;
          if (p === "shuffle" && hop) {
            const from = slotPos(hop.fromSlot);
            const to = slotPos(hop.toSlot);
            const t = easeInOut(Math.min(1, Math.max(0, (sinceStart - hop.delay) / (SHUFFLE_MS - 550))));
            x = from.x + (to.x - from.x) * t;
            y = from.y + (to.y - from.y) * t - Math.sin(Math.PI * t) * hop.height;
            // There is little room under the ceiling, so a hop is shown as a
            // jump towards the audience: the marble briefly grows.
            s = 1 + 0.4 * Math.sin(Math.PI * t);
          }
          positions.push({ m, x, y, s });
        });
        positions.sort((a, b) => a.s - b.s);
        for (const q of positions) drawStartLabel(q.m, q.x, q.y, r * q.s, 1);
        for (const q of positions) drawMarble(q.m, q.x, q.y, r * q.s, 0, 0);
        if (hudKey !== "") {
          hudKey = "";
          setHud(null);
        }
      }

      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [box.w, box.h, snapshot, radius, accent]);

  // ——— One draw ———————————————————————————————————————————————————————————
  // Take the prepared race, re-draw the start line-up so the winning slot goes
  // to the predetermined team, count down, replay. Everything is scheduled
  // from the moment the draw started, so the 16 s and 20 s marks hold.
  useEffect(() => {
    if (!draw) return;
    const start = performance.now();
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, Math.max(0, start + ms - performance.now())));
    let active = true;
    const cleanup = () => {
      active = false;
      timers.forEach((t) => window.clearTimeout(t));
      setCount(null);
      stopSoundtrack.current();
    };

    const ids = teams.map((t) => t.id);
    if (!ids.includes(draw.id)) {
      onDoneRef.current();
      return cleanup;
    }
    // The soundtrack is exactly as long as the draw: it starts with the click
    // and ends when the winner pops up at REVEAL_MS. playClip skips whatever
    // time has already gone since `start`, so even a clip that finishes
    // decoding a moment late comes in at the right place.
    if (useLottery.getState().sound) {
      void getSoundtrack().then((buf) => {
        if (!buf || !active || !useLottery.getState().sound) return;
        stopSoundtrack.current();
        stopSoundtrack.current = playClip(buf, start);
      });
    }
    const prep = pending.current ?? computeNow(snapshot, recordBuffer(n));
    pending.current = null;
    if (!prep) {
      // Practically impossible; still keep the agreed reveal time.
      console.warn("Murmelrennen: kein passendes Rennen gefunden");
      at(REVEAL_MS, () => onDoneRef.current());
      return cleanup;
    }

    const others = shuffle(ids.filter((id) => id !== draw.id));
    const next = ids.map((_, slot) => (slot === prep.race.winner ? draw.id : others.pop()!));
    const oldSlot = new Map(slots.current.map((id, i) => [id, i]));
    hops.current = new Map(
      next.map((id, slot) => [
        id,
        { fromSlot: oldSlot.get(id) ?? slot, toSlot: slot, delay: Math.random() * 450, height: 4 + Math.random() * 4 },
      ]),
    );
    slots.current = next;
    current.current = prep;
    t0.current = start;
    phase.current = "shuffle";

    if (n > 1) for (let i = 0; i < 6; i++) at(120 + i * 160, () => tick(500 + Math.random() * 300));
    at(SHUFFLE_MS, () => {
      phase.current = "countdown";
      setCount("3");
      tick(520);
    });
    at(SHUFFLE_MS + COUNT_MS, () => {
      setCount("2");
      tick(520);
    });
    at(SHUFFLE_MS + COUNT_MS * 2, () => {
      setCount("1");
      tick(520);
    });
    at(RACE_AT_MS, () => {
      setCount("Los!");
      tick(900);
      phase.current = "race";
    });
    at(RACE_AT_MS + 500, () => setCount(null));
    at(REVEAL_MS, () => onDoneRef.current());
    return cleanup;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draw?.seq]);

  return (
    <div ref={boxRef} className="relative flex h-full w-full items-center justify-center">
      <div className="relative" style={{ width: box.w, height: box.h }}>
        <canvas ref={canvasRef} style={{ width: box.w, height: box.h }} aria-label="Murmelrennen" />
        {/* No exit animation: the old chip must vanish at once, or two overlap. */}
        {hud && (
          <motion.div
            key={hud.label + hud.team.id}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="pointer-events-none absolute top-[4%] left-1/2 flex max-w-[80%] -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 py-1.5 text-lg font-bold whitespace-nowrap text-grey-90 shadow-2"
          >
            <span className="size-3.5 shrink-0 rounded-full" style={{ backgroundColor: hud.team.color }} />
            <span className="text-grey-60">{hud.label}:</span>
            <span className="truncate">{hud.team.name}</span>
          </motion.div>
        )}
        <AnimatePresence>
          {count && (
            <motion.span
              key={count}
              initial={{ opacity: 0, scale: 0.4 }}
              animate={{ opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300, damping: 18 } }}
              exit={{ opacity: 0, scale: 1.3, transition: { duration: 0.2 } }}
              className="pointer-events-none absolute inset-0 flex items-center justify-center text-[clamp(4rem,12vw,9rem)] font-extrabold text-white drop-shadow-[0_4px_18px_rgba(226,0,116,0.9)]"
            >
              {count}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
