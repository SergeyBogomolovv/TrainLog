import { z } from "zod";
import {
  Day,
  State,
  Workout,
  day,
  period,
  program,
  personal,
  workout,
  analysis,
  shift,
} from "./model";
import { completed, volume } from "./training";
export const round = (n: number) => Math.round(n * 100) / 100;
export const mean = (xs: number[]) =>
  xs.length ? round(xs.reduce((a, b) => a + b, 0) / xs.length) : null;
export const minutes = (w: Workout) =>
  w.finishedAt
    ? round((Date.parse(w.finishedAt) - Date.parse(w.startedAt)) / 60000)
    : 0;
export function averages(days: Day[], key: "nutrition" | "recovery") {
  const fields =
    key === "nutrition"
      ? ["kcal", "protein", "fat", "carbs", "fiber"]
      : ["sleep", "steps", "stress", "energy"];
  return Object.fromEntries(
    fields.map((f) => [
      f,
      mean(
        days.flatMap((d) => {
          const v = (d[key] as Record<string, unknown> | null)?.[f];
          return typeof v === "number" ? [v] : [];
        }),
      ),
    ]),
  );
}
export function line(days: Day[], metric: string) {
  const points = days.flatMap((d) =>
    d.measurements?.[metric] != null
      ? [{ date: d.date, value: d.measurements[metric] }]
      : [],
  );
  return points.map((p, i) => ({
    ...p,
    average: mean(
      points
        .slice(Math.max(0, i - 6), i + 1)
        .filter((d) => d.date >= shift(p.date, -6))
        .map((d) => d.value),
    )!,
  }));
}
export function results(history: Workout[]) {
  const exercises = new Map<
    string,
    {
      id: string;
      name: string;
      points: {
        date: string;
        weight: number;
        reps: number;
        sets: number;
        totalReps: number;
        volume: number;
      }[];
    }
  >();
  const groups = new Map<
    string,
    {
      name: string;
      direct: number;
      indirect: number;
      directKg: number;
      indirectKg: number;
    }
  >();
  for (const w of history)
    for (const e of w.data.exercises) {
      const sets = e.sets.filter((s) => s.done && !s.warmup && !e.skipped);
      if (!sets.length) continue;
      const { id, name, primary, secondary } = e.plan;
      if (!exercises.has(id)) exercises.set(id, { id, name, points: [] });
      const ex = exercises.get(id)!;
      ex.name = name;
      const weight = Math.max(...sets.map((s) => s.weight!));
      ex.points.push({
        date: w.date,
        weight,
        reps: Math.max(
          ...sets.filter((s) => s.weight === weight).map((s) => s.reps!),
        ),
        sets: sets.length,
        totalReps: sets.reduce((n, s) => n + s.reps!, 0),
        volume: round(volume(sets)),
      });
      for (const group of new Set([...primary, ...secondary])) {
        const g = groups.get(group) ?? {
          name: group,
          direct: 0,
          indirect: 0,
          directKg: 0,
          indirectKg: 0,
        };
        const k = primary.includes(group) ? "direct" : "indirect";
        g[k] += sets.length;
        g[`${k}Kg`] = round(g[`${k}Kg`] + volume(sets));
        groups.set(group, g);
      }
    }
  return {
    exerciseProgress: [...exercises.values()],
    muscleGroupVolume: [...groups.values()],
  };
}
const n = z.number(),
  date = z.iso.date();
const trend = z.array(z.strictObject({ date, value: n, average: n }));
const avg = z.record(z.string(), n.nullable());
export const exportSchema = personal.extend({
  schemaVersion: z.literal(1),
  type: z.literal("trainlog.export"),
  exportedAt: z.iso.datetime(),
  baseRevision: z.int().positive(),
  period,
  units: z.strictObject({
    weight: z.literal("kg"),
    measurements: z.literal("cm"),
    energy: z.literal("kcal"),
  }),
  activeProgram: program.nullable(),
  analysis: analysis.nullable(),
  workouts: z.array(workout),
  bodyMeasurements: z.array(day.pick({ date: true, measurements: true })),
  nutritionLogs: z.array(day.pick({ date: true, nutrition: true })),
  recoveryLogs: z.array(day.pick({ date: true, recovery: true })),
  summary: z.strictObject({
    workoutFrequency: z.strictObject({
      total: n,
      perWeek: n,
      averageMinutes: n.nullable(),
      workingSets: n,
      programWorkouts: n,
      plannedSets: n,
      completedPlannedSets: n,
      adherencePercent: n.nullable(),
    }),
    bodyWeightTrend: trend,
    measurementsTrend: z.record(z.string(), trend),
    exerciseProgress: z.array(
      z.strictObject({
        id: z.string(),
        name: z.string(),
        points: z.array(
          z.strictObject({
            date,
            weight: n,
            reps: n,
            sets: n,
            totalReps: n,
            volume: n,
          }),
        ),
      }),
    ),
    muscleGroupVolume: z.array(
      z.strictObject({
        name: z.string(),
        direct: n,
        indirect: n,
        directKg: n,
        indirectKg: n,
      }),
    ),
    nutritionAverages: avg,
    recoveryAverages: avg,
    dataCompleteness: z.strictObject({
      days: n,
      nutritionDays: n,
      recoveryDays: n,
      measurementDays: n,
      weightDays: n,
    }),
  }),
});
export function report(state: State, range: z.infer<typeof period>) {
  const inside = (x: { date: string }) =>
    x.date >= range.from && x.date <= range.to;
  const days = state.days
    .filter(inside)
    .sort((a, b) => a.date.localeCompare(b.date));
  const workouts = state.workouts
    .filter((w) => w.finishedAt && inside(w))
    .reverse();
  const total = (Date.parse(range.to) - Date.parse(range.from)) / 86400000 + 1;
  const { programs, activeId, ...personalData } = state.settings;
  const scheduled = workouts.filter((w) => w.programId);
  let plannedSets = 0,
    completedPlannedSets = 0;
  for (const w of scheduled)
    for (const e of w.data.exercises) {
      if (e.extra) continue;
      plannedSets += e.plan.sets;
      completedPlannedSets += e.skipped
        ? 0
        : Math.min(
            e.plan.sets,
            e.sets.filter((s) => s.done && !s.warmup).length,
          );
    }
  const measurements = [
    ...new Set(days.flatMap((d) => Object.keys(d.measurements ?? {}))),
  ].filter((k) => k !== "weight");
  const bodyMeasurements = days
    .filter((d) => d.measurements)
    .map(({ date, measurements }) => ({ date, measurements }));
  const nutritionLogs = days
    .filter((d) => d.nutrition)
    .map(({ date, nutrition }) => ({ date, nutrition }));
  const recoveryLogs = days
    .filter((d) => d.recovery)
    .map(({ date, recovery }) => ({ date, recovery }));
  const bodyWeightTrend = line(days, "weight");
  return exportSchema.parse({
    schemaVersion: 1,
    type: "trainlog.export",
    exportedAt: new Date().toISOString(),
    baseRevision: state.revision,
    period: range,
    units: { weight: "kg", measurements: "cm", energy: "kcal" },
    ...personalData,
    activeProgram: programs.find((p) => p.id === activeId) ?? null,
    workouts,
    bodyMeasurements,
    nutritionLogs,
    recoveryLogs,
    summary: {
      workoutFrequency: {
        total: workouts.length,
        perWeek: round((workouts.length * 7) / total),
        averageMinutes: mean(workouts.map(minutes)),
        workingSets: workouts.reduce(
          (n, w) => n + completed(w.data, true).length,
          0,
        ),
        programWorkouts: scheduled.length,
        plannedSets,
        completedPlannedSets,
        adherencePercent: plannedSets
          ? round((100 * completedPlannedSets) / plannedSets)
          : null,
      },
      bodyWeightTrend,
      measurementsTrend: Object.fromEntries(
        measurements.map((k) => [k, line(days, k)]),
      ),
      ...results(workouts),
      nutritionAverages: averages(days, "nutrition"),
      recoveryAverages: averages(days, "recovery"),
      dataCompleteness: {
        days: total,
        nutritionDays: nutritionLogs.length,
        recoveryDays: recoveryLogs.length,
        measurementDays: bodyMeasurements.length,
        weightDays: bodyWeightTrend.length,
      },
    },
  });
}
