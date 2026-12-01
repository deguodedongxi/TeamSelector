import { useEffect, useRef, useState } from "react";
import { stageFacts } from "../lib/sync";
import { embedUrl, parseVideoLink } from "../lib/videoLink";
import { useLottery } from "../store/lottery";

interface VideoScreenProps {
  /** Object URL of the uploaded file, when the video is a file. */
  fileUrl: string | null;
  missing: boolean;
}

/** The video, edge to edge over the stage. Tells the store when it has finished. */
export function VideoScreen({ fileUrl, missing }: VideoScreenProps) {
  const video = useLottery((s) => s.video);
  const sound = useLottery((s) => s.sound);
  const cmd = useLottery((s) => s.videoCmd);
  const videoFinished = useLottery((s) => s.videoFinished);

  const link = video.kind === "link" ? parseVideoLink(video.url) : null;
  const src = video.kind === "file" ? fileUrl : link?.type === "file" ? link.url : null;
  const embed = link && link.type !== "file" ? link : null;

  const player = useRef<HTMLVideoElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  // Sound is fixed when the video starts; toggling it mid-video would restart an embed.
  const [muted] = useState(!sound);

  const post = (message: unknown) => frame.current?.contentWindow?.postMessage(JSON.stringify(message), "*");

  // Start playback. Browsers refuse sound before the window has had a click
  // or key press; then play muted rather than not at all.
  useEffect(() => {
    const el = player.current;
    if (!el || !src) return;
    stageFacts.videoMuted = muted;
    el.muted = muted;
    el.play().catch(() => {
      el.muted = true;
      stageFacts.videoMuted = true;
      el.play().catch(() => {});
    });
    return () => {
      stageFacts.videoMuted = false;
    };
  }, [src, attempt, muted]);

  // Embedded players report their end through postMessage.
  useEffect(() => {
    if (!embed) return;
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      let data: { event?: string; info?: unknown } | null = null;
      try {
        data = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
      } catch {
        return;
      }
      if (!data) return;
      const info = data.info as { playerState?: number } | number | null | undefined;
      const state = typeof info === "number" ? info : info?.playerState;
      if (embed.type === "youtube" && (data.event === "onStateChange" || data.event === "infoDelivery") && state === 0) {
        videoFinished();
      }
      if (embed.type === "vimeo") {
        if (data.event === "ready") post({ method: "addEventListener", value: "ended" });
        if (data.event === "ended" || data.event === "finish") videoFinished();
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [embed?.type, embed?.id, videoFinished]);

  // Commands from the control window. Ignore the one that was already there on mount.
  const seen = useRef(cmd?.seq ?? 0);
  useEffect(() => {
    if (!cmd || cmd.seq === seen.current) return;
    seen.current = cmd.seq;
    const el = player.current;
    if (cmd.action === "restart") {
      if (el) {
        el.currentTime = 0;
        void el.play().catch(() => {});
      } else setAttempt((a) => a + 1);
    } else if (el) {
      if (cmd.action === "pause") el.pause();
      else void el.play().catch(() => {});
    } else if (embed?.type === "youtube") {
      post({ event: "command", func: cmd.action === "pause" ? "pauseVideo" : "playVideo", args: [] });
    } else if (embed?.type === "vimeo") {
      post({ method: cmd.action });
    }
  }, [cmd, embed?.type]);

  const problem =
    video.kind === "file" && missing
      ? "Die Videodatei wurde nicht gefunden. Bitte im Setup neu auswählen."
      : video.kind === "link" && !link
        ? "Der Video-Link ist ungültig."
        : failed
          ? "Das Video konnte nicht geladen werden."
          : "";

  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-black">
      {problem ? (
        <p className="max-w-2xl px-8 text-center text-3xl font-bold text-white">
          {problem} <span className="mt-4 block text-xl font-medium">Mit Pfeil rechts geht es zurück.</span>
        </p>
      ) : src ? (
        <video
          ref={player}
          key={attempt}
          src={src}
          playsInline
          className="size-full object-contain"
          onEnded={videoFinished}
          onError={() => setFailed(true)}
        />
      ) : embed ? (
        <iframe
          ref={frame}
          key={attempt}
          src={embedUrl(embed, { autoplay: true, muted })}
          title="Intro-Video"
          allow="autoplay; fullscreen; encrypted-media"
          className="size-full border-0"
          onLoad={() => {
            if (embed.type !== "youtube") return;
            // Ask the YouTube player to report its state changes to us.
            post({ event: "listening", id: 1, channel: "widget" });
            post({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" });
          }}
        />
      ) : null}
    </div>
  );
}
