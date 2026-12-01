import { useEffect } from "react";
import { Backdrop } from "../components/Backdrop";
import { useFloatingTimer } from "../components/FloatingTimer";
import { Brand } from "../components/Header";
import { useShowKeys } from "../lib/keys";
import { stageFacts, useStageBeacon } from "../lib/sync";
import { useTimerEffects } from "../lib/useTimer";
import { parseVideoLink } from "../lib/videoLink";
import { useVideoFile } from "../lib/videoStore";
import { DEFAULT_TITLE, useLottery } from "../store/lottery";
import { LobbyScreen } from "./LobbyScreen";
import { RankingStage } from "./RankingStage";
import { ShowScreen } from "./ShowScreen";
import { VideoScreen } from "./VideoScreen";

/**
 * The window on the projector. Shows only what the audience should see and
 * owns everything that makes noise or moves: animations, video, timer sounds.
 */
export function StageView() {
  const phase = useLottery((s) => s.phase);
  const showTitle = useLottery((s) => s.showTitle);
  const videoOpen = useLottery((s) => s.videoOpen);
  const video = useLottery((s) => s.video);
  const file = useVideoFile(video.kind === "file" ? video.rev : null);
  const floating = useFloatingTimer();

  // The projector often has a different resolution or display scaling than
  // the laptop. Scale the whole stage with the window: the layout was designed
  // at 1440 × 900, and almost every size in the app is in rem, so setting the
  // root font size here grows text, spacing, the running order and the
  // animations together. Only this window is affected.
  useEffect(() => {
    const root = document.documentElement;
    const fit = () => {
      const scale = Math.min(window.innerWidth / 1440, window.innerHeight / 900);
      root.style.fontSize = `${Math.min(3, Math.max(0.7, scale)) * 16}px`;
    };
    fit();
    window.addEventListener("resize", fit);
    return () => {
      window.removeEventListener("resize", fit);
      root.style.fontSize = "";
    };
  }, []);

  useShowKeys({ flow: true, onFloating: floating.toggle });
  useStageBeacon();
  useTimerEffects(`${showTitle || DEFAULT_TITLE} · Bühne`);

  useEffect(() => {
    stageFacts.videoReady =
      video.kind === "file" ? Boolean(file.url) : video.kind === "link" ? Boolean(parseVideoLink(video.url)) : false;
  }, [video, file.url]);

  // While waiting, warm up the video so it starts without a pause.
  const preload = video.kind === "file" ? file.url : null;

  return (
    <div className="relative flex h-full flex-col overflow-hidden">
      <Backdrop />
      {(phase === "show" || phase === "ranking") && (
        <header className="relative z-10 flex items-center gap-4 px-6 py-5 md:px-10">
          <Brand />
        </header>
      )}
      {/* While the video plays, the stage underneath is unmounted: its
          animations (canvas, WebGL, race simulations) would otherwise keep
          running invisibly and steal the time the video needs, so it stutters.
          The show state lives in the store, so it comes back unchanged. */}
      {!videoOpen && (
        <main className="relative z-10 flex min-h-0 flex-1 flex-col px-6 pb-8 md:px-10">
          {phase === "ranking" ? <RankingStage /> : phase === "show" ? <ShowScreen /> : <LobbyScreen />}
        </main>
      )}
      {videoOpen && <VideoScreen fileUrl={file.url} missing={file.missing} />}
      {!videoOpen && preload && <video src={preload} preload="auto" muted hidden />}
      {floating.portal}
    </div>
  );
}
