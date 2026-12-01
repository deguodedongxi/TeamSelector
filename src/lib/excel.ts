// Excel template and import for the jury sheets. Loaded on demand only (the
// library is large), from the results screen and from scripts/vorlage.ts.
import ExcelJS from "exceljs";
import { CRITERIA, emptyScore, normalizeName, teamKey, type JurySheet } from "./scoring.ts";

const HEADER_ROW = 5;
const FIRST_TEAM_ROW = HEADER_ROW + 1;

export interface TemplateOptions {
  teams: string[];
  /** Highest score one jury member gives per criterion. */
  maxPoints: number;
  juryCount: number;
  eventTitle: string;
  /** Optional pre-filled name for the "Jury-Mitglied" field. */
  juror?: string;
  /** Optional pre-filled points: one row per team, one value per criterion. */
  scores?: number[][];
}

/** A sheet laid out like the printed one, with the sum as a formula. */
export async function buildTemplate({ teams, maxPoints, juryCount, eventTitle, juror: jurorName, scores }: TemplateOptions): Promise<ArrayBuffer> {
  const cellMax = juryCount * maxPoints;
  const wb = new ExcelJS.Workbook();
  wb.creator = "Pitch-Lotterie";
  const ws = wb.addWorksheet("Bewertung", {
    pageSetup: { orientation: "landscape", paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ state: "frozen", xSplit: 1, ySplit: HEADER_ROW }],
  });
  ws.columns = [
    { width: 34 },
    ...CRITERIA.map(() => ({ width: 18 })),
    { width: 11 },
    { width: 44 },
  ];
  const lastCol = CRITERIA.length + 3; // team + criteria + sum + notes
  const thin = { style: "thin" as const, color: { argb: "FF7F7F7F" } };
  const border = { top: thin, left: thin, bottom: thin, right: thin };

  ws.mergeCells(1, 1, 1, lastCol);
  const title = ws.getCell(1, 1);
  title.value = `Ergebnisauswertung${eventTitle ? ` – ${eventTitle}` : ""}`;
  title.font = { bold: true, size: 16 };

  ws.getCell(2, 1).value = "Jury-Mitglied:";
  ws.getCell(2, 1).font = { bold: true };
  ws.mergeCells(2, 2, 2, 3);
  const juror = ws.getCell(2, 2);
  juror.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFF4CC" } };
  juror.border = border;
  if (jurorName) juror.value = jurorName;

  ws.mergeCells(3, 1, 3, lastCol);
  const hint = ws.getCell(3, 1);
  hint.value = `Je Kriterium die Summe aller Jury-Punkte eintragen: ${juryCount} Jury-Mitglieder mit je 0 bis ${maxPoints} Punkten, also 0 bis ${cellMax}. Die Summe rechnet sich automatisch.`;
  hint.font = { italic: true, color: { argb: "FF666666" } };

  const header = ws.getRow(HEADER_ROW);
  header.values = ["Team", ...CRITERIA, "Summe", "Kommentare / Notizen"];
  header.height = 36;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF6E6E6E" } };
    cell.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
    cell.border = border;
  });

  teams.forEach((name, i) => {
    const r = FIRST_TEAM_ROW + i;
    const row = ws.getRow(r);
    row.height = 30;
    row.getCell(1).value = name;
    row.getCell(1).font = { bold: true };
    scores?.[i]?.slice(0, CRITERIA.length).forEach((points, c) => (row.getCell(c + 2).value = points));
    const first = ws.getCell(r, 2).address;
    const last = ws.getCell(r, CRITERIA.length + 1).address;
    row.getCell(CRITERIA.length + 2).value = { formula: `IF(COUNT(${first}:${last})=0,"",SUM(${first}:${last}))` };
    for (let c = 1; c <= lastCol; c++) {
      const cell = row.getCell(c);
      cell.border = border;
      cell.alignment = { vertical: "middle", horizontal: c === 1 || c === lastCol ? "left" : "center", wrapText: c === lastCol };
      if (i % 2 === 1) cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE6E6E6" } };
      if (c >= 2 && c <= CRITERIA.length + 1) {
        cell.dataValidation = {
          type: "decimal",
          operator: "between",
          allowBlank: true,
          formulae: [0, cellMax],
          showErrorMessage: true,
          errorTitle: "Ungültige Punktzahl",
          error: `Bitte eine Zahl von 0 bis ${cellMax} eintragen (Summe aller Jury-Punkte).`,
        };
      }
    }
    row.getCell(CRITERIA.length + 2).font = { bold: true };
  });

  return (await wb.xlsx.writeBuffer()) as ArrayBuffer;
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return v.result === undefined || v.result === null ? "" : String(v.result);
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString();
  }
  return String(v).trim();
}

function cellNumber(v: ExcelJS.CellValue): number | null | "invalid" {
  const raw = typeof v === "object" && v !== null && "result" in v ? v.result : v;
  if (raw === null || raw === undefined || raw === "") return null;
  if (typeof raw === "number") return raw;
  const text = String(raw).trim().replace(",", ".");
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : "invalid";
}

const CRITERION_KEYS = ["innovation", "techn", "nutzer", "potenz", "prasent"];
const GENERIC_SHEET_NAMES = ["bewertung", "sheet1", "tabelle1", "blatt1", "sheet", "tabelle"];

export interface ImportResult {
  sheets: Omit<JurySheet, "id">[];
  warnings: string[];
}

/**
 * Read the jury results from an Excel file. Teams are taken as they are named
 * in the file. Every worksheet with a header row (recognised by the criteria
 * names) counts as one sheet. `maxPoints` is the highest valid value per
 * criterion (jury members × points per member).
 */
export async function parseWorkbook(data: ArrayBuffer, fileName: string, maxPoints: number): Promise<ImportResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data);
  const sheets: Omit<JurySheet, "id">[] = [];
  const warnings: string[] = [];
  const baseName = fileName.replace(/\.[^.]+$/, "");

  wb.eachSheet((ws) => {
    let headerRow = 0;
    ws.eachRow((row, r) => {
      if (headerRow) return;
      row.eachCell((cell) => {
        if (normalizeName(cellText(cell.value)).includes("innovation")) headerRow = r;
      });
    });
    if (!headerRow) return;

    const colOf: number[] = CRITERIA.map(() => 0);
    let noteCol = 0;
    let teamCol = 0;
    ws.getRow(headerRow).eachCell((cell, c) => {
      const t = normalizeName(cellText(cell.value));
      const k = CRITERION_KEYS.findIndex((key) => t.includes(key));
      if (k >= 0 && !colOf[k]) colOf[k] = c;
      else if (t.includes("kommentar") || t.includes("notiz")) noteCol = c;
      else if (t === "team" || t.includes("projekt")) teamCol = c;
    });
    const missing = CRITERIA.filter((_, k) => !colOf[k]);
    if (missing.length) {
      warnings.push(`${fileName} / ${ws.name}: Spalte fehlt: ${missing.join(", ")}. Blatt übersprungen.`);
      return;
    }
    if (!teamCol) teamCol = Math.max(1, Math.min(...colOf) - 1);

    // Jury member: the cell after "Jury…" above the header, else the sheet
    // name, else the file name.
    let juror = "";
    for (let r = 1; r < headerRow && !juror; r++) {
      const row = ws.getRow(r);
      row.eachCell((cell, c) => {
        if (juror || !normalizeName(cellText(cell.value)).startsWith("jury")) return;
        for (let n = c + 1; n <= c + 4 && !juror; n++) juror = cellText(row.getCell(n).value);
      });
    }
    if (!juror) juror = GENERIC_SHEET_NAMES.includes(normalizeName(ws.name)) ? baseName : ws.name;

    const scores: JurySheet["scores"] = {};
    const names: Record<string, string> = {};
    for (let r = headerRow + 1; r <= ws.rowCount; r++) {
      const row = ws.getRow(r);
      const name = cellText(row.getCell(teamCol).value);
      if (!name) continue;
      const key = teamKey(name);
      const score = emptyScore();
      let any = false;
      colOf.forEach((c, k) => {
        const v = cellNumber(row.getCell(c).value);
        if (v === "invalid" || (typeof v === "number" && (v < 0 || v > maxPoints))) {
          warnings.push(`${juror}: „${name}“, ${CRITERIA[k]}: „${cellText(row.getCell(c).value)}“ ist keine gültige Punktzahl (0–${maxPoints}) und wurde ignoriert.`);
          return;
        }
        if (v !== null) {
          score.points[k] = v;
          any = true;
        }
      });
      if (noteCol) score.note = cellText(row.getCell(noteCol).value);
      if (!any && !score.note) continue;
      names[key] = name;
      if (scores[key]) warnings.push(`${juror}: „${name}“ steht doppelt im Bogen. Die letzte Zeile zählt.`);
      scores[key] = score;
    }
    if (!Object.keys(scores).length) {
      warnings.push(`${fileName} / ${ws.name}: keine Bewertungen gefunden.`);
      return;
    }
    sheets.push({ juror, source: fileName, scores, names });
  });

  if (!sheets.length && !warnings.length) {
    warnings.push(`${fileName}: keine Tabelle mit den Bewertungskriterien gefunden.`);
  }
  return { sheets, warnings };
}
