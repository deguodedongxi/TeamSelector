import { useEffect } from "react";
import { useLottery, type TimerState } from "../store/lottery";
import { gong, warnBeep } from "./sound";
import { onTick, useNow } from "./ticker";

/** Remaining milliseconds; negative once the time is over. */
export function timerLeft(t: TimerState, now = Date.now()): number {
  return t.status === "running" ? t.endsAt - now : t.leftMs;
}

/** "04:59" while time is left, "+00:42" once it is over. */
export function formatClock(leftMs: number): string {
  const over = leftMs <= 0;
  const sec = over ? Math.floor(-leftMs / 1000) : Math.ceil(leftMs / 1000);
  const text = `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`;
  return over ? `+${text}` : text;
}

export function useTimerView() {
  const timer = useLottery((s) => s.timer);
  const warnSeconds = useLottery((s) => s.warnSeconds);
  const now = useNow();
  const left = timerLeft(timer, now);
  const active = timer.totalMs > 0;
  const over = active && left <= 0;
  return {
    active,
    status: timer.status,
    left,
    over,
    warn: active && !over && warnSeconds > 0 && left <= warnSeconds * 1000,
    text: formatClock(left),
    progress: active ? Math.min(1, Math.max(0, left / timer.totalMs)) : 0,
  };
}

/**
 * Stage window only: warning beep, gong at zero and a countdown in the tab
 * title, so the time is visible even while another tab is in front.
 */
export function useTimerEffects(baseTitle: string) {
  useEffect(() => {
    let key = "";
    let prev = 0;
    const check = () => {
      const s = useLottery.getState();
      const t = s.timer;
      if (!t.totalMs || !s.onStage) {
        key = "";
        document.title = baseTitle;
        return;
      }
      const left = timerLeft(t);
      const team = s.teams.find((x) => x.id === s.order[s.current])?.name ?? "";
      const clock = formatClock(left);
      document.title = left <= 0 ? `⏰ ${clock} Zeit ist um · ${team}` : `⏱ ${clock} · ${team}`;

      // A new team or a reset starts a fresh comparison, so nothing rings
      // again after a reload or when time is added.
      const nextKey = `${s.current}/${t.totalMs}`;
      if (nextKey !== key || t.status !== "running") {
        key = nextKey;
        prev = left;
        return;
      }
      const warnMs = s.warnSeconds * 1000;
      if (warnMs > 0 && prev > warnMs && left <= warnMs && left > 0) warnBeep();
      if (prev > 0 && left <= 0) gong();
      prev = left;
    };
    check();
    const stop = onTick(check);
    return () => {
      stop();
      document.title = baseTitle;
    };
  }, [baseTitle]);
}
