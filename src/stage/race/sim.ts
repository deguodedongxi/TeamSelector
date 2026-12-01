// Marble race physics. Pure module (no DOM), so it can be tested in Node.
//
// How the race stays fair: the running order is fixed by the crypto shuffle
// before any animation starts; the race only has to *show* that result. We
// simulate real races off-screen and see which start slot wins. Before the
// start the marbles visibly hop to new slots, and the predetermined team lands
// on the winning one. Every frame on screen is real, recorded physics.
//
// How it stays exciting: the course mixes the field again and again (bumpers
// in the way, a turning mixer wheel that throws marbles left or right, two
// lanes with blinking turbo pads, a peg field right before the finish). Of
// several simulated races the stage plays the most thrilling one: many lead
// changes, a late comeback, a close finish.
//
// Timing (from the moment the draw starts), as agreed for the show:
//   0 … RACE_AT_MS          marbles hop to their slots, then 3-2-1 countdown
//   FIRST_FINISH_MS (16 s)  the first marble crosses the finish line
//   REVEAL_MS (20 s)        the winning team pops up on stage
// The recorded race is replayed slightly faster or slower (RATE_MIN…RATE_MAX)
// so that the first finish lands exactly on FIRST_FINISH_MS.
import Matter from "matter-js";

export const SHUFFLE_MS = 1500;
export const COUNT_MS = 650;
export const RACE_AT_MS = SHUFFLE_MS + 3 * COUNT_MS;
export const FIRST_FINISH_MS = 16_000;
export const REVEAL_MS = 20_000;
const RATE_MIN = 0.8;
const RATE_MAX = 1.25;

export const STEP_MS = 1000 / 60;
const RACE_TO_FINISH_MS = FIRST_FINISH_MS - RACE_AT_MS;
/** Races whose winner arrives outside these sim steps can't be timed right. */
export const EARLIEST_FINISH_STEP = Math.floor((RACE_TO_FINISH_MS * RATE_MIN) / STEP_MS);
export const LATEST_FINISH_STEP = Math.ceil((RACE_TO_FINISH_MS * RATE_MAX) / STEP_MS);
export const MAX_STEPS = Math.ceil(((REVEAL_MS - RACE_AT_MS) * RATE_MAX) / STEP_MS) + 4;

/**
 * Gravity and wheel speed by number of marbles. With many marbles the fastest
 * one arrives much earlier than with two, so bigger fields run a little
 * calmer. Tuned so the first marble naturally arrives after ~12.5 s of racing;
 * values in between are interpolated.
 */
export const TUNING: { count: number; gravity: number; wheelSpeed: number }[] = [
  { count: 2, gravity: 0.5, wheelSpeed: 0.036 },
  { count: 4, gravity: 0.45, wheelSpeed: 0.03 },
  { count: 8, gravity: 0.4, wheelSpeed: 0.022 },
  { count: 14, gravity: 0.3, wheelSpeed: 0.015 },
  { count: 20, gravity: 0.25, wheelSpeed: 0.012 },
];
export function tuning(count: number): { gravity: number; wheelSpeed: number } {
  const t = TUNING;
  if (count <= t[0].count) return t[0];
  for (let i = 1; i < t.length; i++) {
    if (count <= t[i].count) {
      const f = (count - t[i - 1].count) / (t[i].count - t[i - 1].count);
      return {
        gravity: t[i - 1].gravity + (t[i].gravity - t[i - 1].gravity) * f,
        wheelSpeed: t[i - 1].wheelSpeed + (t[i].wheelSpeed - t[i - 1].wheelSpeed) * f,
      };
    }
  }
  return t[t.length - 1];
}
const T = 12; // rail thickness

/** Visible part of the world; the playfield sits inside it. */
export const VIEW = { x: 96, y: 0, w: 808, h: 722 };

export interface Segment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface Circle {
  x: number;
  y: number;
  r: number;
}
export interface Point {
  x: number;
  y: number;
}

export const yOn = (s: Segment, x: number) => s.y1 + ((s.y2 - s.y1) * (x - s.x1)) / (s.x2 - s.x1);

// ——— Course ————————————————————————————————————————————————————————————
//  shelf → peg field with pop bumpers → four openings, each with its own
//  mixer wheel (turning in alternating directions) → roof splits left/right →
//  two lanes with turbo pads → lanes meet in the middle → last peg field →
//  home straight to the finish.
export const SHELF: Segment = { x1: 170, y1: 66, x2: 830, y2: 66 };
export const SPREAD = { x1: 210, x2: 790 };
const CEILING: Segment = { x1: 120, y1: 20, x2: 880, y2: 20 };
/** Centres of the four openings in the floor of the peg field. */
export const OPENINGS = [215, 405, 595, 785];
const OPEN_Y = 292;
const PEAK_Y = 252;
const MOUTH = 38; // half width of an opening, rail centre to rail centre
/** Floor of the peg field: small funnels leading into the four openings. */
export const FIELD_FLOOR: Segment[] = (() => {
  const segs: Segment[] = [{ x1: 126, y1: PEAK_Y, x2: OPENINGS[0] - MOUTH, y2: OPEN_Y }];
  for (let i = 0; i < OPENINGS.length - 1; i++) {
    const peak = (OPENINGS[i] + OPENINGS[i + 1]) / 2;
    segs.push({ x1: OPENINGS[i] + MOUTH, y1: OPEN_Y, x2: peak, y2: PEAK_Y });
    segs.push({ x1: peak, y1: PEAK_Y, x2: OPENINGS[i + 1] - MOUTH, y2: OPEN_Y });
  }
  segs.push({ x1: OPENINGS[OPENINGS.length - 1] + MOUTH, y1: OPEN_Y, x2: 874, y2: PEAK_Y });
  return segs;
})();
export const ROOF_L: Segment = { x1: 500, y1: 432, x2: 172, y2: 470 };
export const ROOF_R: Segment = { x1: 500, y1: 432, x2: 828, y2: 470 };
export const LANE_L: Segment = { x1: 126, y1: 528, x2: 456, y2: 564 };
export const LANE_R: Segment = { x1: 874, y1: 528, x2: 544, y2: 564 };
export const HOME: Segment = { x1: 126, y1: 672, x2: 874, y2: 708 };
export const FINISH_X = 780;

export const WALLS: Segment[] = [
  CEILING,
  { x1: 120, y1: 20, x2: 120, y2: 712 },
  { x1: 880, y1: 20, x2: 880, y2: 712 },
  ...FIELD_FLOOR,
  ROOF_L,
  ROOF_R,
  LANE_L,
  LANE_R,
  HOME,
];

/** Direction marbles travel on each surface, for the painted arrows. */
export const FLOWS: { seg: Segment; dir: 1 | -1 }[] = [
  { seg: ROOF_L, dir: -1 },
  { seg: ROOF_R, dir: 1 },
  { seg: LANE_L, dir: 1 },
  { seg: LANE_R, dir: -1 },
  { seg: HOME, dir: 1 },
];

/** Pop bumpers sit right in the peg field, so every marble has to get past them. */
export const BUMPERS: Circle[] = [
  { x: 290, y: 178, r: 26 },
  { x: 500, y: 142, r: 26 },
  { x: 710, y: 178, r: 26 },
];
export const KICKERS: Circle[] = [];
export const SLINGS: Point[][] = [];

/**
 * One mixer wheel under each opening. Neighbours turn in opposite directions,
 * so marbles are thrown to both sides, and each holds them a different while.
 */
export interface Wheel {
  x: number;
  y: number;
  r: number;
  spokes: number;
  /** +1 clockwise, -1 counter-clockwise. */
  dir: 1 | -1;
  phase: number;
}
export const WHEELS: Wheel[] = OPENINGS.map((x, i) => ({
  x,
  y: 350,
  r: 44,
  spokes: 4,
  dir: i % 2 === 0 ? 1 : -1,
  phase: 0.3 + i * 0.7,
}));
export function wheelAngle(index: number, step: number, count: number): number {
  return WHEELS[index].phase + WHEELS[index].dir * tuning(count).wheelSpeed * step;
}

/**
 * Turbo pads: while lit, a marble rolling over one is shot forward. They blink
 * out of step with each other, so it's luck who catches a lit one.
 */
export interface Booster {
  seg: Segment;
  from: number;
  to: number;
  period: number;
  duty: number;
  offset: number;
}
export const BOOSTERS: Booster[] = [
  { seg: ROOF_L, from: 400, to: 300, period: 96, duty: 40, offset: 0 },
  { seg: ROOF_R, from: 600, to: 700, period: 96, duty: 40, offset: 48 },
  { seg: LANE_L, from: 210, to: 320, period: 110, duty: 44, offset: 30 },
  { seg: LANE_R, from: 790, to: 680, period: 110, duty: 44, offset: 85 },
];
const BOOST_SPEED = 7;
export function boosterOn(b: Booster, step: number): boolean {
  return (step + b.offset) % b.period < b.duty;
}

const PEG_R = 5;
/** Largest marble radius; every gap on the course lets it through. */
export const R_MAX = 16;
const MIN_GAP = 2 * R_MAX + 4;

function distToSegment(px: number, py: number, s: Segment): number {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const t = Math.max(0, Math.min(1, ((px - s.x1) * dx + (py - s.y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (s.x1 + t * dx), py - (s.y1 + t * dy));
}

/** Peg field at the top (gaps kept clear of walls and bumpers) plus the finish pegs. */
export const PEGS: Circle[] = (() => {
  const pegs: Circle[] = [];
  for (let row = 0; row < 4; row++) {
    const y = 112 + row * 34;
    for (let k = -7; k <= 7; k++) {
      const x = 500 + k * 64 + (row % 2) * 32;
      if (x < 150 || x > 850) continue;
      const nearWall = WALLS.some((w) => distToSegment(x, y, w) - T / 2 - PEG_R < MIN_GAP);
      const nearBumper = BUMPERS.some((b) => Math.hypot(b.x - x, b.y - y) - b.r - PEG_R < MIN_GAP);
      if (!nearWall && !nearBumper) pegs.push({ x, y, r: PEG_R });
    }
  }
  // Last-second luck: marbles dropping out of the lanes hit these first.
  pegs.push({ x: 500, y: 600, r: 6 });
  for (const x of [340, 420, 580, 660, 740]) pegs.push({ x, y: 632, r: 6 });
  return pegs;
})();

/** Every kicking element, in the order used for hit events. */
export type TargetKind = "bumper" | "kicker" | "sling";
export const TARGETS: { kind: TargetKind; index: number }[] = [
  ...BUMPERS.map((_, index) => ({ kind: "bumper" as const, index })),
  ...KICKERS.map((_, index) => ({ kind: "kicker" as const, index })),
  ...SLINGS.map((_, index) => ({ kind: "sling" as const, index })),
];
const KICK: Record<TargetKind, number> = { bumper: 6.5, kicker: 4, sling: 5.5 };

export function marbleRadius(count: number): number {
  return count <= 8 ? R_MAX : count <= 14 ? 13.5 : 12;
}

// ——— World —————————————————————————————————————————————————————————————
interface World {
  engine: Matter.Engine;
  marbles: Matter.Body[];
  shelf: Matter.Body;
  wheels: Matter.Body[];
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lengthOf = (s: Segment) => Math.hypot(s.x2 - s.x1, s.y2 - s.y1);
const angleOf = (s: Segment) => Math.atan2(s.y2 - s.y1, s.x2 - s.x1);

function buildWorld(count: number): World {
  (Matter.Common as unknown as { _nextId: number })._nextId = 0;
  const engine = Matter.Engine.create({ positionIterations: 8, velocityIterations: 6 });
  engine.gravity.y = tuning(count).gravity;
  // matter-js combines static friction with max(); its default (0.5) makes
  // marbles stick on slopes, so nothing on the course has friction.
  const solid = { isStatic: true, friction: 0, frictionStatic: 0, restitution: 0.3 };

  const statics: Matter.Body[] = WALLS.map((s) =>
    Matter.Bodies.rectangle((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2, lengthOf(s) + T, T, {
      ...solid,
      angle: angleOf(s),
      chamfer: { radius: T / 2 - 0.5 },
    }),
  );
  for (const p of PEGS) statics.push(Matter.Bodies.circle(p.x, p.y, p.r, { ...solid, restitution: 0.6 }));
  TARGETS.forEach((t, i) => {
    const c = t.kind === "bumper" ? BUMPERS[t.index] : KICKERS[t.index];
    if (c) statics.push(Matter.Bodies.circle(c.x, c.y, c.r, { ...solid, restitution: 0.5, label: `kick:${i}` }, 40));
  });

  const wheels = WHEELS.map((wh, wi) => {
    const parts: Matter.Body[] = [Matter.Bodies.circle(wh.x, wh.y, 11, solid)];
    for (let i = 0; i < wh.spokes; i++) {
      const a = (i / wh.spokes) * Math.PI * 2;
      parts.push(
        Matter.Bodies.rectangle(wh.x + (Math.cos(a) * wh.r) / 2, wh.y + (Math.sin(a) * wh.r) / 2, wh.r, 8, {
          ...solid,
          angle: a,
          chamfer: { radius: 3.5 },
        }),
      );
    }
    const body = Matter.Body.create({ parts, ...solid });
    Matter.Body.setAngle(body, wheelAngle(wi, 0, count));
    return body;
  });

  const shelf = Matter.Bodies.rectangle((SHELF.x1 + SHELF.x2) / 2, SHELF.y1, SHELF.x2 - SHELF.x1, T, solid);

  const r = marbleRadius(count);
  const marbles: Matter.Body[] = [];
  for (let i = 0; i < count; i++) {
    marbles.push(
      // A fine polygon instead of Bodies.circle: matter-js gives circles only
      // `radius` sides, and such coarse marbles tip over their edges instead
      // of rolling. Friction is zero for the same reason; the rolling look is
      // drawn from the distance travelled instead.
      Matter.Bodies.polygon(0, 0, 40, r, {
        restitution: 0.45,
        friction: 0,
        frictionStatic: 0,
        frictionAir: 0.0006,
        density: 0.002,
        label: `marble:${i}`,
      }),
    );
  }
  Matter.Composite.add(engine.world, [...statics, ...wheels, shelf, ...marbles]);
  return { engine, marbles, shelf, wheels };
}

/** x, y, angle for every marble. */
export type Snapshot = Float32Array;

/**
 * Start position of `count` marbles on the closed shelf, evenly spaced.
 * Computed, not simulated: frictionless marbles on a flat shelf drift and bunch up.
 */
export function settle(count: number): Snapshot {
  const r = marbleRadius(count);
  const snap = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    snap[i * 3] = count === 1 ? 500 : SPREAD.x1 + ((SPREAD.x2 - SPREAD.x1) * i) / (count - 1);
    snap[i * 3 + 1] = SHELF.y1 - T / 2 - r;
    snap[i * 3 + 2] = 0;
  }
  return snap;
}

export function isFinished(x: number, y: number): boolean {
  return x > FINISH_X && y > HOME.y1 - 50;
}

/** Progress along the course, used to find the race leader. */
export function progress(x: number, y: number): number {
  if (isFinished(x, y)) return 10_000 + x;
  if (y >= 572) {
    const onHome = y > yOn(HOME, Math.min(Math.max(x, HOME.x1), HOME.x2)) - T / 2 - R_MAX - 10;
    return 3000 + (onHome ? 200 + (x - HOME.x1) : y - 556);
  }
  if (y >= 490) return 2000 + (x < 500 ? x - LANE_L.x1 : LANE_R.x1 - x);
  const roof = x < 500 ? ROOF_L : ROOF_R;
  const onRoof = x > ROOF_L.x2 - 10 && x < ROOF_R.x2 + 10 && y > yOn(roof, x) - T / 2 - R_MAX - 14;
  if (onRoof || y >= 470) return 1000 + Math.abs(x - 500);
  if (y >= 285) return 500 + (y - 285) * 0.3;
  return y;
}

export interface Race {
  /** steps × count × 3 floats (x, y, angle). */
  frames: Float32Array;
  steps: number;
  count: number;
  winner: number;
  finishStep: number;
  /** Step at which each marble crossed the line, -1 if it didn't. */
  finishSteps: Int32Array;
  /** Flat list of [step, target index] for every bumper kick. */
  hits: Int32Array;
  /** Flat list of [step, marble index] for every turbo boost. */
  boosts: Int32Array;
  /** Playback speed that puts the first finish exactly on FIRST_FINISH_MS. */
  rate: number;
}

/**
 * One race from the resting snapshot, advanced in slices so it can run in the
 * background without blocking the page.
 */
export class RaceRun {
  readonly count: number;
  status: "running" | "ok" | "failed" = "running";
  winner = -1;
  finishStep = -1;
  private w: World;
  private step = 0;
  private rate = 1;
  private needSteps = MAX_STEPS;
  private finishSteps: Int32Array;
  private boostReady: Int32Array;
  private hits: number[] = [];
  private boosts: number[] = [];
  private frames: Float32Array;
  /** Tests only: stop at the first finish, whenever it happens. */
  private ignoreWindow: boolean;

  constructor(snapshot: Snapshot, seed: number, buffer?: Float32Array, ignoreWindow = false) {
    this.count = snapshot.length / 3;
    this.ignoreWindow = ignoreWindow;
    this.w = buildWorld(this.count);
    this.finishSteps = new Int32Array(this.count).fill(-1);
    this.boostReady = new Int32Array(this.count * BOOSTERS.length);
    this.frames = buffer && buffer.length >= MAX_STEPS * this.count * 3 ? buffer : recordBuffer(this.count);
    const rand = rng(seed);
    this.w.marbles.forEach((m, i) => {
      Matter.Body.setPosition(m, { x: snapshot[i * 3], y: snapshot[i * 3 + 1] });
      Matter.Body.setAngle(m, snapshot[i * 3 + 2]);
      Matter.Body.setVelocity(m, { x: (rand() - 0.5) * 4, y: -rand() * 1.5 });
    });
    Matter.Composite.remove(this.w.engine.world, this.w.shelf);

    Matter.Events.on(this.w.engine, "collisionStart", (e) => {
      for (const pair of e.pairs) {
        const a = pair.bodyA;
        const b = pair.bodyB;
        const kicker = a.label.startsWith("kick:") ? a : b.label.startsWith("kick:") ? b : null;
        const marble = a.label.startsWith("marble:") ? a : b.label.startsWith("marble:") ? b : null;
        if (!kicker || !marble) continue;
        const idx = Number(kicker.label.slice(5));
        let nx = marble.position.x - kicker.position.x;
        let ny = marble.position.y - kicker.position.y;
        const len = Math.hypot(nx, ny) || 1;
        nx /= len;
        ny /= len;
        const vn = marble.velocity.x * nx + marble.velocity.y * ny;
        const add = KICK[TARGETS[idx].kind] - vn;
        if (add > 0) Matter.Body.setVelocity(marble, { x: marble.velocity.x + nx * add, y: marble.velocity.y + ny * add });
        this.hits.push(this.step, idx);
      }
    });
  }

  advance(maxSteps: number) {
    for (let k = 0; k < maxSteps && this.status === "running"; k++) this.tick();
  }

  private boost(m: Matter.Body, i: number, step: number) {
    BOOSTERS.forEach((b, bi) => {
      if (!boosterOn(b, step) || this.boostReady[i * BOOSTERS.length + bi] > step) return;
      const lo = Math.min(b.from, b.to);
      const hi = Math.max(b.from, b.to);
      const { x, y } = m.position;
      if (x < lo || x > hi) return;
      const above = yOn(b.seg, x) - T / 2 - y;
      if (above < 0 || above > R_MAX * 2 + 6) return;
      const dx = Math.sign(b.to - b.from);
      const ang = Math.atan2(b.seg.y2 - b.seg.y1, b.seg.x2 - b.seg.x1);
      // Unit vector along the lane in travel direction.
      let ux = Math.cos(ang);
      let uy = Math.sin(ang);
      if (Math.sign(ux) !== dx) {
        ux = -ux;
        uy = -uy;
      }
      const along = m.velocity.x * ux + m.velocity.y * uy;
      if (along < BOOST_SPEED) {
        Matter.Body.setVelocity(m, { x: m.velocity.x + ux * (BOOST_SPEED - along), y: m.velocity.y + uy * (BOOST_SPEED - along) });
        this.boosts.push(step, i);
      }
      this.boostReady[i * BOOSTERS.length + bi] = step + 45;
    });
  }

  private tick() {
    const { engine, marbles, wheels } = this.w;
    const step = this.step;
    if (step >= MAX_STEPS) {
      this.status = this.winner >= 0 && !this.ignoreWindow ? "ok" : "failed";
      return;
    }
    wheels.forEach((wh, i) => Matter.Body.setAngle(wh, wheelAngle(i, step + 1, this.count)));
    Matter.Engine.update(engine, STEP_MS);
    for (let i = 0; i < this.count; i++) {
      const m = marbles[i];
      this.boost(m, i, step);
      const o = (step * this.count + i) * 3;
      this.frames[o] = m.position.x;
      this.frames[o + 1] = m.position.y;
      this.frames[o + 2] = m.angle;
      // Safety net: a marble that left the course voids this run.
      if (m.position.x < VIEW.x || m.position.x > VIEW.x + VIEW.w || m.position.y < 0 || m.position.y > VIEW.h) {
        this.status = "failed";
        return;
      }
      if (this.finishSteps[i] < 0 && isFinished(m.position.x, m.position.y)) {
        this.finishSteps[i] = step;
        if (this.winner < 0) {
          this.winner = i;
          this.finishStep = step;
          if (this.ignoreWindow) {
            this.status = "ok";
            return;
          }
          if (step < EARLIEST_FINISH_STEP || step > LATEST_FINISH_STEP) {
            this.status = "failed";
            return;
          }
          this.rate = (step * STEP_MS) / RACE_TO_FINISH_MS;
          this.needSteps = Math.min(MAX_STEPS, Math.ceil(((REVEAL_MS - RACE_AT_MS) * this.rate) / STEP_MS) + 2);
        }
      }
    }
    this.step++;
    if (this.winner < 0 && this.step > (this.ignoreWindow ? MAX_STEPS : LATEST_FINISH_STEP)) this.status = "failed";
    else if (this.winner >= 0 && this.step >= this.needSteps) this.status = "ok";
  }

  result(): Race {
    return {
      frames: this.frames.slice(0, this.step * this.count * 3),
      steps: this.step,
      count: this.count,
      winner: this.winner,
      finishStep: this.finishStep,
      finishSteps: this.finishSteps,
      hits: Int32Array.from(this.hits),
      boosts: Int32Array.from(this.boosts),
      rate: this.rate,
    };
  }
}

export function recordBuffer(count: number): Float32Array {
  return new Float32Array(MAX_STEPS * count * 3);
}

/** Runs a whole race at once (tests and the synchronous fallback). */
export function simulate(snapshot: Snapshot, seed: number, buffer?: Float32Array): Race | null {
  const run = new RaceRun(snapshot, seed, buffer);
  run.advance(MAX_STEPS + 10);
  return run.status === "ok" ? run.result() : null;
}

// ——— Excitement ——————————————————————————————————————————————————————————
const HOLD = 15;

/**
 * Leader per step, with a little hysteresis: a new leader only counts once it
 * has stayed in front for a quarter second, so the display doesn't flicker.
 */
export function leaderTrack(race: Race): Int16Array {
  const out = new Int16Array(race.steps);
  let current = -1;
  let candidate = -1;
  let since = 0;
  for (let s = 0; s < race.steps; s++) {
    const base = s * race.count * 3;
    let best = -Infinity;
    let raw = 0;
    for (let i = 0; i < race.count; i++) {
      const p = progress(race.frames[base + i * 3], race.frames[base + i * 3 + 1]);
      if (p > best) {
        best = p;
        raw = i;
      }
    }
    if (s >= race.finishStep && race.finishStep >= 0) raw = race.winner;
    if (current < 0) current = raw;
    if (raw !== current) {
      if (raw !== candidate) {
        candidate = raw;
        since = s;
      } else if (s - since >= HOLD) {
        current = raw;
      }
    } else candidate = -1;
    out[s] = current;
  }
  return out;
}

export interface Excitement {
  score: number;
  leadChanges: number;
  comeback: boolean;
  closeFinish: boolean;
}

/** How thrilling a race is: lead changes, a late comeback, a tight finish. */
export function excitement(race: Race): Excitement {
  const track = leaderTrack(race);
  let leadChanges = 0;
  for (let s = 60; s < Math.min(race.finishStep, track.length); s++) if (track[s] !== track[s - 1]) leadChanges++;
  const late = track[Math.floor(race.finishStep * 0.8)] ?? race.winner;
  const comeback = late !== race.winner;
  const order = [...race.finishSteps].filter((v) => v >= 0).sort((a, b) => a - b);
  const closeFinish = race.count > 1 && order.length > 1 && order[1] - order[0] <= 40;
  const score = Math.min(leadChanges, 10) + (comeback ? 4 : 0) + (closeFinish ? 3 : 0);
  return { score, leadChanges, comeback, closeFinish };
}
