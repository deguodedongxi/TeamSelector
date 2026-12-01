export type VideoLink =
  | { type: "youtube"; id: string }
  | { type: "vimeo"; id: string }
  | { type: "file"; url: string };

/** Recognises YouTube and Vimeo links; any other http(s) URL counts as a video file. */
export function parseVideoLink(raw: string): VideoLink | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(url.protocol)) return null;
  const host = url.hostname.replace(/^(www|m)\./, "");
  const parts = url.pathname.split("/").filter(Boolean);

  if (host === "youtu.be" && parts[0]) return { type: "youtube", id: parts[0] };
  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const id = url.searchParams.get("v") ?? (["embed", "shorts", "live"].includes(parts[0]) ? parts[1] : null);
    return id ? { type: "youtube", id } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = parts.find((p) => /^\d+$/.test(p));
    return id ? { type: "vimeo", id } : null;
  }
  return { type: "file", url: url.href };
}

export function embedUrl(link: VideoLink, opts: { autoplay: boolean; muted: boolean }): string {
  const on = (v: boolean) => (v ? "1" : "0");
  if (link.type === "youtube") {
    const q = new URLSearchParams({
      autoplay: on(opts.autoplay),
      mute: on(opts.muted),
      rel: "0",
      playsinline: "1",
      enablejsapi: "1",
      origin: window.location.origin,
    });
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(link.id)}?${q}`;
  }
  if (link.type === "vimeo") {
    const q = new URLSearchParams({
      autoplay: on(opts.autoplay),
      muted: on(opts.muted),
      title: "0",
      byline: "0",
      portrait: "0",
      api: "1",
    });
    return `https://player.vimeo.com/video/${encodeURIComponent(link.id)}?${q}`;
  }
  return link.url;
}

export function describeLink(link: VideoLink | null): string {
  if (!link) return "Das ist kein gültiger Link.";
  if (link.type === "youtube") return "YouTube-Video erkannt. Am Veranstaltungsort wird Internet gebraucht.";
  if (link.type === "vimeo") return "Vimeo-Video erkannt. Am Veranstaltungsort wird Internet gebraucht.";
  return "Wird als Videodatei abgespielt. Am Veranstaltungsort wird Internet gebraucht.";
}
