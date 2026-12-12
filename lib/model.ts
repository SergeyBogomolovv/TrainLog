import { z } from "zod";
export const id = z.string().regex(/^[A-Za-z0-9_-]{1,80}$/);
const note = z.string().max(3000),
  name = z.string().trim().min(1).max(120),
  num = z.number().min(0).max(100000),
  positive = z.int().min(1);
const list = z.array(name).max(50);
export const exercise = z
  .strictObject({
    id,
    name,
    primary: list,
    secondary: list,
    sets: positive.max(30),
    min: positive.max(999),
    max: positive.max(999),
    weight: num.nullable(),
    weightMax: num.nullable().optional(),
    rir: z.int().min(0).max(10),
    rest: z.int().min(0).max(3600),
    alternatives: list,
    notes: note,
  })
  .refine(
    (x) =>
      x.min <= x.max && (x.weightMax == null || x.weightMax >= (x.weight ?? 0)),
    "Проверьте диапазон веса и повторений",
  );
export type Exercise = z.infer<typeof exercise>;
const unique = (rows: { id: string }[]) =>
  new Set(rows.map((i) => i.id)).size === rows.length;
export const program = z.strictObject({
  id,
  name,
  description: note,
  goals: note,
  start: z.iso.date().nullable(),
  weeks: positive.max(520),
  frequency: positive.max(14),
  guidelines: note,
  days: z
    .array(
      z.strictObject({
        id,
        name,
        exercises: z
          .array(exercise)
          .min(1)
          .max(60)
          .refine(unique, "Упражнения дня должны быть разными"),
      }),
    )
    .min(1)
    .max(40)
    .refine(unique),
});
export type Program = z.infer<typeof program>;
export const setSchema = z
  .strictObject({
    weight: num.nullable(),
    reps: positive.max(999).nullable(),
    rir: z.int().min(0).max(10).nullable(),
    warmup: z.boolean(),
    done: z.boolean(),
    comment: note,
  })
  .refine(
    (s) => !s.done || (s.reps != null && s.weight != null),
    "Укажите вес (0 для собственного) и повторения",
  );
export type Entry = z.infer<typeof setSchema>;
export const workoutData = z.strictObject({
  name,
  comment: note,
  exercises: z
    .array(
      z.strictObject({
        plan: exercise,
        extra: z.boolean().optional(),
        skipped: z.boolean(),
        sets: z.array(setSchema).max(60),
      }),
    )
    .max(80),
});
export type Data = z.infer<typeof workoutData>;
export const workout = z.strictObject({
  id,
  version: positive,
  date: z.iso.date(),
  programId: id.nullable(),
  dayId: id.nullable(),
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime().nullable(),
  data: workoutData,
});
export type Workout = z.infer<typeof workout>;
export const diet = z.strictObject({
  kcal: num,
  protein: num,
  fat: num,
  carbs: num,
  fiber: num.optional(),
});
export const targets = diet.partial().extend({ fiberMax: num.optional() });
export const recovery = z
  .strictObject({
    sleep: z.number().min(0).max(24),
    steps: z.int().min(0).max(300000),
    stress: positive.max(10),
    energy: positive.max(10),
    feeling: note,
    notes: note,
  })
  .partial();
export const measures = z.record(
  name.refine((k) => !(k in Object.prototype)),
  num.positive(),
);
export const day = z.strictObject({
  date: z.iso.date(),
  measurements: measures.nullable(),
  nutrition: diet.nullable(),
  recovery: recovery.nullable(),
});
export type Day = z.infer<typeof day>;
export const profile = z
  .strictObject({
    age: positive.max(130),
    height: num,
    weight: num,
    experience: note,
    preferences: note,
    steps: num,
    sleep: note,
    frequency: note,
    duration: note,
  })
  .partial();
export const goals = z
  .array(
    z.strictObject({
      name,
      target: num.optional(),
      unit: z.string().max(30).optional(),
    }),
  )
  .max(100);
export const analysis = z.strictObject({
  summary: note,
  observations: z.array(note).max(50),
  recommendations: z.array(note).max(50),
});
const guidance = z.strictObject({ text: note });
export const personal = z.strictObject({
  profile,
  goals,
  nutritionTargets: targets,
  trainingGuidelines: guidance,
  recoveryGuidelines: guidance,
});
export const settings = personal.extend({
  programs: z.array(program).max(50).refine(unique),
  activeId: id.nullable(),
  analysis: analysis.nullable(),
});
export type Settings = z.infer<typeof settings>;
export const empty: Settings = {
  programs: [],
  activeId: null,
  analysis: null,
  profile: {},
  goals: [],
  nutritionTargets: {},
  trainingGuidelines: { text: "" },
  recoveryGuidelines: { text: "" },
};
export const recommendations = z
  .strictObject({
    schemaVersion: z.literal(1),
    type: z.literal("trainlog.recommendations"),
    generatedAt: z.iso.datetime({ offset: true }),
    baseRevision: positive,
    analysis: analysis.optional(),
    changes: personal.partial().extend({ program: program.optional() }),
  })
  .refine((x) => x.analysis || Object.keys(x.changes).length, "Нет изменений");
export type ImportFile = z.infer<typeof recommendations>;
export type Version = {
  id: string;
  createdAt: string;
  source: string;
  revision: number;
};
export type State = {
  name: string;
  userId: string;
  revision: number;
  settings: Settings;
  workouts: Workout[];
  days: Day[];
  versions: Version[];
  photos: { id: string; date: string }[];
};
export const period = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine((x) => x.from <= x.to, "Проверьте даты");
export const command = z.discriminatedUnion("op", [
  z.strictObject({
    op: z.literal("start"),
    date: z.iso.date(),
    free: z.boolean(),
  }),
  z.strictObject({
    op: z.literal("workout"),
    id,
    version: positive,
    data: workoutData,
    finish: z.boolean(),
  }),
  z.strictObject({ op: z.literal("discard"), id, version: positive }),
  z.strictObject({
    op: z.literal("day"),
    date: z.iso.date(),
    values: day.omit({ date: true }).partial(),
  }),
  z.strictObject({ op: z.literal("program"), program }),
  z.strictObject({ op: z.literal("activate"), id }),
  z.strictObject({ op: z.literal("personal"), values: personal }),
  z.strictObject({ op: z.literal("restore"), id }),
  z.strictObject({ op: z.literal("version"), id }),
  z.strictObject({ op: z.enum(["preview", "import"]), file: recommendations }),
  z.strictObject({ op: z.literal("export"), period }),
]);
export type Command = z.infer<typeof command>;
export function dateKey(d = new Date()) {
  return new Date(+d - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
export function shift(date: string, n: number) {
  return new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
}
export const uuid = () => crypto.randomUUID();
export function newExercise(name = ""): Exercise {
  return {
    id: uuid(),
    name,
    primary: [],
    secondary: [],
    sets: 3,
    min: 8,
    max: 12,
    weight: null,
    rir: 3,
    rest: 120,
    alternatives: [],
    notes: "",
  };
}
