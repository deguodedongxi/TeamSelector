import { useMemo } from "react";
import { useLottery, type LotteryState } from "../store/lottery";
import { teamColor } from "./palette";
import { rankAll } from "./scoring";
import type { StageTeam } from "../stage/types";

export interface Step {
  /** What "Weiter" does right now. */
  label: string;
  run: (() => void) | null;
}

/**
 * The one place that decides what "Weiter" means. The control button, the
 * keyboard in both windows and the presenter clicker all go through this.
 */
export function nextStep(s: LotteryState): Step {
  const n = s.order.length;
  if (s.phase === "setup") {
    const ready = s.teams.filter((t) => t.name.trim()).length >= 2;
    return { label: "Präsentation starten", run: ready ? s.openLobby : null };
  }
  // While the video plays, "Weiter" (or the clicker) just closes it again.
  if (s.videoOpen) return { label: "Video beenden", run: s.closeVideo };
  if (s.phase === "ranking") {
    // Places are revealed from the last one up to the winner.
    const rows = rankAll(s.jury).rows;
    if (s.rankShown >= rows.length) return { label: "Ranking komplett", run: null };
    return { label: `Platz ${rows[rows.length - 1 - s.rankShown].place} zeigen`, run: s.revealRank };
  }
  if (s.phase === "lobby") return { label: "Zur Auslosung", run: s.beginDraw };

  if (s.current >= n) return { label: "Fertig", run: null };
  if (s.drawing) return { label: "Ziehung läuft", run: null };

  if (s.onStage) {
    if (s.mode === "step" && s.revealed < n) return { label: "Nächstes Team ziehen", run: s.startDraw };
    return { label: s.current >= n - 1 ? "Abschließen" : "Nächstes Team", run: s.nextTeam };
  }

  if (s.mode === "all") {
    if (s.revealed < n) return { label: s.revealed === 0 ? "Auslosung starten" : "Weiter ziehen", run: s.startDraw };
    return { label: "Präsentationen starten", run: s.startPitch };
  }
  if (s.revealed === 0) return { label: "Erstes Team ziehen", run: s.startDraw };
  return { label: "Pitch starten", run: s.startPitch };
}

/** Short description of what is on stage right now. */
export function nowLabel(s: LotteryState): string {
  const n = s.order.length;
  if (s.phase === "setup") return "Einstellungen";
  if (s.phase === "lobby") return "Lobby";
  if (s.phase === "ranking") {
    const n = rankAll(s.jury).rows.length;
    return s.rankShown === 0 ? "Ranking: bereit" : `Ranking: ${s.rankShown} von ${n} Plätzen gezeigt`;
  }
  if (s.videoOpen) return "Video läuft";
  if (s.current >= n) return "Alle Teams haben präsentiert";
  if (s.drawing) return `Ziehung für Startplatz ${s.revealed + 1}`;
  const name = (i: number) => s.teams.find((t) => t.id === s.order[i])?.name ?? "";
  if (s.onStage) return `Pitch: ${name(s.current)}`;
  if (s.revealed === 0) return "Bereit zur Auslosung";
  if (s.lastReveal === 2) return `Gezogen: ${name(s.revealed - 2)}, danach ${name(s.revealed - 1)}`;
  return `Gezogen: ${name(s.revealed - 1)}`;
}

let lastRun = 0;

/** Runs "Weiter". Ignores a second trigger within a moment (double clicks). */
export function runNext() {
  const now = Date.now();
  if (now - lastRun < 350) return;
  const step = nextStep(useLottery.getState());
  if (!step.run) return;
  lastRun = now;
  step.run();
}

/** Teams with their colours plus everything the running-order board needs. */
export function useLineup() {
  const teams = useLottery((s) => s.teams);
  const accent = useLottery((s) => s.accent);
  const order = useLottery((s) => s.order);
  const revealed = useLottery((s) => s.revealed);
  const current = useLottery((s) => s.current);
  const onStage = useLottery((s) => s.onStage);
  const drawing = useLottery((s) => s.drawing);
  const mode = useLottery((s) => s.mode);
  const lastReveal = useLottery((s) => s.lastReveal);

  const lookup = useMemo(() => {
    const map = new Map<string, StageTeam>();
    teams.forEach((t, i) => map.set(t.id, { id: t.id, name: t.name, color: teamColor(i, accent) }));
    return map;
  }, [teams, accent]);

  const remaining = useMemo(
    () => order.slice(revealed).flatMap((id) => lookup.get(id) ?? []),
    [order, revealed, lookup],
  );

  const n = order.length;
  const done = n > 0 && current >= n;
  const at = (i: number) => lookup.get(order[i]);
  const slots = order.map((_, i) => (i < revealed ? (at(i) ?? null) : null));
  // After a double reveal the highlight goes to the winner, not to the last place.
  const newest = revealed - lastReveal;
  const activeIndex = done || drawing ? -1 : onStage ? current : newest;
  const doneBefore = done ? n : onStage ? current : mode === "all" ? 0 : drawing ? revealed : Math.max(0, newest);

  return { at, remaining, slots, activeIndex, doneBefore, activeLabel: onStage ? "jetzt" : "neu", done, lastReveal };
}
