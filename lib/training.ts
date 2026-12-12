import {
  Data,
  Entry,
  Exercise,
  ImportFile,
  Program,
  Settings,
  Workout,
  settings,
} from "./model";
export function nextDay(p: Program, history: Workout[]) {
  const last = history
    .filter((w) => w.finishedAt && w.programId === p.id)
    .sort((a, b) => b.finishedAt!.localeCompare(a.finishedAt!))[0];
  const index = p.days.findIndex((d) => d.id === last?.dayId);
  return p.days[(index + 1) % p.days.length];
}
export function previous(plan: Exercise, history: Workout[]) {
  for (const w of history) {
    if (!w.finishedAt) continue;
    const match = w.data.exercises.find(
      (e) => e.plan.id === plan.id && !e.skipped,
    );
    const sets = match?.sets.filter((s) => s.done && !s.warmup);
    if (sets?.length) return sets;
  }
  return [];
}
export function prepare(
  plan: Exercise,
  history: Workout[],
): Data["exercises"][number] {
  const old = previous(plan, history);
  return {
    plan,
    skipped: false,
    sets: Array.from({ length: plan.sets }, (_, i): Entry => ({
      weight: old[i]?.weight ?? plan.weight,
      reps: old[i]?.reps ?? plan.min,
      rir: old[i]?.rir ?? null,
      warmup: false,
      done: false,
      comment: "",
    })),
  };
}
export function startData(p: Program | undefined, history: Workout[]): Data {
  const day = p && nextDay(p, history);
  return {
    name: day ? day.name : "Свободная тренировка",
    comment: "",
    exercises: day?.exercises.map((e) => prepare(e, history)) ?? [],
  };
}
export function completed(data: Data, workOnly = false) {
  return data.exercises.flatMap((e) =>
    e.skipped ? [] : e.sets.filter((s) => s.done && (!workOnly || !s.warmup)),
  );
}
export const volume = (sets: Entry[]) =>
  sets.reduce((v, s) => v + (s.weight ?? 0) * (s.reps ?? 0), 0);
export function applyProgram(s: Settings, p: Program) {
  const programs = s.programs.slice();
  const i = programs.findIndex((o) => o.id === p.id);
  if (i === -1) programs.push(p);
  else programs[i] = p;
  return settings.parse({ ...s, programs, activeId: p.id });
}
export function applyImport(s: Settings, file: ImportFile) {
  const { program, profile, nutritionTargets, ...rest } = file.changes;
  const next = settings.parse({
    ...s,
    ...rest,
    profile: { ...s.profile, ...profile },
    nutritionTargets: { ...s.nutritionTargets, ...nutritionTargets },
    analysis: file.analysis ?? s.analysis,
  });
  return program ? applyProgram(next, program) : next;
}
export function weightLabel(p: Exercise) {
  return p.weight == null
    ? "Подобрать"
    : p.weight === 0
      ? "Свой вес"
      : p.weight + (p.weightMax ? "–" + p.weightMax : "") + " кг";
}
