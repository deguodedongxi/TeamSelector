import { useMemo, useRef, useState, type ReactNode } from "react";
import { Button } from "../components/Button";
import { TeamAvatar } from "../components/TeamAvatar";
import { cn } from "../lib/cn";
import { teamColor } from "../lib/palette";
import { CRITERIA, criterionMax, formatPoints, rankTeams, sheetSum, sheetTeams, totalMax } from "../lib/scoring";
import { useStageStatus } from "../lib/sync";
import { useLottery } from "../store/lottery";

const SHORT = ["Innovation", "Technik", "Design", "Potenzial", "Präsentation"];

function Card({ title, children, className, actions }: { title: string; children: ReactNode; className?: string; actions?: ReactNode }) {
  return (
    <section className={cn("rounded-modal border border-line bg-surface/90 p-6 shadow-1 backdrop-blur", className)}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-display-sm font-extrabold">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

const TEMPLATE_URL = `${import.meta.env.BASE_URL}Bewertungsbogen.xlsx`;

const field =
  "rounded-button border border-line bg-surface px-2 py-1.5 text-ink transition duration-200 ease-standard " +
  "hover:border-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/**
 * Jury results: upload one Excel, check the ranking, reveal it on stage. Teams
 * come only from the Excel; the teams in the setup don't matter here.
 */
export function ResultsScreen() {
  const s = useLottery();
  const stage = useStageStatus();
  const teams = useMemo(() => sheetTeams(s.jury), [s.jury]);
  const colors = useMemo(() => new Map(teams.map((t, i) => [t.id, teamColor(i, s.accent)])), [teams, s.accent]);
  const ranking = useMemo(() => rankTeams(teams, s.jury), [teams, s.jury]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<{ ok: boolean; text: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const selected = s.jury.find((j) => j.id === selectedId) ?? s.jury[0] ?? null;
  const cellMax = criterionMax(s.juryCount, s.maxPoints);
  const maxTotal = totalMax(s.juryCount, s.maxPoints);
  const n = ranking.rows.length;
  const nextPlace = s.rankShown < n ? ranking.rows[n - 1 - s.rankShown].place : null;

  // One Excel at a time: a new upload replaces the previous one completely.
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    if (s.jury.length && !window.confirm(`„${file.name}“ ersetzt die bisher hochgeladene Auswertung. Fortfahren?`)) {
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setBusy(true);
    const notes: { ok: boolean; text: string }[] = [];
    try {
      const { parseWorkbook } = await import("../lib/excel");
      const result = await parseWorkbook(await file.arrayBuffer(), file.name, cellMax);
      if (result.sheets.length) {
        s.replaceJury(result.sheets);
        const count = sheetTeams(useLottery.getState().jury).length;
        notes.push({ ok: true, text: `${file.name}: ${count} Teams übernommen.` });
        setSelectedId(null);
      }
      result.warnings.forEach((text) => notes.push({ ok: false, text }));
    } catch {
      notes.push({ ok: false, text: `${file.name}: Die Datei ließ sich nicht lesen. Ist es eine Excel-Datei (.xlsx)?` });
    } finally {
      setMessages(notes);
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const setPoints = (teamId: string, c: number, raw: string) => {
    if (!selected) return;
    const text = raw.trim().replace(",", ".");
    if (!text) return s.setJuryScore(selected.id, teamId, c, null);
    const v = Number(text);
    if (!Number.isFinite(v)) return;
    s.setJuryScore(selected.id, teamId, c, Math.min(cellMax, Math.max(0, v)));
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-display-xl font-extrabold">Auswertung</h1>
          <p className="mt-1 text-lg text-ink-soft">
            Ein Bogen pro Jury-Mitglied. Je Kriterium zählt der Durchschnitt aller Bögen, die Summe dieser Durchschnitte ergibt das
            Ranking. Ein leeres Feld zählt nicht als null.
          </p>
        </div>
        <Button variant="secondary" onClick={() => (window.location.hash = "#/")}>
          Zur Steuerung
        </Button>
      </div>

      <Card
        title="Ranking"
        actions={
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-ink-soft">
            <label className="flex items-center gap-2">
              Jury-Mitglieder
              <input
                type="number"
                min={1}
                max={50}
                className={cn(field, "w-20 text-base")}
                value={s.juryCount}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (v >= 1 && v <= 50) s.update({ juryCount: v });
                }}
              />
            </label>
            <label className="flex items-center gap-2">
              Max. Punkte je Kategorie
              <input
                type="number"
                min={1}
                max={100}
                className={cn(field, "w-20 text-base")}
                value={s.maxPoints}
                onChange={(e) => {
                  const v = Math.round(Number(e.target.value));
                  if (v >= 1 && v <= 100) s.update({ maxPoints: v });
                }}
              />
            </label>
            <span>
              = bis {cellMax} je Kategorie, {maxTotal} gesamt
            </span>
          </div>
        }
      >
        {n === 0 ? (
          <p className="text-ink-soft">Noch keine Bewertungen. Lade unten die ausgefüllte Excel hoch.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-separate border-spacing-y-1 text-left">
              <thead className="text-sm text-ink-soft">
                <tr>
                  <th className="px-2 font-bold">Platz</th>
                  <th className="px-2 font-bold">Team</th>
                  <th className="px-2 text-right font-bold">Punkte</th>
                  {SHORT.map((c) => (
                    <th key={c} className="px-2 text-right font-bold">
                      Ø {c}
                    </th>
                  ))}
                  <th className="px-2 text-right font-bold">Bögen</th>
                </tr>
              </thead>
              <tbody>
                {ranking.rows.map((r) => (
                  <tr key={r.team.id} className={cn("bg-surface", r.place === 1 && "font-bold")}>
                    <td className="rounded-l-card border-y border-l border-line px-2 py-2 text-xl font-extrabold tabular-nums">{r.place}</td>
                    <td className="border-y border-line px-2 py-2">
                      <span className="flex items-center gap-2">
                        <TeamAvatar name={r.team.name} color={colors.get(r.team.id) ?? "#999"} className="text-[1.75rem]" />
                        {r.team.name}
                        {r.incomplete && <span className="text-sm font-medium text-ink-soft">(nicht alle Felder ausgefüllt)</span>}
                      </span>
                    </td>
                    <td className="border-y border-line px-2 py-2 text-right text-lg font-extrabold tabular-nums">
                      {formatPoints(r.score)} <span className="text-sm font-medium text-ink-soft">/ {maxTotal}</span>
                    </td>
                    {r.perCriterion.map((v, c) => (
                      <td key={c} className="border-y border-line px-2 py-2 text-right tabular-nums text-ink-soft">
                        {v === null ? "–" : formatPoints(v)}
                      </td>
                    ))}
                    <td className="rounded-r-card border-y border-r border-line px-2 py-2 text-right tabular-nums">{r.jurors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {ranking.unrated.length > 0 && (
              <p className="mt-3 text-sm text-ink-soft">Noch ohne Bewertung: {ranking.unrated.map((t) => t.name).join(", ")}</p>
            )}
            {ranking.rows.some((r) => r.notes.length) && (
              <div className="mt-4">
                <Button variant="ghost" onClick={() => setShowNotes((v) => !v)}>
                  {showNotes ? "Kommentare ausblenden" : "Kommentare anzeigen"}
                </Button>
                {showNotes && (
                  <ul className="mt-2 flex flex-col gap-2">
                    {ranking.rows
                      .filter((r) => r.notes.length)
                      .map((r) => (
                        <li key={r.team.id} className="rounded-card border border-line px-3 py-2">
                          <span className="font-bold">{r.team.name}</span>
                          {r.notes.map((nt, i) => (
                            <p key={i} className="text-ink-soft">
                              <span className="font-bold text-ink">{nt.juror}:</span> {nt.note}
                            </p>
                          ))}
                        </li>
                      ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          {s.phase !== "ranking" ? (
            <Button className="px-8 py-3 text-lg font-bold" disabled={n === 0 || Boolean(s.drawing)} onClick={s.showRanking}>
              Ranking auf der Bühne starten
            </Button>
          ) : (
            <>
              <Button className="px-8 py-3 text-lg font-bold" disabled={nextPlace === null} onClick={s.revealRank}>
                {nextPlace === null ? "Ranking komplett" : `Platz ${nextPlace} zeigen`}
              </Button>
              <Button variant="secondary" disabled={nextPlace === null} onClick={s.revealAllRanks}>
                Alle zeigen
              </Button>
              <Button variant="secondary" onClick={s.showRanking}>
                Von vorn
              </Button>
              <Button variant="ghost" onClick={s.hideRanking}>
                Ranking beenden
              </Button>
              <span className="text-sm text-ink-soft">
                {s.rankShown} von {n} Plätzen auf der Bühne · Leertaste oder Klicker deckt den nächsten auf
              </span>
            </>
          )}
          {s.drawing && s.phase !== "ranking" && (
            <p className="w-full font-bold text-error">
              Auf der Bühne läuft noch eine Ziehung. Sobald sie fertig ist, lässt sich das Ranking starten (Steuerung: „Ziehung überspringen“).
            </p>
          )}
          {!stage && <p className="w-full font-bold text-error">Kein Bühnenfenster offen. Das Ranking erscheint nur dort.</p>}
        </div>
      </Card>

      <Card
        title="Excel-Auswertung"
        actions={
          <div className="flex flex-wrap gap-2">
            <a
              href={TEMPLATE_URL}
              download="Bewertungsbogen.xlsx"
              className="inline-flex items-center justify-center rounded-button border border-line bg-surface px-6 py-3 font-medium text-ink transition duration-200 ease-standard hover:border-ink-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              Excel-Vorlage herunterladen
            </a>
            <input ref={fileRef} type="file" accept=".xlsx" hidden onChange={(e) => void importFile(e.target.files?.[0])} />
            <Button disabled={busy} onClick={() => fileRef.current?.click()}>
              {s.jury.length ? "Andere Excel hochladen" : "Excel hochladen"}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-ink-soft">
          Das Ranking entsteht allein aus der hochgeladenen Excel: Teams und Punkte so, wie sie in der Datei stehen. Die Teams im Setup
          spielen keine Rolle. Je Kategorie steht in der Excel die Summe aller Jury-Punkte. Stell Jury-Mitglieder und Punkte oben ein,
          bevor du hochlädst: Werte über {cellMax} gelten als Tippfehler. Ein neuer Upload ersetzt den vorherigen.
        </p>

        {messages.length > 0 && (
          <ul className="mt-4 flex flex-col gap-1">
            {messages.map((m, i) => (
              <li key={i} className={cn("rounded-button px-3 py-2 text-sm", m.ok ? "bg-success/10 text-success" : "bg-warning/20 text-ink")}>
                {m.text}
              </li>
            ))}
          </ul>
        )}

        {s.jury.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-2" role="tablist">
            {s.jury.map((j) => (
              <button
                key={j.id}
                type="button"
                role="tab"
                aria-selected={selected?.id === j.id}
                onClick={() => setSelectedId(j.id)}
                className={cn(
                  "cursor-pointer rounded-full border px-4 py-1.5 text-sm transition duration-200 ease-standard",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus",
                  selected?.id === j.id ? "border-accent bg-accent-soft font-bold" : "border-line hover:border-ink-soft",
                )}
              >
                {j.juror || "Ohne Namen"}
                <span className="ml-2 text-ink-soft">{Object.values(j.scores).filter((sc) => sheetSum(sc) !== null).length}</span>
              </button>
            ))}
          </div>
        )}

        {selected && (
          <div className="mt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="text-sm text-ink-soft">
                Jury-Mitglied
                <input
                  className={cn(field, "mt-1 block w-64 text-base")}
                  value={selected.juror}
                  onChange={(e) => s.renameJuror(selected.id, e.target.value)}
                />
              </label>
              <span className="pb-2 text-sm text-ink-soft">Quelle: {selected.source}</span>
              <Button
                variant="ghost"
                className="ml-auto"
                onClick={() => {
                  if (window.confirm(`Bogen von „${selected.juror || "Ohne Namen"}“ löschen?`)) {
                    s.removeJurySheet(selected.id);
                    setSelectedId(null);
                  }
                }}
              >
                Bogen löschen
              </Button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left">
                <thead className="text-sm text-ink-soft">
                  <tr>
                    <th className="px-2 py-2 font-bold">Team</th>
                    {CRITERIA.map((c) => (
                      <th key={c} className="px-2 py-2 text-center font-bold">
                        {c}
                      </th>
                    ))}
                    <th className="px-2 py-2 text-center font-bold">Summe</th>
                    <th className="px-2 py-2 font-bold">Kommentare / Notizen</th>
                  </tr>
                </thead>
                <tbody>
                  {teams.map((t, i) => {
                    const sc = selected.scores[t.id];
                    const sum = sheetSum(sc);
                    return (
                      <tr key={t.id} className={cn(i % 2 === 1 && "bg-grey-0/60")}>
                        <td className="px-2 py-1.5 font-bold">{t.name}</td>
                        {CRITERIA.map((c, k) => (
                          <td key={c} className="px-2 py-1.5 text-center">
                            <input
                              type="number"
                              min={0}
                              max={cellMax}
                              step={0.5}
                              inputMode="decimal"
                              aria-label={`${t.name}: ${c}`}
                              className={cn(field, "w-20 text-center tabular-nums")}
                              value={sc?.points[k] ?? ""}
                              onChange={(e) => setPoints(t.id, k, e.target.value)}
                            />
                          </td>
                        ))}
                        <td className="px-2 py-1.5 text-center text-lg font-extrabold tabular-nums">{sum === null ? "–" : formatPoints(sum)}</td>
                        <td className="px-2 py-1.5">
                          <input
                            aria-label={`${t.name}: Kommentar`}
                            className={cn(field, "w-full min-w-48")}
                            value={sc?.note ?? ""}
                            onChange={(e) => s.setJuryNote(selected.id, t.id, e.target.value)}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-sm text-ink-soft">
              Je Kriterium die Summe aller Jury-Punkte, 0 bis {cellMax}. Alles wird sofort gespeichert.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
