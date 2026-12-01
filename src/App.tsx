import { useEffect } from "react";
import { DEFAULT_TITLE, useLottery } from "./store/lottery";
import { setSoundEnabled } from "./lib/sound";
import { useRoute, useShowKeys } from "./lib/keys";
import { useStorageSync } from "./lib/sync";
import { Backdrop } from "./components/Backdrop";
import { FloatingTimerBody, useFloatingTimer } from "./components/FloatingTimer";
import { Header } from "./components/Header";
import { ControlScreen } from "./screens/ControlScreen";
import { ResultsScreen } from "./screens/ResultsScreen";
import { SetupScreen } from "./screens/SetupScreen";
import { StageView } from "./screens/StageView";

/** Setup, control and results: the operator's window. */
function MainView({ results }: { results: boolean }) {
  const phase = useLottery((s) => s.phase);
  const floating = useFloatingTimer();
  useShowKeys({ flow: phase !== "setup", onFloating: floating.toggle });

  return (
    <div className="relative flex min-h-full flex-col">
      <Backdrop />
      <Header />
      <main className="relative z-10 flex min-h-0 flex-1 flex-col px-6 pb-8 md:px-10">
        {results ? (
          <ResultsScreen />
        ) : phase === "setup" ? (
          <SetupScreen />
        ) : (
          <ControlScreen floatingOpen={floating.open} onFloating={floating.toggle} />
        )}
      </main>
      {floating.portal}
    </div>
  );
}

export function App() {
  const route = useRoute();
  const accent = useLottery((s) => s.accent);
  const dark = useLottery((s) => s.dark);
  const sound = useLottery((s) => s.sound);

  const showTitle = useLottery((s) => s.showTitle);

  useStorageSync();

  // The stage window sets its own title (it shows the running timer there).
  useEffect(() => {
    if (route !== "stage") document.title = showTitle || DEFAULT_TITLE;
  }, [showTitle, route]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--accent", accent);
    root.dataset.stage = dark ? "dark" : "light";
  }, [accent, dark]);

  // Only the stage makes noise, so two open windows never play sounds twice.
  useEffect(() => setSoundEnabled(sound && route === "stage"), [sound, route]);

  if (route === "stage") return <StageView />;
  if (route === "timer") return <FloatingTimerBody />;
  return <MainView results={route === "auswertung"} />;
}
