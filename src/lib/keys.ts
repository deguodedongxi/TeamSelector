import { useEffect, useRef, useSyncExternalStore } from "react";
import { useLottery } from "../store/lottery";
import { runNext } from "./flow";

export function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen();
  else void document.documentElement.requestFullscreen();
}

export function useFullscreen(): boolean {
  return useSyncExternalStore(
    (notify) => {
      document.addEventListener("fullscreenchange", notify);
      return () => document.removeEventListener("fullscreenchange", notify);
    },
    () => Boolean(document.fullscreenElement),
  );
}

export type Route = "main" | "stage" | "timer" | "auswertung";

export function useRoute(): Route {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener("hashchange", notify);
      return () => window.removeEventListener("hashchange", notify);
    },
    () => {
      const hash = window.location.hash.replace(/^#\/?/, "");
      return hash === "stage" || hash === "timer" || hash === "auswertung" ? hash : "main";
    },
  );
}

interface KeyOptions {
  /** Whether Weiter/Zurück keys drive the show (off while editing the setup). */
  flow: boolean;
  onFloating?: () => void;
}

/**
 * Keyboard for stage and control window. Presenter clickers send
 * PageDown/PageUp, so those work like the arrow keys.
 */
export function useShowKeys(options: KeyOptions) {
  const opts = useRef(options);
  opts.current = options;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      // Focused buttons keep their own Space/Enter behaviour.
      if (t.closest?.("input, textarea, select, button, a") || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const s = useLottery.getState();
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (opts.current.flow && [" ", "Enter", "ArrowRight", "PageDown"].includes(key)) {
        e.preventDefault();
        runNext();
      } else if (opts.current.flow && ["ArrowLeft", "PageUp"].includes(key)) {
        e.preventDefault();
        s.back();
      } else if (key === "t" && opts.current.flow) s.timerToggle();
      else if (key === "f") toggleFullscreen();
      else if (key === "m") s.update({ sound: !s.sound });
      else if (key === "p") opts.current.onFloating?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
