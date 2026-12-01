import { cn } from "../lib/cn";
import { useTimerView } from "../lib/useTimer";

interface TimerDisplayProps {
  /** "lg" on stage, "md" in the control window. */
  size?: "lg" | "md";
  className?: string;
}

/** Read-only timer. All windows show the same time because it lives in the store. */
export function TimerDisplay({ size = "lg", className }: TimerDisplayProps) {
  const v = useTimerView();
  if (!v.active) return null;

  const state = v.over ? "Zeit ist um" : v.status === "paused" ? "pausiert" : v.status === "idle" ? "bereit" : "";

  return (
    <div className={cn("w-full", size === "lg" && "mt-8 max-w-md", className)}>
      <p className={cn("font-bold", size === "lg" ? "text-lg" : "text-sm", v.over ? "text-error" : "text-ink-soft")}>
        Pitch
        {state && ` · ${state}`}
      </p>
      <p
        className={cn(
          "leading-none font-extrabold tabular-nums",
          size === "lg" ? "text-[clamp(3.5rem,8vw,6.5rem)]" : "text-display-2xl",
          v.over ? "animate-pulse text-error" : v.warn ? "text-orange" : "",
        )}
      >
        {v.text}
      </p>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-line">
        <div
          className={cn(
            "h-full rounded-full transition-[width] duration-200 ease-linear",
            v.over ? "bg-error" : v.warn ? "bg-orange" : "bg-accent",
          )}
          style={{ width: v.over ? "100%" : `${v.progress * 100}%` }}
        />
      </div>
    </div>
  );
}
