import { create } from "zustand";
import { persist } from "zustand/middleware";
import { shuffle } from "../lib/shuffle";
import { DEFAULT_ACCENT } from "../lib/palette";
import { emptyScore, rankAll, type JurySheet } from "../lib/scoring";

export const DEFAULT_TITLE = "Pitch-Lotterie";
export const STORAGE_KEY = "pitch-lotterie-v1";

export type Mode = "all" | "step";
export type Phase = "setup" | "lobby" | "show" | "ranking";

export interface Team {
  id: string;
  name: string;
}

export interface VideoSetting {
  kind: "none" | "file" | "link";
  /** File name, for display only. The file itself lives in IndexedDB. */
  name: string;
  url: string;
  /** Changes whenever a new file is stored, so open windows reload it. */
  rev: number;
}

/**
 * The timer is stored as timestamps, not as a ticking number: every window
 * (stage, control, floating) derives the same remaining time from the clock.
 */
export interface TimerState {
  status: "idle" | "running" | "paused";
  /** Wall-clock end while running. Past this point the timer counts overtime. */
  endsAt: number;
  /** Remaining time while idle or paused. */
  leftMs: number;
  /** 0 = no timer for this segment. */
  totalMs: number;
}

export interface VideoCommand {
  action: "play" | "pause" | "restart";
  seq: number;
}

interface Settings {
  mode: Mode;
  sound: boolean;
  pitchSeconds: number;
  warnSeconds: number;
  timerAutoStart: boolean;
  /** Optional "HH:MM" shown as a countdown in the lobby. */
  startTime: string;
  video: VideoSetting;
  /** Name of the event, the small line above the title. */
  eventTitle: string;
  /** Big title in the lobby, the header and the browser tab. */
  showTitle: string;
  /** Highest score one jury member can give per criterion. */
  maxPoints: number;
  /** Number of jury members. The Excel holds their summed points per criterion. */
  juryCount: number;
  /** Up to two logos as data URLs, shown side by side. Either slot may be empty. */
  logos: [string | null, string | null];
  accent: string;
  dark: boolean;
}

export interface LotteryState extends Settings {
  teams: Team[];
  phase: Phase;
  /** Full running order (team ids), fixed the moment the draw screen opens. */
  order: string[];
  /** How many places of `order` have been revealed so far. */
  revealed: number;
  /** Index of the team on stage; -1 = nobody yet, order.length = finished. */
  current: number;
  /** Set while the stage animates a draw. */
  drawing: { id: string; seq: number } | null;
  /** True while `current` is pitching. */
  onStage: boolean;
  /** 2 when the last draw settled both remaining places at once, else 1. */
  lastReveal: 1 | 2;
  timer: TimerState;
  /** The video plays over whatever is on stage; the show underneath keeps its state. */
  videoOpen: boolean;
  videoCmd: VideoCommand | null;
  /** One sheet per jury member. Kept when the show is reset. */
  jury: JurySheet[];
  /** How many places of the ranking the stage shows, counted from the last. */
  rankShown: number;
  /** Where the stage returns to when the ranking is closed. */
  phaseBefore: Phase;

  addTeams: (names: string[]) => void;
  renameTeam: (id: string, name: string) => void;
  removeTeam: (id: string) => void;
  clearTeams: () => void;
  update: (patch: Partial<Settings>) => void;

  openLobby: () => void;
  openVideo: () => void;
  closeVideo: () => void;
  videoFinished: () => void;
  sendVideo: (action: VideoCommand["action"]) => void;
  beginDraw: () => void;
  startDraw: () => void;
  reveal: () => void;
  startPitch: () => void;
  nextTeam: () => void;
  back: () => void;
  backToSetup: () => void;

  timerToggle: () => void;
  timerReset: () => void;
  timerAdjust: (deltaMs: number) => void;

  addJurySheets: (sheets: Omit<JurySheet, "id">[]) => void;
  /** A new upload replaces everything from the previous one. */
  replaceJury: (sheets: Omit<JurySheet, "id">[]) => void;
  setJuryScore: (sheetId: string, teamId: string, criterion: number, value: number | null) => void;
  setJuryNote: (sheetId: string, teamId: string, note: string) => void;
  renameJuror: (sheetId: string, juror: string) => void;
  removeJurySheet: (sheetId: string) => void;
  showRanking: () => void;
  revealRank: () => void;
  revealAllRanks: () => void;
  hideRanking: () => void;
}

// crypto.randomUUID only exists on HTTPS or localhost; the app also runs from
// plain http:// addresses in the local network. getRandomValues works everywhere.
const newId = () => {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

const NO_TIMER: TimerState = { status: "idle", endsAt: 0, leftMs: 0, totalMs: 0 };
const NO_VIDEO: VideoSetting = { kind: "none", name: "", url: "", rev: 0 };

function freshTimer(seconds: number, autoStart: boolean): TimerState {
  const totalMs = Math.max(0, Math.round(seconds * 1000));
  if (!totalMs) return NO_TIMER;
  return autoStart
    ? { status: "running", endsAt: Date.now() + totalMs, leftMs: totalMs, totalMs }
    : { status: "idle", endsAt: 0, leftMs: totalMs, totalMs };
}

const RESET_SHOW = {
  order: [] as string[],
  revealed: 0,
  current: -1,
  drawing: null,
  onStage: false,
  lastReveal: 1 as 1 | 2,
  timer: NO_TIMER,
  videoOpen: false,
  videoCmd: null,
};

export const useLottery = create<LotteryState>()(
  persist(
    (set, get) => ({
      teams: [],
      mode: "all",
      sound: true,
      pitchSeconds: 300,
      warnSeconds: 60,
      timerAutoStart: false,
      startTime: "",
      video: NO_VIDEO,
      eventTitle: "Hackathon",
      showTitle: DEFAULT_TITLE,
      maxPoints: 5,
      juryCount: 6,
      jury: [],
      rankShown: 0,
      phaseBefore: "lobby",
      logos: [null, null],
      accent: DEFAULT_ACCENT,
      dark: false,
      phase: "setup",
      ...RESET_SHOW,

      addTeams: (names) =>
        set((s) => ({
          teams: [
            ...s.teams,
            ...names
              .map((n) => n.trim())
              .filter(Boolean)
              .map((name) => ({ id: newId(), name })),
          ],
        })),
      renameTeam: (id, name) =>
        set((s) => ({ teams: s.teams.map((t) => (t.id === id ? { ...t, name } : t)) })),
      removeTeam: (id) => set((s) => ({ teams: s.teams.filter((t) => t.id !== id) })),
      clearTeams: () => set({ teams: [] }),
      update: (patch) => set(patch),

      openLobby: () => {
        const teams = get().teams.filter((t) => t.name.trim());
        if (teams.length < 2) return;
        set({ teams, phase: "lobby", ...RESET_SHOW });
      },
      // Not while a draw animates: covering the stage would stall it.
      openVideo: () =>
        set((s) => (s.video.kind === "none" || s.drawing || s.phase === "setup" ? s : { videoOpen: true, videoCmd: null })),
      closeVideo: () => set({ videoOpen: false, videoCmd: null }),
      // When the video ends, the stage simply shows what was there before.
      videoFinished: () => set((s) => (s.videoOpen ? { videoOpen: false, videoCmd: null } : s)),
      sendVideo: (action) => set({ videoCmd: { action, seq: Date.now() } }),
      // The order is shuffled only here, so team edits made while the lobby is
      // up still count.
      beginDraw: () => {
        const teams = get().teams.filter((t) => t.name.trim());
        set({ teams, phase: "show", ...RESET_SHOW, order: shuffle(teams.map((t) => t.id)) });
      },
      startDraw: () =>
        set((s) => {
          if (s.phase !== "show" || s.drawing || s.videoOpen || s.revealed >= s.order.length) return s;
          return { drawing: { id: s.order[s.revealed], seq: Date.now() }, onStage: false, timer: NO_TIMER };
        }),
      reveal: () =>
        set((s) => {
          if (!s.drawing) return s;
          // With two teams left, one draw settles both: the loser takes the last place.
          const count = s.order.length - s.revealed === 2 ? 2 : 1;
          return {
            drawing: null,
            revealed: s.revealed + count,
            lastReveal: count,
            current: s.mode === "step" ? s.revealed : s.current,
          };
        }),
      startPitch: () =>
        set((s) => {
          if (s.phase !== "show" || s.drawing || s.revealed === 0) return s;
          return {
            // In step mode the newest draw pitches; after a double reveal that is
            // the winner of the last race, not the team that came last.
            current: s.mode === "all" ? 0 : s.revealed - s.lastReveal,
            onStage: true,
            timer: freshTimer(s.pitchSeconds, s.timerAutoStart),
          };
        }),
      nextTeam: () =>
        set((s) => {
          const current = s.current + 1;
          if (current >= s.order.length) return { current: s.order.length, onStage: false, timer: NO_TIMER };
          return { current, onStage: true, timer: freshTimer(s.pitchSeconds, s.timerAutoStart) };
        }),
      back: () => set((s) => (s.videoOpen ? { videoOpen: false, videoCmd: null } : s)),
      backToSetup: () => set({ phase: "setup", ...RESET_SHOW }),

      timerToggle: () =>
        set((s) => {
          const t = s.timer;
          if (!t.totalMs) return s;
          if (t.status === "running") return { timer: { ...t, status: "paused", leftMs: t.endsAt - Date.now() } };
          return { timer: { ...t, status: "running", endsAt: Date.now() + t.leftMs } };
        }),
      timerReset: () =>
        set((s) => (s.timer.totalMs ? { timer: { ...s.timer, status: "idle", endsAt: 0, leftMs: s.timer.totalMs } } : s)),
      addJurySheets: (sheets) => set((s) => ({ jury: [...s.jury, ...sheets.map((sh) => ({ ...sh, id: newId() }))] })),
      replaceJury: (sheets) => set({ jury: sheets.map((sh) => ({ ...sh, id: newId() })), rankShown: 0 }),
      setJuryScore: (sheetId, teamId, criterion, value) =>
        set((s) => ({
          jury: s.jury.map((sh) => {
            if (sh.id !== sheetId) return sh;
            const score = sh.scores[teamId] ?? emptyScore();
            const points = score.points.map((p, i) => (i === criterion ? value : p));
            return { ...sh, scores: { ...sh.scores, [teamId]: { ...score, points } } };
          }),
        })),
      setJuryNote: (sheetId, teamId, note) =>
        set((s) => ({
          jury: s.jury.map((sh) =>
            sh.id === sheetId ? { ...sh, scores: { ...sh.scores, [teamId]: { ...(sh.scores[teamId] ?? emptyScore()), note } } } : sh,
          ),
        })),
      renameJuror: (sheetId, juror) => set((s) => ({ jury: s.jury.map((sh) => (sh.id === sheetId ? { ...sh, juror } : sh)) })),
      removeJurySheet: (sheetId) => set((s) => ({ jury: s.jury.filter((sh) => sh.id !== sheetId) })),
      // The ranking is a stage phase of its own and works from any phase,
      // also straight from the setup; only a running draw has to finish first.
      showRanking: () =>
        set((s) =>
          s.drawing
            ? s
            : { phaseBefore: s.phase === "ranking" ? s.phaseBefore : s.phase, phase: "ranking", rankShown: 0, videoOpen: false },
        ),
      revealRank: () =>
        set((s) => ({ rankShown: Math.min(s.rankShown + 1, rankAll(s.jury).rows.length) })),
      revealAllRanks: () => set((s) => ({ rankShown: rankAll(s.jury).rows.length })),
      hideRanking: () => set((s) => (s.phase === "ranking" ? { phase: s.phaseBefore, rankShown: 0 } : s)),

      timerAdjust: (deltaMs) =>
        set((s) => {
          const t = s.timer;
          if (!t.totalMs) return s;
          return t.status === "running"
            ? { timer: { ...t, endsAt: t.endsAt + deltaMs } }
            : { timer: { ...t, leftMs: t.leftMs + deltaMs } };
        }),
    }),
    {
      name: STORAGE_KEY,
      version: 5,
      migrate: (persisted, version) => {
        const old = (persisted ?? {}) as Record<string, unknown>;
        if (version < 2) {
          const minutes = Number(old.timerMinutes);
          if (minutes > 0) old.pitchSeconds = minutes * 60;
          delete old.timerMinutes;
          // A draw that was running in the old single-window app can't be resumed.
          if (old.phase === "show") Object.assign(old, { phase: "setup", ...RESET_SHOW });
        }
        if (version < 3) {
          // Q&A and the video phase are gone; the video is now an overlay.
          if (old.phase === "video") old.phase = "lobby";
          for (const key of ["qaSeconds", "segment", "videoAutoAdvance", "videoEnded"]) delete old[key];
          Object.assign(old, { lastReveal: 1, videoOpen: false });
        }
        if (version < 4) {
          // The Excel now holds the summed points of all jury members.
          Object.assign(old, { maxPoints: 5, juryCount: 6 });
        }
        if (version < 5) {
          // Two free logo slots replace the fixed mark plus partner logo; the
          // marble race is the only draw animation left.
          old.logos = [typeof old.partnerLogo === "string" ? old.partnerLogo : null, null];
          if (String(old.accent).toUpperCase() === "#E20074") old.accent = DEFAULT_ACCENT;
          for (const key of ["partnerLogo", "partnerName", "animation"]) delete old[key];
        }
        return old as unknown as LotteryState;
      },
    },
  ),
);
