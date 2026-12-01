// Jury scoring, matching the paper sheet: five criteria per team, a sum and a
// comment. Every jury member fills one sheet. A team's score is the sum of its
// per-criterion averages over all sheets that rated that criterion. With
// complete sheets this equals the average of the sums; a field someone left
// empty doesn't count as zero.

export const CRITERIA = [
  "Innovation & Kreativität",
  "Technische Umsetzung",
  "Nutzerfreundlichkeit und Design",
  "Potenzial und Skalierbarkeit",
  "Präsentation und Dokumentation",
] as const;

export interface TeamLike {
  id: string;
  name: string;
}

export interface TeamScore {
  /** One entry per criterion; null = not filled in. */
  points: (number | null)[];
  note: string;
}

export interface JurySheet {
  id: string;
  juror: string;
  /** "Manuell" or the file name it came from. */
  source: string;
  /** Keyed by team key (see teamKey). */
  scores: Record<string, TeamScore>;
  /** Team names as written in the Excel, by team key. */
  names?: Record<string, string>;
}

const EXTRA = "x:";

export function emptyScore(): TeamScore {
  return { points: CRITERIA.map(() => null), note: "" };
}

export function sheetSum(score: TeamScore | undefined): number | null {
  if (!score) return null;
  const filled = score.points.filter((p): p is number => p !== null);
  return filled.length ? filled.reduce((a, b) => a + b, 0) : null;
}

export interface RankRow {
  team: TeamLike;
  /** Place, shared on a tie (1, 2, 2, 4 …). */
  place: number;
  /** Sum of the per-criterion averages (equals the average sum when all sheets are complete). */
  score: number;
  /** Average per criterion, null where nobody rated it. */
  perCriterion: (number | null)[];
  jurors: number;
  /** Some sheet left a criterion empty for this team. */
  incomplete: boolean;
  notes: { juror: string; note: string }[];
}

export interface Ranking {
  rows: RankRow[];
  /** Teams no sheet has rated yet. */
  unrated: TeamLike[];
}

const round = (v: number) => Math.round(v * 100) / 100;

export function rankTeams(teams: TeamLike[], sheets: JurySheet[]): Ranking {
  const rows: Omit<RankRow, "place">[] = [];
  const unrated: TeamLike[] = [];
  for (const team of teams) {
    const sums: number[] = [];
    const perCriterion: (number | null)[] = [];
    let total = 0;
    let incomplete = false;
    const notes: { juror: string; note: string }[] = [];
    for (const sheet of sheets) {
      const s = sheet.scores[team.id];
      const sum = sheetSum(s);
      if (sum !== null) {
        sums.push(sum);
        if (s!.points.some((p) => p === null)) incomplete = true;
      }
      if (s?.note.trim()) notes.push({ juror: sheet.juror || "Ohne Namen", note: s.note.trim() });
    }
    CRITERIA.forEach((_, c) => {
      const values = sheets.map((sh) => sh.scores[team.id]?.points[c]).filter((p): p is number => p != null);
      const avg = values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
      if (avg !== null) total += avg;
      perCriterion.push(avg === null ? null : round(avg));
    });
    if (!sums.length) {
      unrated.push(team);
      continue;
    }
    rows.push({
      team,
      score: round(total),
      perCriterion,
      jurors: sums.length,
      incomplete,
      notes,
    });
  }
  rows.sort((a, b) => b.score - a.score || a.team.name.localeCompare(b.team.name, "de"));
  const ranked: RankRow[] = [];
  rows.forEach((r, i) => {
    const prev = ranked[i - 1];
    ranked.push({ ...r, place: prev && prev.score === r.score ? prev.place : i + 1 });
  });
  return { rows: ranked, unrated };
}

/** Team names as people type them: case, accents and punctuation ignored. */
export function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

export function matchTeam(name: string, teams: TeamLike[]): TeamLike | undefined {
  const n = normalizeName(name);
  if (!n) return undefined;
  return (
    teams.find((t) => normalizeName(t.name) === n) ??
    teams.find((t) => {
      // One name inside the other counts only if they are of similar length,
      // so a short app team "News" doesn't swallow "Déjà News".
      const tn = normalizeName(t.name);
      const [short, long] = tn.length < n.length ? [tn, n] : [n, tn];
      return short.length > 3 && short.length >= long.length * 0.6 && long.includes(short);
    })
  );
}

/** Key for a team name from the Excel; spelling differences don't matter. */
export function teamKey(name: string): string {
  return EXTRA + normalizeName(name);
}

/** The teams of the uploaded Excel, in the order they appear there. */
export function sheetTeams(sheets: JurySheet[]): TeamLike[] {
  const teams: TeamLike[] = [];
  const seen = new Set<string>();
  for (const sheet of sheets) {
    for (const key of Object.keys(sheet.scores)) {
      if (seen.has(key)) continue;
      seen.add(key);
      teams.push({ id: key, name: sheet.names?.[key] ?? key.slice(EXTRA.length) });
    }
  }
  return teams;
}

/** The ranking, based on the uploaded Excel alone. */
export function rankAll(sheets: JurySheet[]): Ranking {
  return rankTeams(sheetTeams(sheets), sheets);
}

/** Highest possible value per criterion in the Excel: all jury members' points summed. */
export function criterionMax(juryCount: number, maxPoints: number): number {
  return juryCount * maxPoints;
}

/** Highest possible total score of a team. */
export function totalMax(juryCount: number, maxPoints: number): number {
  return criterionMax(juryCount, maxPoints) * CRITERIA.length;
}

export const formatPoints = (v: number) => v.toLocaleString("de-DE", { maximumFractionDigits: 2 });
