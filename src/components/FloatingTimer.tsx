import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { stageFacts } from "../lib/sync";
import { useNow } from "../lib/ticker";
import { useTimerView } from "../lib/useTimer";
import { DEFAULT_TITLE, useLottery } from "../store/lottery";

/**
 * Compact timer for the floating window. Fills whatever window it is in, so
 * the same component serves the picture-in-picture window and the popup.
 */
export function FloatingTimerBody() {
  const v = useTimerView();
  const now = useNow();
  const onStage = useLottery((s) => s.onStage);
  const eventTitle = useLottery((s) => s.eventTitle);
  const showTitle = useLottery((s) => s.showTitle);
  const team = useLottery((s) => s.teams.find((t) => t.id === s.order[s.current])?.name ?? "");

  if (!onStage || !v.active) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-1 bg-surface p-3 text-center text-ink">
        <p className="text-[6vw] text-ink-soft">{eventTitle || showTitle || DEFAULT_TITLE}</p>
        <p className="text-[18vw] leading-none font-extrabold tabular-nums">
          {new Date(now).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}
        </p>
        <p className="text-[5vw] text-ink-soft">Der Timer erscheint beim nächsten Pitch</p>
      </div>
    );
  }

  // Blink between two solid fills once the time is over: readable from the back row.
  const flash = v.over && Math.floor(now / 500) % 2 === 0;

  return (
    <div
      className={cn(
        "flex h-screen flex-col items-center justify-center p-3 text-center",
        v.over ? (flash ? "bg-error text-white" : "bg-grey-90 text-white") : "bg-surface text-ink",
      )}
    >
      <p className="max-w-full truncate text-[6vw] font-bold">
        {team} · Pitch
        {v.status !== "running" && !v.over && " · pausiert"}
      </p>
      <p className={cn("text-[26vw] leading-none font-extrabold tabular-nums", v.warn && "text-orange")}>{v.text}</p>
      {v.over ? (
        <p className="text-[8vw] font-extrabold">Zeit ist um</p>
      ) : (
        <div className="mt-2 h-[2.5vw] w-full overflow-hidden rounded-full bg-line">
          <div
            className={cn("h-full rounded-full", v.warn ? "bg-orange" : "bg-accent")}
            style={{ width: `${v.progress * 100}%` }}
          />
        </div>
      )}
    </div>
  );
}

interface PipApi {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}

function copyStyles(target: Document) {
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const style = target.createElement("style");
      style.textContent = Array.from(sheet.cssRules, (r) => r.cssText).join("\n");
      target.head.appendChild(style);
    } catch {
      if (!sheet.href) continue;
      const link = target.createElement("link");
      link.rel = "stylesheet";
      link.href = sheet.href;
      target.head.appendChild(link);
    }
  }
}

/**
 * A small always-on-top timer window (Document Picture-in-Picture). It stays
 * visible over other tabs and apps, so a team can show its own demo site while
 * everyone still sees the clock. Browsers without the API get a plain popup.
 */
export function useFloatingTimer() {
  const [win, setWin] = useState<Window | null>(null);
  const accent = useLottery((s) => s.accent);
  const dark = useLottery((s) => s.dark);

  const toggle = useCallback(async () => {
    if (win) {
      win.close();
      return;
    }
    const api = (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture;
    if (!api) {
      window.open("#/timer", "pitch-lotterie-timer", "popup,width=400,height=240");
      return;
    }
    try {
      const pip = await api.requestWindow({ width: 400, height: 240 });
      copyStyles(pip.document);
      pip.document.title = "Pitch-Timer";
      pip.addEventListener("pagehide", () => setWin(null));
      setWin(pip);
    } catch {
      // Needs a click or key press in this window; the caller's button provides one.
    }
  }, [win]);

  useEffect(() => {
    stageFacts.floating = Boolean(win);
    if (!win) return;
    const root = win.document.documentElement;
    root.style.setProperty("--accent", accent);
    root.dataset.stage = dark ? "dark" : "light";
  }, [win, accent, dark]);

  useEffect(() => () => win?.close(), [win]);

  return {
    open: Boolean(win),
    toggle,
    portal: win ? createPortal(<FloatingTimerBody />, win.document.body) : null,
  };
}
