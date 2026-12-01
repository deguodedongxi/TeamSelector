import { useRef, useState, type ReactNode } from "react";
import { openStage } from "../components/Header";
import { describeLink, embedUrl, parseVideoLink } from "../lib/videoLink";
import { clearVideo, saveVideo, useVideoFile } from "../lib/videoStore";
import { cn } from "../lib/cn";
import { teamColor } from "../lib/palette";
import { DEFAULT_TITLE, useLottery, type Mode } from "../store/lottery";
import { Button } from "../components/Button";
import { TeamAvatar } from "../components/TeamAvatar";

const field =
  "w-full rounded-button border border-line bg-surface px-3 py-2.5 text-ink transition duration-200 ease-standard " +
  "placeholder:text-ink-soft hover:border-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

const ACCENTS = [
  { name: "Blau", value: "#0B6CD4" },
  { name: "Petrol", value: "#0FA3A3" },
  { name: "Orange", value: "#FF8A1F" },
  { name: "Violett", value: "#7A5AF8" },
  { name: "Grün", value: "#2FA36B" },
  { name: "Pink", value: "#E64980" },
];

const SAMPLE = ["Team Rakete", "Die Pixelpiraten", "Null Pointer", "Kaffee & Code", "Datenzauber", "Bug Busters"];

function Panel({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-modal border border-line bg-surface/90 p-6 shadow-1 backdrop-blur", className)}>
      <h2 className="mb-4 text-display-sm font-extrabold">{title}</h2>
      {children}
    </section>
  );
}

function Choice<T extends string>({
  value,
  current,
  onSelect,
  title,
  text,
  className,
}: {
  value: T;
  current: T;
  onSelect: (v: T) => void;
  title: string;
  text: string;
  className?: string;
}) {
  const active = value === current;
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => onSelect(value)}
      className={cn(
        "cursor-pointer rounded-card border p-4 text-left transition duration-200 ease-standard",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
        active ? "border-accent bg-accent-soft shadow-0" : "border-line hover:border-ink-soft",
        className,
      )}
    >
      <span className="block font-bold">{title}</span>
      <span className="mt-1 block text-sm text-ink-soft">{text}</span>
    </button>
  );
}

function Duration({ label, seconds, onChange }: { label: string; seconds: number; onChange: (seconds: number) => void }) {
  const clamp = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v)) || 0));
  return (
    <fieldset className="text-sm text-ink-soft">
      <legend>{label}</legend>
      <div className="mt-1 flex items-center gap-2 text-base text-ink">
        <input
          type="number"
          min={0}
          max={99}
          className={cn(field, "w-20")}
          aria-label={`${label}, Minuten`}
          value={Math.floor(seconds / 60)}
          onChange={(e) => onChange(clamp(e.target.value, 99) * 60 + (seconds % 60))}
        />
        min
        <input
          type="number"
          min={0}
          max={59}
          step={5}
          className={cn(field, "w-20")}
          aria-label={`${label}, Sekunden`}
          value={seconds % 60}
          onChange={(e) => onChange(Math.floor(seconds / 60) * 60 + clamp(e.target.value, 59))}
        />
        s
      </div>
    </fieldset>
  );
}

export function SetupScreen() {
  const s = useLottery();
  const [draft, setDraft] = useState("");
  const [logoError, setLogoError] = useState("");
  const logoRefs = [useRef<HTMLInputElement>(null), useRef<HTMLInputElement>(null)];
  const videoRef = useRef<HTMLInputElement>(null);
  const [videoError, setVideoError] = useState("");
  const videoFile = useVideoFile(s.video.kind === "file" ? s.video.rev : null);
  const videoLink = s.video.kind === "link" ? parseVideoLink(s.video.url) : null;

  const onVideo = async (file: File | undefined) => {
    setVideoError("");
    if (!file) return;
    try {
      await saveVideo(file);
      s.update({ video: { kind: "file", name: file.name, url: "", rev: Date.now() } });
    } catch {
      setVideoError("Das Video konnte nicht gespeichert werden. Vielleicht ist es zu groß für den Browser-Speicher.");
    }
  };

  const removeVideo = () => {
    void clearVideo().catch(() => {});
    s.update({ video: { kind: "none", name: "", url: "", rev: 0 } });
    if (videoRef.current) videoRef.current.value = "";
  };

  const named = s.teams.filter((t) => t.name.trim());
  const canStart = named.length >= 2;

  const add = () => {
    s.addTeams(draft.split(/\r?\n/));
    setDraft("");
  };

  const setLogo = (slot: number, value: string | null) => {
    const logos: [string | null, string | null] = [...useLottery.getState().logos];
    logos[slot] = value;
    s.update({ logos });
  };

  const onLogo = (slot: number, file: File | undefined) => {
    setLogoError("");
    if (!file) return;
    if (file.size > 400_000) {
      setLogoError("Das Logo ist zu groß. Nimm eine Datei unter 400 KB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setLogo(slot, String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 content-start gap-6 lg:grid-cols-2">
      <div className="lg:col-span-2">
        <h1 className="text-display-xl font-extrabold md:text-display-2xl">Wer pitcht wann?</h1>
        <p className="mt-2 max-w-2xl text-lg text-ink-soft">
          Trag die Teams ein, wähl den Modus und lass das Los entscheiden.
        </p>
      </div>

      <Panel title={`Teams (${named.length})`}>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            className={field}
            value={draft}
            placeholder="Teamname"
            aria-label="Teamname"
            onChange={(e) => setDraft(e.target.value)}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text");
              if (/\r?\n/.test(text)) {
                e.preventDefault();
                s.addTeams(text.split(/\r?\n/));
              }
            }}
          />
          <Button type="submit" disabled={!draft.trim()}>
            Hinzufügen
          </Button>
        </form>
        <p className="mt-2 text-sm text-ink-soft">Tipp: Eine Liste mit einem Team pro Zeile kannst du direkt einfügen.</p>

        {s.teams.length === 0 ? (
          <div className="mt-5 rounded-card border border-dashed border-line p-6 text-center text-ink-soft">
            <p>Noch keine Teams.</p>
            <Button variant="secondary" className="mt-3" onClick={() => s.addTeams(SAMPLE)}>
              Beispielteams laden
            </Button>
          </div>
        ) : (
          <>
            <ul className="mt-5 flex max-h-[26rem] flex-col gap-2 overflow-y-auto pr-1">
              {s.teams.map((t, i) => (
                <li key={t.id} className="flex items-center gap-3">
                  <TeamAvatar name={t.name} color={teamColor(i, s.accent)} />
                  <input
                    className={field}
                    value={t.name}
                    aria-label={`Name von Team ${i + 1}`}
                    onChange={(e) => s.renameTeam(t.id, e.target.value)}
                  />
                  <Button variant="ghost" aria-label={`${t.name} entfernen`} onClick={() => s.removeTeam(t.id)}>
                    Entfernen
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              variant="ghost"
              className="mt-3"
              onClick={() => {
                if (window.confirm("Alle Teams entfernen?")) s.clearTeams();
              }}
            >
              Alle entfernen
            </Button>
          </>
        )}
      </Panel>

      <div className="flex flex-col gap-6">
        <Panel title="Ablauf">
          <div className="grid gap-3 sm:grid-cols-2">
            <Choice<Mode>
              value="all"
              current={s.mode}
              onSelect={(mode) => s.update({ mode })}
              title="Alle vorab"
              text="Die komplette Reihenfolge wird am Anfang gezogen."
            />
            <Choice<Mode>
              value="step"
              current={s.mode}
              onSelect={(mode) => s.update({ mode })}
              title="Eins nach dem anderen"
              text="Nach jedem Pitch wird das nächste Team gezogen."
            />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-3">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="size-5 accent-accent" checked={s.sound} onChange={(e) => s.update({ sound: e.target.checked })} />
              Ton
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" className="size-5 accent-accent" checked={s.dark} onChange={(e) => s.update({ dark: e.target.checked })} />
              Dunkle Bühne
            </label>
          </div>
        </Panel>

        <Panel title="Timer">
          <div className="flex flex-wrap gap-x-8 gap-y-4">
            <Duration label="Pitch-Zeit (0 = kein Timer)" seconds={s.pitchSeconds} onChange={(pitchSeconds) => s.update({ pitchSeconds })} />
            <label className="text-sm text-ink-soft">
              Vorwarnung
              <select
                className={cn(field, "mt-1 block w-auto text-base")}
                value={s.warnSeconds}
                onChange={(e) => s.update({ warnSeconds: Number(e.target.value) })}
              >
                <option value={0}>Aus</option>
                {[30, 60, 90, 120].map((v) => (
                  <option key={v} value={v}>
                    {v} Sekunden vor Ende
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <Choice<"manual" | "auto">
              value="manual"
              current={s.timerAutoStart ? "auto" : "manual"}
              onSelect={() => s.update({ timerAutoStart: false })}
              title="Manuell starten"
              text="Der Timer wartet, bis du ihn mit T oder in der Regie startest."
            />
            <Choice<"manual" | "auto">
              value="auto"
              current={s.timerAutoStart ? "auto" : "manual"}
              onSelect={() => s.update({ timerAutoStart: true })}
              title="Automatisch starten"
              text="Der Timer läuft los, sobald ein Team dran ist."
            />
          </div>
          <p className="mt-3 text-sm text-ink-soft">Nach Ablauf zählt der Timer rot weiter und zeigt, wie lange überzogen wird.</p>
        </Panel>

        <Panel title="Video">
          <p className="text-sm text-ink-soft">Läuft nach der Lobby und vor der Auslosung, eingebettet auf der Bühne.</p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input ref={videoRef} type="file" accept="video/*" hidden onChange={(e) => void onVideo(e.target.files?.[0])} />
            <Button variant="secondary" onClick={() => videoRef.current?.click()}>
              {s.video.kind === "file" ? "Datei ersetzen" : "Videodatei wählen"}
            </Button>
            {s.video.kind !== "none" && (
              <Button variant="ghost" onClick={removeVideo}>
                Video entfernen
              </Button>
            )}
            {s.video.kind === "file" && <span className="min-w-0 truncate font-bold">{s.video.name}</span>}
          </div>
          <label className="mt-4 block text-sm text-ink-soft">
            oder Link (YouTube, Vimeo oder direkte Videodatei)
            <input
              className={cn(field, "mt-1 text-base")}
              type="url"
              placeholder="https://…"
              value={s.video.kind === "link" ? s.video.url : ""}
              onChange={(e) => {
                const url = e.target.value;
                if (url) s.update({ video: { kind: "link", name: "", url, rev: 0 } });
                else if (s.video.kind === "link") removeVideo();
              }}
            />
          </label>
          {s.video.kind === "link" && (
            <p className={cn("mt-2 text-sm", videoLink ? "text-ink-soft" : "text-error")}>{describeLink(videoLink)}</p>
          )}
          {videoError && <p className="mt-2 text-sm text-error">{videoError}</p>}
          {s.video.kind === "file" && videoFile.missing && (
            <p className="mt-2 text-sm text-error">Die Datei ist in diesem Browser nicht mehr gespeichert. Bitte neu auswählen.</p>
          )}

          {s.video.kind === "file" && videoFile.url && (
            <video src={videoFile.url} controls preload="metadata" className="mt-3 aspect-video w-full rounded-card bg-black" />
          )}
          {videoLink?.type === "file" && (
            <video src={videoLink.url} controls preload="metadata" className="mt-3 aspect-video w-full rounded-card bg-black" />
          )}
          {videoLink && videoLink.type !== "file" && (
            <iframe
              src={embedUrl(videoLink, { autoplay: false, muted: false })}
              title="Vorschau Intro-Video"
              allow="fullscreen; encrypted-media"
              className="mt-3 aspect-video w-full rounded-card border-0 bg-black"
            />
          )}

          <p className="mt-4 text-sm text-ink-soft">
            Das Video startet nicht von selbst. Du spielst es in der Steuerung mit „Video zeigen“ ab, wann immer es passt.
          </p>
        </Panel>

        <Panel title="Veranstaltung und Branding">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm text-ink-soft">
              Name der Veranstaltung
              <input
                className={cn(field, "mt-1 text-base")}
                value={s.eventTitle}
                placeholder="z. B. Hackathon 2027"
                onChange={(e) => s.update({ eventTitle: e.target.value })}
              />
            </label>
            <label className="text-sm text-ink-soft">
              Titel (große Überschrift in der Lobby)
              <input
                className={cn(field, "mt-1 text-base")}
                value={s.showTitle}
                placeholder={DEFAULT_TITLE}
                onChange={(e) => s.update({ showTitle: e.target.value })}
              />
            </label>
            <label className="text-sm text-ink-soft">
              Startzeit für den Countdown in der Lobby (optional)
              <input
                type="time"
                className={cn(field, "mt-1 text-base")}
                value={s.startTime}
                onChange={(e) => s.update({ startTime: e.target.value })}
              />
            </label>
          </div>

          <p className="mt-4 text-sm text-ink-soft">Akzentfarbe</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {ACCENTS.map((a) => (
              <button
                key={a.value}
                type="button"
                title={a.name}
                aria-label={a.name}
                aria-pressed={s.accent.toUpperCase() === a.value.toUpperCase()}
                onClick={() => s.update({ accent: a.value })}
                className={cn(
                  "size-9 cursor-pointer rounded-full border-2 border-surface outline-2 outline-offset-0 transition duration-200 ease-standard",
                  "focus-visible:outline-focus",
                  s.accent.toUpperCase() === a.value.toUpperCase() ? "outline-ink" : "outline-transparent",
                )}
                style={{ backgroundColor: a.value }}
              />
            ))}
            <label className="ml-2 flex items-center gap-2 text-sm text-ink-soft">
              Eigene
              <input
                type="color"
                value={s.accent}
                onChange={(e) => s.update({ accent: e.target.value })}
                className="h-9 w-12 cursor-pointer rounded-button border border-line bg-surface p-0.5"
              />
            </label>
          </div>

          <p className="mt-4 text-sm text-ink-soft">Logos (optional, erscheinen in der Kopfzeile und in der Lobby)</p>
          {logoRefs.map((ref, slot) => {
            const logo = s.logos[slot];
            return (
              <div key={slot} className="mt-2 flex flex-wrap items-center gap-3">
                <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => onLogo(slot, e.target.files?.[0])} />
                <Button variant="secondary" onClick={() => ref.current?.click()}>
                  {logo ? `Logo ${slot + 1} ersetzen` : `Logo ${slot + 1} hochladen`}
                </Button>
                {logo && (
                  <>
                    <img src={logo} alt="" className="h-10 max-w-32 object-contain" />
                    <Button
                      variant="ghost"
                      onClick={() => {
                        setLogo(slot, null);
                        if (ref.current) ref.current.value = "";
                      }}
                    >
                      Entfernen
                    </Button>
                  </>
                )}
              </div>
            );
          })}
          {logoError && <p className="mt-2 text-sm text-error">{logoError}</p>}
        </Panel>

        <div className="flex flex-wrap items-center gap-4">
          <Button className="px-10 py-4 text-xl font-bold" disabled={!canStart} onClick={s.openLobby}>
            Präsentation starten
          </Button>
          <Button variant="secondary" onClick={openStage}>
            Bühne öffnen
          </Button>
          <p className="text-ink-soft">
            {canStart
              ? "Alles wird gespeichert. Die Bühne zeigt schon jetzt die Lobby."
              : "Du brauchst mindestens zwei Teams."}
          </p>
        </div>
      </div>
    </div>
  );
}
