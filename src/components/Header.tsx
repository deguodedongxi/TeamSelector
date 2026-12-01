import { Fragment } from "react";
import { toggleFullscreen, useFullscreen, useRoute } from "../lib/keys";
import { DEFAULT_TITLE, useLottery } from "../store/lottery";
import { Button } from "./Button";

/** The uploaded logos, side by side with a "×" between them. Renders nothing without a logo. */
export function Logos({ className, crossClassName }: { className: string; crossClassName: string }) {
  const logos = useLottery((s) => s.logos).filter((l): l is string => Boolean(l));
  return (
    <>
      {logos.map((src, i) => (
        <Fragment key={i}>
          {i > 0 && <span className={crossClassName}>×</span>}
          <img src={src} alt={`Logo ${i + 1}`} className={className} />
        </Fragment>
      ))}
    </>
  );
}

/** Logos and event title. Shared by control header and stage. */
export function Brand() {
  const eventTitle = useLottery((s) => s.eventTitle);
  const showTitle = useLottery((s) => s.showTitle);
  const hasLogo = useLottery((s) => s.logos.some(Boolean));
  return (
    <>
      <Logos className="h-11 max-w-40 object-contain" crossClassName="text-xl text-ink-soft" />
      <div className={hasLogo ? "ml-2 border-l border-line pl-4" : undefined}>
        {eventTitle && <p className="text-sm text-ink-soft">{eventTitle}</p>}
        <p className="text-lg leading-tight font-extrabold">{showTitle || DEFAULT_TITLE}</p>
      </div>
    </>
  );
}

export function openStage() {
  window.open("#/stage", "pitch-lotterie-stage");
}

export function Header() {
  const phase = useLottery((s) => s.phase);
  const sound = useLottery((s) => s.sound);
  const update = useLottery((s) => s.update);
  const backToSetup = useLottery((s) => s.backToSetup);
  const fullscreen = useFullscreen();
  const route = useRoute();

  return (
    <header className="relative z-10 flex flex-wrap items-center gap-4 px-6 py-5 md:px-10">
      <Brand />
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" onClick={openStage}>
          Bühne öffnen
        </Button>
        <Button variant="ghost" onClick={() => (window.location.hash = route === "auswertung" ? "#/" : "#/auswertung")}>
          {route === "auswertung" ? "Steuerung" : "Auswertung"}
        </Button>
        <Button variant="ghost" onClick={() => update({ sound: !sound })} title="Taste M">
          {sound ? "Ton an" : "Ton aus"}
        </Button>
        <Button variant="ghost" onClick={toggleFullscreen} title="Taste F">
          {fullscreen ? "Vollbild beenden" : "Vollbild"}
        </Button>
        {phase !== "setup" && (
          <Button
            variant="ghost"
            onClick={() => {
              if (window.confirm("Zurück zum Setup? Die laufende Präsentation wird beendet.")) backToSetup();
            }}
          >
            Setup
          </Button>
        )}
      </div>
    </header>
  );
}
