// Writes the default Excel jury sheet to public/, where "Auswertung →
// Excel-Vorlage herunterladen" serves it. It carries placeholder teams and
// dummy points, so it can be uploaded right away to try the ranking.
// Run with: npm run vorlage
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildTemplate } from "../src/lib/excel.ts";

const JURY_COUNT = 6;
const MAX_POINTS = 5;
const TEAMS = Array.from({ length: 10 }, (_, i) => `Team ${i + 1}`);

// Summed points of all jury members per criterion (0 to 30). Fixed values,
// so the file stays the same on every run and no two teams tie.
const SCORES = [
  [24, 21, 19, 22, 26],
  [18, 27, 23, 20, 17],
  [29, 25, 27, 24, 28],
  [15, 19, 22, 16, 21],
  [22, 28, 20, 26, 23],
  [26, 17, 25, 19, 24],
  [12, 16, 14, 18, 15],
  [27, 23, 28, 25, 22],
  [20, 14, 17, 21, 19],
  [23, 26, 21, 27, 25],
];

const file = new URL("../public/Bewertungsbogen.xlsx", import.meta.url);
const sheet = await buildTemplate({
  teams: TEAMS,
  maxPoints: MAX_POINTS,
  juryCount: JURY_COUNT,
  eventTitle: "Hackathon",
  juror: "Dummy-Jury",
  scores: SCORES,
});
await writeFile(file, Buffer.from(sheet));
console.log(`Vorlage geschrieben: ${fileURLToPath(file)}`);
