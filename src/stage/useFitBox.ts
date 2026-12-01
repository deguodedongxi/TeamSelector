import { useEffect, useRef, useState } from "react";

/** Largest box with the given aspect ratio (w / h) that fits the element. */
export function useFitBox(aspect: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const { width, height } = el.getBoundingClientRect();
      if (width <= 0 || height <= 0) return;
      const w = Math.min(width, height * aspect);
      setBox({ w: Math.floor(w), h: Math.floor(w / aspect) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  return { ref, box };
}

export interface ThemeColors {
  surface: string;
  ink: string;
  inkSoft: string;
  line: string;
  accent: string;
}

export function readTheme(): ThemeColors {
  const cs = getComputedStyle(document.documentElement);
  const get = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    surface: get("--app-surface", "#ffffff"),
    ink: get("--app-ink", "#191919"),
    inkSoft: get("--app-ink-soft", "#666666"),
    line: get("--app-line", "#eadfd5"),
    accent: get("--accent", "#E20074"),
  };
}
