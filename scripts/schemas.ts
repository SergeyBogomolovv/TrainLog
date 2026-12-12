import { z } from "zod";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { empty, recommendations } from "../lib/model";
import { exportSchema, report } from "../lib/report";
import { applyImport } from "../lib/training";
const json = (data: unknown) => JSON.stringify(data, null, 2) + "\n";
const file = recommendations.parse({
  schemaVersion: 1,
  type: "trainlog.recommendations",
  baseRevision: 1,
  generatedAt: "2026-01-01T10:00:00Z",
  analysis: {
    summary: "Пример новой программы",
    observations: [],
    recommendations: [],
  },
  changes: {
    program: {
      id: "example",
      name: "Пример",
      description: "",
      goals: "",
      start: null,
      weeks: 4,
      frequency: 2,
      guidelines: "",
      days: [
        {
          id: "a",
          name: "День A",
          exercises: [
            {
              id: "row",
              name: "Горизонтальная тяга",
              primary: ["Спина"],
              secondary: ["Бицепс"],
              sets: 3,
              min: 8,
              max: 12,
              rir: 3,
              rest: 120,
              weight: 30,
              alternatives: [],
              notes: "",
            },
          ],
        },
      ],
    },
  },
});
const output = report(
  {
    userId: "excluded",
    name: "excluded",
    revision: 2,
    settings: applyImport(empty, file),
    days: [
      {
        date: "2026-01-01",
        measurements: { weight: 70 },
        nutrition: { kcal: 2200, protein: 100, carbs: 280, fat: 75 },
        recovery: null,
      },
    ],
    workouts: [],
    photos: [],
    versions: [],
  },
  { from: "2026-01-01", to: "2026-01-07" },
);
output.exportedAt = "2026-01-07T10:00:00Z";
mkdirSync("docs/examples", { recursive: true });
for (const [key, schema, example] of [
  ["import", recommendations, file],
  ["export", exportSchema, output],
] as const) {
  writeFileSync(
    "docs/" + key + ".schema.json",
    json(z.toJSONSchema(schema, { reused: "ref" })),
  );
  writeFileSync("docs/examples/" + key + ".json", json(example));
}
writeFileSync(
  "public/instructions.txt",
  readFileSync("docs/chatgpt-instructions.md", "utf8") +
    "\n\nJSON Schema trainlog.recommendations\n" +
    JSON.stringify(z.toJSONSchema(recommendations, { reused: "ref" })),
);
