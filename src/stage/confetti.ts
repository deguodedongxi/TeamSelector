import confetti from "canvas-confetti";

export function burst(colors: string[]) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const shared = { colors, disableForReducedMotion: true, ticks: 220, scalar: 1.15 };
  void confetti({ ...shared, particleCount: 90, spread: 80, origin: { x: 0.5, y: 0.55 }, startVelocity: 48 });
  void confetti({ ...shared, particleCount: 50, angle: 60, spread: 60, origin: { x: 0, y: 0.75 } });
  void confetti({ ...shared, particleCount: 50, angle: 120, spread: 60, origin: { x: 1, y: 0.75 } });
}
