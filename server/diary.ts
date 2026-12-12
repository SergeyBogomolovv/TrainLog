import { isDeepStrictEqual } from "node:util";
import { Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import {
  Command,
  empty,
  Settings,
  State,
  settings,
  workout,
  day,
} from "@/lib/model";
import {
  applyImport,
  applyProgram,
  completed,
  nextDay,
  startData,
} from "@/lib/training";
import { report } from "@/lib/report";
import { db, Problem } from "./core";
type User = { id: string; name: string };
type Tx = Prisma.TransactionClient;
export async function load(tx: Tx, user: User): Promise<State> {
  const userId = user.id;
  const diary = await tx.diary.findUniqueOrThrow({
    where: { userId },
    include: {
      versions: {
        select: { id: true, source: true, revision: true, createdAt: true },
        orderBy: { revision: "desc" },
      },
      workouts: { orderBy: { finishedAt: "desc" } },
      days: { orderBy: { date: "desc" } },
      photos: { select: { id: true, date: true }, orderBy: { date: "desc" } },
    },
  });
  return {
    userId,
    name: user.name,
    settings: settings.parse(diary.settings),
    revision: diary.revision,
    workouts: diary.workouts.map(({ userId: _, startedAt, finishedAt, ...w }) =>
      workout.parse({
        ...w,
        startedAt: startedAt.toISOString(),
        finishedAt: finishedAt?.toISOString() ?? null,
      }),
    ),
    days: diary.days.map(({ userId: _, ...d }) => day.parse(d)),
    photos: diary.photos,
    versions: diary.versions.map((v) => ({
      ...v,
      createdAt: v.createdAt.toISOString(),
    })),
  };
}
export async function open(user: User) {
  await db.diary.upsert({
    where: { userId: user.id },
    create: { userId: user.id, settings: empty },
    update: {},
  });
  return db.$transaction((tx) => load(tx, user), {
    isolationLevel: "RepeatableRead",
  });
}
export async function execute(user: User, revision: number, c: Command) {
  const userId = user.id;
  return db.$transaction(
    async (tx) => {
      const d = await tx.diary.findUniqueOrThrow({ where: { userId } });
      const current = settings.parse(d.settings);
      let next: Settings | undefined,
        source = "",
        digest: string | undefined;
      if (c.op === "import" || c.op === "preview") {
        digest = createHash("sha256")
          .update(JSON.stringify(c.file))
          .digest("hex");
        if (
          await tx.version.findUnique({
            where: { userId_digest: { userId, digest } },
          })
        )
          throw new Problem("Файл уже применён", 409);
        if (c.file.baseRevision !== d.revision)
          throw new Problem("Устаревшая ревизия. Сделайте новый экспорт.", 409);
      }
      if (c.op !== "workout" && revision !== d.revision)
        throw new Problem("Дневник изменён. Обновите страницу.", 409);
      switch (c.op) {
        case "export":
          return report(await load(tx, user), c.period);
        case "preview":
          return { preview: applyImport(current, c.file) };
        case "import":
          next = applyImport(current, c.file);
          source = "Импорт рекомендаций";
          break;
        case "program":
          next = applyProgram(current, c.program);
          source = "Программа «" + c.program.name + "»";
          break;
        case "activate":
          if (!current.programs.some((p) => p.id === c.id))
            throw new Problem("Программа не найдена", 404);
          next = { ...current, activeId: c.id };
          source = "Смена программы";
          break;
        case "personal":
          next = { ...current, ...c.values };
          source = "Профиль и цели";
          break;
        case "version":
        case "restore": {
          const v = await tx.version.findFirst({ where: { userId, id: c.id } });
          if (!v) throw new Problem("Версия не найдена", 404);
          if (c.op === "version")
            return { snapshot: settings.parse(v.snapshot) };
          next = settings.parse(v.snapshot);
          source = "Возврат к версии " + v.revision;
          break;
        }
        case "day": {
          const values = Object.fromEntries(
            Object.entries(c.values).map(([k, v]) => [k, v ?? Prisma.DbNull]),
          );
          await tx.day.upsert({
            where: { userId_date: { userId, date: c.date } },
            create: { userId, date: c.date, ...values },
            update: values,
          });
          break;
        }
        case "start": {
          const history = (await load(tx, user)).workouts;
          if (history.some((w) => !w.finishedAt))
            throw new Problem("Уже есть активная тренировка", 409);
          const p = c.free
            ? undefined
            : current.programs.find((p) => p.id === current.activeId);
          if (!c.free && !p) throw new Problem("Выберите программу");
          await tx.workout.create({
            data: {
              userId,
              date: c.date,
              programId: p?.id,
              dayId: p ? nextDay(p, history).id : null,
              data: startData(p, history),
            },
          });
          break;
        }
        case "discard":
          await tx.workout.delete({
            where: { userId, id: c.id, version: c.version, finishedAt: null },
          });
          break;
        case "workout": {
          const row = await tx.workout.findFirst({
            where: { userId, id: c.id },
          });
          if (!row) throw new Problem("Тренировка не найдена", 404);
          // A reload can interrupt the response after an autosave was committed.
          if (
            !c.finish &&
            !row.finishedAt &&
            row.version === c.version + 1 &&
            isDeepStrictEqual(row.data, c.data)
          )
            return { saved: row.version };
          if (row.version !== c.version)
            throw new Problem("Тренировка изменена в другом окне", 409);
          if ((row.finishedAt || c.finish) && !completed(c.data).length)
            throw new Problem("Завершите хотя бы один подход");
          if (row.finishedAt && c.finish)
            throw new Problem("Тренировка уже завершена", 409);
          const saved = await tx.workout.update({
            where: { userId, id: c.id, version: c.version },
            data: {
              data: c.data,
              version: { increment: 1 },
              finishedAt: c.finish ? new Date() : undefined,
            },
          });
          if (!c.finish && !row.finishedAt) return { saved: saved.version };
          break;
        }
      }
      if (next)
        await tx.version.create({
          data: {
            userId,
            revision: d.revision,
            source,
            snapshot: current,
            digest,
          },
        });
      await tx.diary.update({
        where: { userId, revision: d.revision },
        data: { revision: { increment: 1 }, settings: next },
      });
      return load(tx, user);
    },
    { isolationLevel: "RepeatableRead" },
  );
}
