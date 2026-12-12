"use client";
import { useState } from "react";
import {
  Play,
  Plus,
  ChevronRight,
  Pencil,
  CalendarDays,
  Scale,
  Clock3,
} from "lucide-react";
import { Field, fmt, Meter, Order, Sheet, Tabs, useDiary } from "./shared";
import { Button } from "./ui/button";
import {
  dateKey,
  Exercise,
  newExercise,
  Program,
  shift,
  uuid,
  Workout,
} from "@/lib/model";
import { completed, nextDay, volume, weightLabel } from "@/lib/training";
import { minutes, round } from "@/lib/report";
export function History({ w }: { w: Workout }) {
  const { edit } = useDiary();
  const sets = completed(w.data, true);
  return (
    <details className="panel">
      <summary className="row py-0">
        <div>
          <h3>{w.data.name}</h3>
          <small>
            {fmt(w.date, true)} · {Math.round(minutes(w))} мин · {sets.length}{" "}
            раб. подх. · {round(volume(sets))} кг
          </small>
        </div>
        <ChevronRight />
      </summary>
      <div className="stack mt-4">
        {w.data.exercises.map((e, i) => (
          <div key={i}>
            <b>{e.plan.name}</b>
            {e.skipped ? (
              <p className="dim">Пропущено</p>
            ) : (
              e.sets.map((s, j) => (
                <p key={j} className="dim">
                  {s.done ? "✓" : "—"} {s.warmup ? "Разминка · " : ""}
                  {s.weight ?? "—"} кг × {s.reps ?? "—"}
                  {s.rir != null ? " · RIR " + s.rir : ""} {s.comment}
                </p>
              ))
            )}
          </div>
        ))}
        {w.data.comment && <p>{w.data.comment}</p>}
        <Button variant="secondary" onClick={() => edit(w.id)}>
          <Pencil />
          Изменить результаты
        </Button>
      </div>
    </details>
  );
}
function Next() {
  const {
    state: { settings: s, workouts },
    run,
  } = useDiary();
  const p = s.programs.find((p) => p.id === s.activeId),
    day = p && nextDay(p, workouts);
  return (
    <div className="hero">
      <div className="eyebrow">
        {day ? "Следующая тренировка" : "Без программы"}
      </div>
      <h2>{day?.name ?? "Свободная тренировка"}</h2>
      <small>
        {day
          ? p?.name +
            " · Упражнений: " +
            day.exercises.length +
            " · Подходов: " +
            day.exercises.reduce((a, e) => a + e.sets, 0)
          : "Добавляйте упражнения по ходу занятия"}
      </small>
      <Button onClick={() => run({ op: "start", date: dateKey(), free: !day })}>
        <Play fill="currentColor" size={17} />
        Начать тренировку
      </Button>
    </div>
  );
}
export function Home() {
  const {
      state: { name, workouts, days, settings: s },
      go,
    } = useDiary(),
    today = dateKey();
  const current = days.find((d) => d.date === today)?.nutrition,
    t = s.nutritionTargets,
    p = s.programs.find((p) => p.id === s.activeId);
  const weight =
    days.find((d) => d.measurements?.weight)?.measurements?.weight ??
    s.profile.weight;
  const monday = shift(today, -((new Date().getDay() + 6) % 7)),
    count = workouts.filter((w) => w.date >= monday && w.date <= today).length;
  return (
    <>
      <div>
        <p className="dim mb-1 capitalize">
          {new Date().toLocaleDateString("ru-RU", {
            weekday: "long",
            day: "numeric",
            month: "long",
          })}
        </p>
        <h1>Привет, {name}!</h1>
      </div>
      <Next />
      {!p && (
        <Button variant="outline" onClick={() => go(1)}>
          Создать программу <ChevronRight />
        </Button>
      )}
      <div className="grid2">
        <button className="panel text-left" onClick={() => go(1)}>
          <CalendarDays className="text-accent mb-3" />
          <h2>
            {count}
            {p && " из " + p.frequency}
          </h2>
          <small>За эту неделю</small>
        </button>
        <button className="panel text-left" onClick={() => go(2)}>
          <Scale className="text-accent mb-3" />
          <h2>{weight ?? "—"} кг</h2>
          <small>Вес тела</small>
        </button>
      </div>
      <button className="panel stack text-left" onClick={() => go(3)}>
        <div className="row">
          <h2>Питание сегодня</h2>
          <ChevronRight />
        </div>
        <Meter
          title="Калории"
          unit="ккал"
          value={current?.kcal}
          target={t.kcal}
        />
        <Meter
          title="Белки"
          unit="г"
          value={current?.protein}
          target={t.protein}
        />
      </button>
      {workouts[0] && (
        <>
          <h2>Последняя тренировка</h2>
          <History w={workouts[0]} />
        </>
      )}
      <button className="panel text-left" onClick={() => go(4)}>
        <div className="row">
          <h2>Мои цели</h2>
          <ChevronRight />
        </div>
        {s.goals.length ? (
          s.goals.map((g, i) => (
            <p className="mt-2" key={i}>
              {g.name} {g.target} {g.unit}
            </p>
          ))
        ) : (
          <p className="dim mt-2">Добавить цели и настроить питание</p>
        )}
      </button>
    </>
  );
}
function ExerciseForm({ e, set }: { e: Exercise; set: (e: Exercise) => void }) {
  const edit = (change: Partial<Exercise>) => set({ ...e, ...change });
  return (
    <div className="stack">
      <Field title="Название" value={e.name} on={(name) => edit({ name })} />
      <div className="grid2">
        {(
          [
            ["sets", "Подходы"],
            ["rir", "Целевой RIR"],
            ["min", "Повторы от"],
            ["max", "Повторы до"],
            ["weight", "Вес, кг"],
            ["weightMax", "Верхняя граница, кг"],
            ["rest", "Отдых, с"],
          ] as const
        ).map(([k, label]) => (
          <Field
            key={k}
            type="number"
            title={label}
            value={e[k]}
            on={(v) => edit({ [k]: v === "" ? null : +v })}
          />
        ))}
      </div>
      {(
        [
          ["primary", "Основные мышцы"],
          ["secondary", "Дополнительные мышцы"],
          ["alternatives", "Варианты замены"],
        ] as const
      ).map(([k, label]) => (
        <label key={k}>
          {label}
          <input
            placeholder="Через запятую"
            defaultValue={e[k].join(", ")}
            onChange={(ev) =>
              edit({
                [k]: ev.target.value
                  .split(",")
                  .map((v) => v.trim())
                  .filter(Boolean),
              })
            }
          />
        </label>
      ))}
      <Field
        title="Техника и комментарии"
        type="area"
        value={e.notes}
        on={(notes) => edit({ notes })}
      />
    </div>
  );
}
function Editor({ initial, close }: { initial: Program; close: () => void }) {
  const [p, set] = useState(initial);
  const [expanded, expand] = useState<string[]>([]);
  const { run } = useDiary();
  function update(v: Partial<Program>) {
    set({ ...p, ...v });
  }
  const all = Array.from(
    new Map(
      p.days.flatMap((d) => d.exercises.map((e) => [e.id, e] as const)),
    ).values(),
  );
  return (
    <Sheet title="Программа" close={close}>
      <div className="stack">
        <Field
          title="Название программы"
          value={p.name}
          on={(name) => update({ name })}
        />
        <div className="grid2">
          <Field
            type="number"
            title="Недель"
            value={p.weeks}
            on={(v) => update({ weeks: +v })}
          />
          <Field
            type="number"
            title="Раз в неделю"
            value={p.frequency}
            on={(v) => update({ frequency: +v })}
          />
        </div>
        <Field
          title="Начало"
          type="date"
          value={p.start}
          on={(v) => update({ start: v || null })}
        />
        <details>
          <summary>Описание, цели и рекомендации</summary>
          <div className="stack">
            <Field
              title="Описание"
              value={p.description}
              on={(description) => update({ description })}
            />
            <Field
              title="Цели"
              value={p.goals}
              on={(goals) => update({ goals })}
            />
            <Field
              type="area"
              title="Рекомендации"
              value={p.guidelines}
              on={(guidelines) => update({ guidelines })}
            />
          </div>
        </details>
        {p.days.map((d, i) => {
          function change(v: Partial<typeof d>) {
            update({
              days: p.days.map((item) => (item === d ? { ...d, ...v } : item)),
            });
          }
          return (
            <div key={d.id} className="stack border-t border-line pt-4">
              <div className="row">
                <h2>День {i + 1}</h2>
                <Order
                  i={i}
                  items={p.days}
                  change={(days) => update({ days })}
                />
              </div>
              <Field
                title="Название тренировки"
                value={d.name}
                on={(name) => change({ name })}
              />
              {d.exercises.map((e, j) => (
                <details
                  className="rounded-xl bg-muted p-3"
                  key={e.id}
                  open={expanded.includes(d.id + ":" + e.id)}
                  onToggle={(ev) => {
                    const key = d.id + ":" + e.id,
                      opened = ev.currentTarget.open;
                    expand((prev) =>
                      prev.includes(key) === opened
                        ? prev
                        : opened
                          ? [...prev, key]
                          : prev.filter((x) => x !== key),
                    );
                  }}
                >
                  <summary>
                    {j + 1}. {e.name || "Упражнение"}
                  </summary>
                  <Order
                    items={d.exercises}
                    i={j}
                    change={(exercises) => change({ exercises })}
                  />
                  <ExerciseForm
                    e={e}
                    set={(item) =>
                      change({
                        exercises: d.exercises.map((v) => (v === e ? item : v)),
                      })
                    }
                  />
                </details>
              ))}
              <Button
                variant="outline"
                onClick={() => {
                  const exercise = newExercise();
                  expand([...expanded, d.id + ":" + exercise.id]);
                  change({ exercises: [...d.exercises, exercise] });
                }}
              >
                <Plus />
                Упражнение
              </Button>
              {all.some(
                (e) =>
                  !d.exercises.includes(e) &&
                  !d.exercises.some((a) => a.id === e.id),
              ) && (
                <select
                  aria-label="Добавить из другого дня"
                  value=""
                  onChange={(ev) =>
                    change({
                      exercises: [
                        ...d.exercises,
                        { ...all.find((e) => e.id === ev.target.value)! },
                      ],
                    })
                  }
                >
                  <option disabled value="">
                    Из другого дня
                  </option>
                  {all
                    .filter((e) => !d.exercises.some((a) => a.id === e.id))
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name}
                      </option>
                    ))}
                </select>
              )}
            </div>
          );
        })}
        <Button
          variant="secondary"
          onClick={() =>
            update({
              days: [
                ...p.days,
                {
                  id: uuid(),
                  name: "Тренировка " + (p.days.length + 1),
                  exercises: [],
                },
              ],
            })
          }
        >
          <Plus />
          Добавить день
        </Button>
        <Button
          onClick={async () => {
            if (await run({ op: "program", program: p })) close();
          }}
        >
          Сохранить и выбрать
        </Button>
      </div>
    </Sheet>
  );
}
export function Training() {
  const {
    state: { settings: s, workouts },
    run,
    go,
  } = useDiary();
  const [tab, set] = useState(0),
    [editor, edit] = useState<Program>();
  return (
    <>
      <h1>Тренировки</h1>
      <Tabs tabs={["Программы", "История"]} active={tab} set={set} />
      {tab === 1 ? (
        workouts.length ? (
          workouts.map((w) => <History key={w.id} w={w} />)
        ) : (
          <p className="panel dim">Здесь появятся завершённые тренировки.</p>
        )
      ) : (
        <>
          <Next />
          {s.activeId && (
            <Button
              variant="outline"
              onClick={() => run({ op: "start", free: true, date: dateKey() })}
            >
              Свободная тренировка
            </Button>
          )}
          {s.programs.map((p) => (
            <div className="panel stack" key={p.id}>
              <div className="row">
                <h2>{p.name}</h2>
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Редактировать"
                  onClick={() => edit(p)}
                >
                  <Pencil />
                </Button>
              </div>
              <div className="row">
                <small className="flex items-center gap-2">
                  <Clock3 />
                  {p.weeks} нед. · {p.frequency} раз в неделю
                </small>
                {s.activeId === p.id ? (
                  <b className="text-accent">Активна</b>
                ) : (
                  <Button
                    size="sm"
                    onClick={() => run({ op: "activate", id: p.id })}
                  >
                    Выбрать
                  </Button>
                )}
              </div>
              {[p.description, p.goals, p.guidelines]
                .filter(Boolean)
                .map((text, i) => (
                  <p className="dim whitespace-pre-line" key={i}>
                    {text}
                  </p>
                ))}
              {p.days.map((d) => (
                <details key={d.id}>
                  <summary>
                    {d.name} · {d.exercises.length} упр.
                  </summary>
                  {d.exercises.map((e) => (
                    <div className="py-2" key={e.id}>
                      <b>{e.name}</b>
                      <p className="dim">
                        {e.sets} × {e.min}–{e.max} · {weightLabel(e)} · RIR{" "}
                        {e.rir} · {e.rest} с
                      </p>
                      {e.notes}
                    </div>
                  ))}
                </details>
              ))}
            </div>
          ))}
          <Button
            onClick={() =>
              edit({
                id: uuid(),
                name: "",
                goals: "",
                description: "",
                start: dateKey(),
                weeks: 12,
                frequency: 3,
                guidelines: "",
                days: [{ id: uuid(), name: "Тренировка A", exercises: [] }],
              })
            }
          >
            <Plus />
            Новая программа
          </Button>
          <Button variant="outline" onClick={() => go(4)}>
            Импорт из JSON
          </Button>
          {editor && <Editor initial={editor} close={() => edit(undefined)} />}
        </>
      )}
    </>
  );
}
