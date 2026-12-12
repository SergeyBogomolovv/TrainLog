import test from "node:test";
import assert from "node:assert/strict";
import Ajv from "ajv/dist/2020";
import { readFileSync } from "node:fs";
import {
  command,
  Day,
  empty,
  recommendations,
  State,
  Workout,
} from "../lib/model";
import { applyImport, nextDay, prepare, startData } from "../lib/training";
import { averages, exportSchema, line, report } from "../lib/report";
const read = (path: string) => JSON.parse(readFileSync(path, "utf8"));
const file = recommendations.parse(read("docs/examples/import.json"));
const single = file.changes.program!;
const program = {
  ...single,
  days: [...single.days, { ...single.days[0], id: "b", name: "B" }],
};
const initial = applyImport(empty, { ...file, changes: { program } });
function session(): Workout {
  return {
    id: "w",
    version: 1,
    startedAt: "2026-01-03T11:00:00Z",
    finishedAt: "2026-01-03T12:15:00Z",
    programId: program.id,
    dayId: "a",
    date: "2026-01-03",
    data: startData(program, []),
  };
}
test("A → B → A, пропуски, черновик и свободное занятие не меняют очередь", () => {
  const a = session(),
    b = { ...a, dayId: "b", finishedAt: "2026-02-02T13:00:00Z" };
  assert.equal(nextDay(program, []).id, "a");
  assert.equal(
    nextDay(program, [a, { ...b, finishedAt: null }, { ...b, programId: null }])
      .id,
    "b",
  );
  assert.equal(nextDay(program, [a, b]).id, "a");
});
test("Новая версия плана сохраняет старую программу и снимок занятия", () => {
  const w = session(),
    copy = structuredClone(initial),
    p = structuredClone(program);
  p.days[0].exercises[0].weight = 50;
  const updated = applyImport(initial, { ...file, changes: { program: p } });
  assert.equal(updated.programs.length, 1);
  assert.equal(updated.programs[0].days[0].exercises[0].weight, 50);
  assert.deepEqual(initial, copy);
  assert.equal(w.data.exercises[0].plan.weight, 30);
});
test("Частичные изменения, строгий формат, запрет корректировки истории", () => {
  const r = applyImport(initial, {
    ...file,
    changes: { nutritionTargets: { kcal: 2300 } },
  });
  assert.deepEqual(r.programs, initial.programs);
  assert.equal(r.nutritionTargets.kcal, 2300);
  for (const bad of [
    { schemaVersion: 2 },
    { changes: { workouts: [] } },
    {
      changes: {
        program: { ...program, days: [program.days[0], program.days[0]] },
      },
    },
    { baseRevision: 0 },
  ]) {
    assert.equal(recommendations.safeParse({ ...file, ...bad }).success, false);
  }
  assert.equal(
    command.safeParse({ op: "restore", userId: "another", id: "v" }).success,
    false,
  );
});
const days: Day[] = [1, 8, 9].map((n, i) => ({
  date: "2026-01-0" + n,
  nutrition: i ? { kcal: i * 1000, fat: 35, carbs: 80, protein: 100 } : null,
  measurements: { weight: i ? 70 + i : 80 },
  recovery: i ? { steps: i * 2000 } : null,
}));
test("Семидневное окно и средние исключают пропуски", () => {
  assert.equal(line(days, "weight")[2].average, 71.5);
  assert.equal(averages(days, "nutrition").kcal, 1500);
  assert.equal(averages(days, "nutrition").fiber, null);
  assert.equal(averages(days, "recovery").steps, 3000);
});
test("Прямые и косвенные подходы, прогресс, исключение разминки и персональных полей", () => {
  const w = session(),
    e = w.data.exercises[0];
  Object.assign(e.sets[0], { done: true, warmup: true, weight: 15 });
  Object.assign(e.sets[1], { done: true, weight: 32, reps: 9 });
  assert.equal(prepare(e.plan, [w]).sets[0].weight, 32);
  const state: State = {
    days,
    workouts: [w, { ...w, finishedAt: null }],
    settings: initial,
    revision: 2,
    versions: [],
    userId: "private",
    name: "secret",
    photos: [{ id: "private", date: w.date }],
  };
  const out = report(state, { from: "2026-01-01", to: "2026-01-07" });
  assert.equal(out.workouts.length, 1);
  assert.equal(out.summary.workoutFrequency.averageMinutes, 75);
  assert.equal(out.summary.workoutFrequency.workingSets, 1);
  assert.equal(out.summary.workoutFrequency.adherencePercent, 33.33);
  assert.equal(out.summary.muscleGroupVolume[0].directKg, 288);
  assert.equal(out.summary.muscleGroupVolume[1].indirect, 1);
  assert.equal(out.summary.exerciseProgress[0].points[0].reps, 9);
  assert.equal(out.summary.nutritionAverages.kcal, null);
  assert.doesNotMatch(JSON.stringify(out), /private|secret|photos|userId/);
});
test("Примеры совместимы с Zod и JSON Schema 2020-12", () => {
  for (const type of ["import", "export"]) {
    const data = read("docs/examples/" + type + ".json");
    const validate = new Ajv({ strict: false, validateFormats: false }).compile(
      read("docs/" + type + ".schema.json"),
    );
    assert.ok(validate(data), JSON.stringify(validate.errors));
    (type === "import" ? recommendations : exportSchema).parse(data);
  }
});
