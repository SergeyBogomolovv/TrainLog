"use client";
import { useState } from "react";
import {
  LineChart,
  Line,
  Tooltip,
  XAxis,
  YAxis,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import { Plus, Camera } from "lucide-react";
import { Day, dateKey, shift } from "@/lib/model";
import { line, averages, results } from "@/lib/report";
import {
  Field,
  fmt,
  api,
  message,
  Meter,
  Sheet,
  Tabs,
  useDiary,
} from "./shared";
import { Button } from "./ui/button";
const measures: Record<string, string> = {
  weight: "Вес",
  waist: "Талия",
  chest: "Грудь",
  biceps: "Бицепс",
  thigh: "Бедро",
};
const nutrients = {
  kcal: "Калории",
  protein: "Белки",
  fat: "Жиры",
  carbs: "Углеводы",
  fiber: "Клетчатка",
};
const wellness = {
  sleep: "Сон, ч",
  steps: "Шаги",
  stress: "Стресс, 1–10",
  energy: "Энергия, 1–10",
  feeling: "Самочувствие",
  notes: "Заметки",
};
export const keys = <T extends object>(o: T) =>
  Object.keys(o) as (keyof T & string)[];
type Kind = "measurements" | "recovery" | "nutrition";
function RecordForm({
  date,
  kind,
  close,
}: {
  date: string;
  kind: Kind;
  close: () => void;
}) {
  const { state, run } = useDiary();
  const old = state.days.find((d) => d.date === date)?.[kind];
  const [values, set] = useState<Record<string, number | string>>({ ...old }),
    [custom, rename] = useState("");
  const labels: Record<string, string> =
    kind === "measurements"
      ? {
          ...Object.fromEntries(
            state.days.flatMap((d) =>
              Object.keys(d.measurements ?? {}).map((k) => [k, k]),
            ),
          ),
          ...Object.fromEntries(Object.keys(values).map((k) => [k, k])),
          ...measures,
        }
      : kind === "nutrition"
        ? nutrients
        : wellness;
  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = Object.fromEntries(
          Object.entries(values).filter(([, v]) => v !== ""),
        );
        if (
          await run({
            op: "day",
            date,
            values: { [kind]: Object.keys(data).length ? data : null },
          })
        )
          close();
      }}
    >
      <div className="grid2">
        {keys(labels).map((k) => {
          const text = kind === "recovery" && ["feeling", "notes"].includes(k);
          const unit =
            kind === "measurements"
              ? k === "weight"
                ? ", кг"
                : ", см"
              : kind === "nutrition"
                ? k === "kcal"
                  ? ", ккал"
                  : ", г"
                : "";
          return (
            <Field
              key={k}
              required={kind === "nutrition" && k !== "fiber"}
              title={labels[k] + unit}
              value={values[k]}
              type={text ? "area" : "number"}
              on={(v) => set({ ...values, [k]: text || v === "" ? v : +v })}
            />
          );
        })}
      </div>
      {kind === "measurements" && (
        <div className="row items-end [&>label]:flex-1">
          <Field
            title="Свой замер"
            hint="Например, шея"
            value={custom}
            on={rename}
          />
          <Button
            size="icon"
            aria-label="Добавить замер"
            disabled={!custom.trim() || custom.trim() in labels}
            onClick={() => {
              set({ ...values, [custom.trim()]: "" });
              rename("");
            }}
          >
            <Plus />
          </Button>
        </div>
      )}
      <Button type="submit">Сохранить</Button>
    </form>
  );
}
function Chart({
  points,
  fields,
}: {
  points: object[];
  fields: Record<string, string>;
}) {
  if (!points.length)
    return <p className="dim">Добавьте запись, чтобы увидеть динамику.</p>;
  return (
    <div className="h-60 w-full min-w-0 overflow-clip text-xs [contain:inline-size]">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 10, right: 12 }}>
          <CartesianGrid stroke="var(--line)" vertical={false} />
          <XAxis dataKey="date" tickFormatter={(v) => fmt(v)} minTickGap={20} />
          <YAxis width={42} domain={["auto", "auto"]} />
          <Tooltip
            contentStyle={{
              background: "var(--panel)",
              borderRadius: 10,
              border: "1px solid var(--line)",
            }}
          />
          <Legend />
          {keys(fields).map((field, i) => (
            <Line
              key={field}
              name={fields[field]}
              dataKey={field}
              stroke={i ? "#57a6ee" : "var(--accent)"}
              strokeWidth={2.5}
              dot={{ r: 3 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
function Photos() {
  const { state, reload, notify } = useDiary();
  const [date, set] = useState(dateKey()),
    [id, show] = useState("");
  return (
    <>
      <Field title="Дата фото" type="date" value={date} on={set} />
      <label className="panel items-center cursor-pointer">
        <Camera />
        Загрузить фото
        <input
          type="file"
          className="sr-only"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            try {
              await api("photo?date=" + date, file);
              await reload();
            } catch (e) {
              notify(message(e));
            }
          }}
        />
        <small>Доступно только вам · до 12 МБ</small>
      </label>
      <div className="grid2">
        {state.photos.map((p) => (
          <button key={p.id} onClick={() => show(p.id)}>
            <img
              className="aspect-square object-cover rounded-xl mb-2"
              src={"/api/photo?id=" + p.id}
              alt={p.date}
            />
            {fmt(p.date, true)}
          </button>
        ))}
      </div>
      {id && (
        <Sheet title="Фото прогресса" close={() => show("")}>
          <img
            className="max-h-[65dvh] mx-auto"
            alt="Прогресс"
            src={"/api/photo?id=" + id}
          />
          <Button
            variant="destructive"
            className="w-full mt-3"
            onClick={async () => {
              if (confirm("Удалить фотографию?"))
                try {
                  await api("photo?id=" + id, undefined, "DELETE");
                  show("");
                  await reload();
                } catch (e) {
                  notify(message(e));
                }
            }}
          >
            Удалить
          </Button>
        </Sheet>
      )}
    </>
  );
}
export function Progress() {
  const { state } = useDiary();
  const [tab, set] = useState(0),
    [metric, choose] = useState("weight"),
    [date, open] = useState(""),
    [id, pick] = useState("");
  const metrics = {
    ...Object.fromEntries(
      state.days.flatMap((d) => keys(d.measurements ?? {}).map((k) => [k, k])),
    ),
    ...measures,
  };
  const data = line([...state.days].reverse(), metric);
  const ex = results([...state.workouts].reverse()).exerciseProgress,
    selected = ex.find((e) => e.id === id) ?? ex[0];
  return (
    <>
      <h1>Прогресс</h1>
      <Tabs tabs={["Замеры", "Сила", "Фото"]} active={tab} set={set} />
      {tab === 0 ? (
        <>
          <div className="panel stack">
            <select
              aria-label="Показатель"
              value={metric}
              onChange={(e) => choose(e.target.value)}
            >
              {keys(metrics).map((k) => (
                <option key={k} value={k}>
                  {metrics[k]}
                </option>
              ))}
            </select>
            <h2>
              {data.at(-1)?.value ?? "—"} {metric === "weight" ? "кг" : "см"}
            </h2>
            <Chart
              points={data}
              fields={
                metric === "weight"
                  ? { value: "Вес, кг", average: "Среднее за 7 дней" }
                  : { value: metrics[metric] + ", см" }
              }
            />
            <Button onClick={() => open(dateKey())}>
              <Plus />
              Записать замеры
            </Button>
          </div>
          {state.days
            .filter((d) => d.measurements)
            .map((d) => (
              <button
                key={d.date}
                className="panel text-left"
                onClick={() => open(d.date)}
              >
                <b>{fmt(d.date, true)}</b>
                <p className="dim">
                  {Object.entries(d.measurements!)
                    .map(([k, v]) => (metrics[k] || k) + " " + v)
                    .join(" · ")}
                </p>
              </button>
            ))}
          {date && (
            <Sheet title="Замеры тела" close={() => open("")}>
              <div className="stack">
                <Field title="Дата" type="date" value={date} on={open} />
                <RecordForm
                  key={date}
                  date={date}
                  kind="measurements"
                  close={() => open("")}
                />
              </div>
            </Sheet>
          )}
        </>
      ) : tab === 1 ? (
        selected ? (
          <>
            <div className="stack panel">
              <select
                aria-label="Упражнение"
                value={selected.id}
                onChange={(e) => pick(e.target.value)}
              >
                {ex.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              <h2>
                Рекорд · {Math.max(...selected.points.map((p) => p.weight))} кг
              </h2>
              <Chart
                points={selected.points}
                fields={{
                  weight: "Рабочий вес, кг",
                  reps: "Повторы с этим весом",
                }}
              />
            </div>
            {state.workouts.flatMap((w) =>
              w.data.exercises
                .filter((e) => e.plan.id === selected.id && !e.skipped)
                .map((e, i) => (
                  <div className="panel" key={w.id + i}>
                    <b>{fmt(w.date, true)}</b>
                    <p>
                      {e.sets
                        .filter((s) => s.done && !s.warmup)
                        .map((s) => s.weight + " кг × " + s.reps)
                        .join(" · ") || "Нет рабочих подходов"}
                    </p>
                  </div>
                )),
            )}
          </>
        ) : (
          <p className="panel dim">
            Здесь появятся рабочие веса и личные рекорды после тренировки.
          </p>
        )
      ) : (
        <Photos />
      )}
    </>
  );
}
export function Nutrition() {
  const { state } = useDiary();
  const [tab, set] = useState(0),
    [date, choose] = useState(dateKey()),
    [form, open] = useState(false);
  const kind = tab ? "recovery" : "nutrition",
    labels = tab ? wellness : nutrients;
  const day = state.days.find((d) => d.date === date);
  const week = state.days.filter(
      (d) => d.date <= date && d.date >= shift(date, -6) && d[kind],
    ),
    avg = averages(week, kind);
  const targets = state.settings.nutritionTargets;
  function summary(d: Day) {
    return Object.entries(d[kind] ?? {})
      .map(([k, v]) => (labels as Record<string, string>)[k] + " " + v)
      .join(" · ");
  }
  return (
    <>
      <h1>{tab ? "Восстановление" : "Питание"}</h1>
      <Tabs tabs={["Питание", "Восстановление"]} active={tab} set={set} />
      <div className="panel stack">
        <Field
          title="Дата"
          type="date"
          value={date}
          on={(v) => choose(v || dateKey())}
        />
        {tab ? (
          <p>{day?.recovery ? summary(day) : "Нет записи за этот день"}</p>
        ) : (
          keys(nutrients).map((k) => (
            <Meter
              key={k}
              title={
                nutrients[k] +
                (k === "fiber" && targets.fiberMax
                  ? " (до " + targets.fiberMax + " г)"
                  : "")
              }
              unit={k === "kcal" ? "ккал" : "г"}
              target={targets[k]}
              value={day?.nutrition?.[k]}
            />
          ))
        )}
        <Button onClick={() => open(true)}>
          {day?.[kind] ? "Изменить запись" : "Добавить запись"}
        </Button>
      </div>
      <div className="panel stack">
        <h2>Среднее за 7 дней</h2>
        <small>
          {fmt(shift(date, -6))} — {fmt(date)} · Дней с записью: {week.length}
        </small>
        {Object.entries(avg).map(([k, v]) => (
          <div key={k} className="row">
            <span className="dim">{(labels as Record<string, string>)[k]}</span>
            <b>{v ?? "—"}</b>
          </div>
        ))}
      </div>
      {state.days.some((d) => d[kind]) && <h2>История</h2>}
      {state.days
        .filter((d) => d[kind])
        .map((d) => (
          <button
            className="panel text-left"
            key={d.date}
            onClick={() => {
              choose(d.date);
              open(true);
            }}
          >
            <b>{fmt(d.date, true)}</b>
            <p className="dim">{summary(d)}</p>
          </button>
        ))}
      {form && (
        <Sheet title={fmt(date, true)} close={() => open(false)}>
          <RecordForm date={date} kind={kind} close={() => open(false)} />
        </Sheet>
      )}
    </>
  );
}
