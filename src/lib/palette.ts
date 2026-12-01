export const DEFAULT_ACCENT = "#0B6CD4";

// Warm, friendly marble colours. The accent always leads.
const BASE = ["#0B6CD4", "#FF8A1F", "#7A5AF8", "#0FA3A3", "#F2B600", "#E64980", "#D9566B", "#2FA36B", "#B25FC9", "#C97B4A"];

export function teamPalette(accent: string): string[] {
  const a = accent.toUpperCase();
  return [accent, ...BASE.filter((c) => c.toUpperCase() !== a)];
}

export function teamColor(index: number, accent: string): string {
  const p = teamPalette(accent);
  return p[index % p.length];
}

/** Mixes a hex colour with white; amount 0 = unchanged, 1 = white. */
export function lighten(hex: string, amount: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  const mix = (v: number) => Math.round(v + (255 - v) * amount);
  return `rgb(${mix((n >> 16) & 255)}, ${mix((n >> 8) & 255)}, ${mix(n & 255)})`;
}

export function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) return "#FFFFFF";
  const n = parseInt(m[1], 16);
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
  return L > 0.42 ? "#191919" : "#FFFFFF";
}

export function initials(name: string): string {
  const words = name.trim().split(/[\s\-_]+/).filter((w) => /^[\p{L}\p{N}]/u.test(w));
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}
