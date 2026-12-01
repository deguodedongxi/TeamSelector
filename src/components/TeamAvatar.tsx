import { cn } from "../lib/cn";
import { initials, readableOn } from "../lib/palette";

interface TeamAvatarProps {
  name: string;
  color: string;
  /** Size the avatar through font-size, e.g. `text-[5rem]` = 5rem diameter. */
  className?: string;
}

export function TeamAvatar({ name, color, className }: TeamAvatarProps) {
  return (
    <span
      aria-hidden
      className={cn("inline-flex size-[1em] shrink-0 items-center justify-center rounded-full text-[2.5rem] leading-none", className)}
      style={{ backgroundColor: color, color: readableOn(color) }}
    >
      <span className="text-[0.38em] font-extrabold">{initials(name)}</span>
    </span>
  );
}
