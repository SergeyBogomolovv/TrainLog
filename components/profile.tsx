"use client";
import { useState } from "react";
import {
  Copy,
  Download,
  Upload,
  LogOut,
  ChevronRight,
  Plus,
  X,
} from "lucide-react";
import { dateKey, shift, ImportFile, Settings } from "@/lib/model";
import { Button } from "./ui/button";
import { InstallHelp } from "./install-help";
import { api, Field, fmt, message, Sheet, useDiary } from "./shared";
import { keys } from "./daily";
const fields = {
  age: "Возраст",
  height: "Рост, см",
  weight: "Исходный вес, кг",
  experience: "Опыт тренировок",
  steps: "Шагов в день",
  sleep: "Сон",
  frequency: "Частота тренировок",
  duration: "Длительность",
  preferences: "Предпочтения и ограничения",
};
const food = {
  kcal: "Калории, ккал",
  protein: "Белки, г",
  fat: "Жиры, г",
  carbs: "Углеводы, г",
  fiber: "Клетчатка от, г",
  fiberMax: "Клетчатка до, г",
};
const labels: Record<string, string> = {
  ...fields,
  ...food,
  weight: "Вес",
  profile: "Профиль",
  goals: "Цели",
  nutritionTargets: "Питание",
  trainingGuidelines: "Тренировки",
  recoveryGuidelines: "Восстановление",
  text: "Рекомендации",
  programs: "Программы",
  analysis: "Анализ",
  summary: "Вывод",
  observations: "Наблюдения",
  recommendations: "Советы",
  days: "Дни",
  exercises: "Упражнения",
  name: "Название",
  primary: "Основные мышцы",
  secondary: "Дополнительные",
  sets: "Подходы",
  min: "Повторы от",
  max: "Повторы до",
  weightMax: "Вес до",
  rir: "RIR",
  rest: "Отдых",
  notes: "Заметки",
  alternatives: "Замены",
  weeks: "Недель",
  start: "Начало",
  description: "Описание",
  guidelines: "Указания",
  activeId: "Активная программа",
  target: "Значение",
  unit: "Единица",
};
function Personal({ close }: { close: () => void }) {
  const {
    state: { settings: s },
    run,
  } = useDiary();
  const [profile, set] = useState(s.profile),
    [goals, update] = useState(s.goals),
    [nutritionTargets, change] = useState(s.nutritionTargets);
  return (
    <Sheet title="Профиль и цели" close={close}>
      <div className="stack">
        {keys(fields).map((k) => {
          const num = ["age", "weight", "height", "steps"].includes(k);
          return (
            <Field
              key={k}
              title={fields[k]}
              type={num ? "number" : "text"}
              value={profile[k]}
              on={(v) =>
                set({ ...profile, [k]: num ? (v ? +v : undefined) : v })
              }
            />
          );
        })}
        <h2>Цели</h2>
        {goals.map((g, i) => (
          <div className="stack" key={i}>
            <div className="row">
              <input
                aria-label="Цель"
                placeholder="Например, набор массы"
                value={g.name}
                onChange={(e) =>
                  update(
                    goals.map((x) =>
                      x === g ? { ...g, name: e.target.value } : x,
                    ),
                  )
                }
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label="Убрать цель"
                onClick={() => update(goals.filter((x) => x !== g))}
              >
                <X />
              </Button>
            </div>
            <div className="grid2">
              <Field
                type="number"
                title="Значение (необязательно)"
                value={g.target}
                on={(v) =>
                  update(
                    goals.map((x) =>
                      x === g ? { ...x, target: v ? +v : undefined } : x,
                    ),
                  )
                }
              />
              <Field
                title="Единица измерения"
                value={g.unit}
                on={(v) =>
                  update(goals.map((x) => (x === g ? { ...x, unit: v } : x)))
                }
              />
            </div>
          </div>
        ))}
        <Button
          variant="secondary"
          onClick={() => update([...goals, { name: "" }])}
        >
          <Plus />
          Цель
        </Button>
        <h2>Питание в день</h2>
        <div className="grid2">
          {keys(food).map((k) => (
            <Field
              key={k}
              type="number"
              title={food[k]}
              value={nutritionTargets[k]}
              on={(v) =>
                change({ ...nutritionTargets, [k]: v ? +v : undefined })
              }
            />
          ))}
        </div>
        <Button
          onClick={async () => {
            if (
              await run({
                op: "personal",
                values: {
                  profile,
                  goals,
                  nutritionTargets,
                  trainingGuidelines: s.trainingGuidelines,
                  recoveryGuidelines: s.recoveryGuidelines,
                },
              })
            )
              close();
          }}
        >
          Сохранить
        </Button>
      </div>
    </Sheet>
  );
}
function settingsDiff(a: Settings, b: Settings) {
  const { activeId: oldId, ...before } = a;
  const { activeId: newId, ...after } = b;
  const changes = differences(before, after);
  if (oldId !== newId) {
    const active = (s: Settings) =>
      s.programs.find((p) => p.id === s.activeId)?.name ?? "Без программы";
    changes.unshift(labels.activeId + "\n" + active(a) + " → " + active(b));
  }
  return changes;
}
function differences(a: unknown, b: unknown, path = ""): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (a && b && typeof a === "object" && typeof b === "object") {
    const old = a as Record<string, unknown>,
      now = b as Record<string, unknown>;
    return Array.from(
      new Set([...Object.keys(old), ...Object.keys(now)]),
    ).flatMap((k) =>
      differences(old[k], now[k], path + " " + (labels[k] ?? Number(k) + 1)),
    );
  }
  const format = (x: unknown): string =>
    x == null
      ? "—"
      : typeof x !== "object"
        ? String(x)
        : Array.isArray(x)
          ? x.map(format).join(", ")
          : Object.entries(x)
              .filter(([k]) => k !== "id")
              .map(([k, v]) => (labels[k] || k) + " · " + format(v))
              .join("\n");
  return [path.trim() + "\n" + format(a) + " → " + format(b)];
}
function Exchange() {
  const { state, run, notify } = useDiary();
  const today = dateKey(),
    [range, choose] = useState("30"),
    [from, start] = useState(shift(today, -29)),
    [to, end] = useState(today);
  const [preview, show] = useState<{ file: ImportFile; diff: string[] }>();
  async function download() {
    try {
      const first = [...state.days, ...state.workouts].reduce(
        (x, d) => (d.date < x ? d.date : x),
        today,
      );
      const period =
        range === "custom"
          ? { from, to }
          : {
              from: range === "all" ? first : shift(today, 1 - Number(range)),
              to: today,
            };
      const data = await api("diary", {
        revision: state.revision,
        action: { op: "export", period },
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
      );
      a.download = "trainlog-" + today + ".json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      notify(message(e));
    }
  }
  return (
    <div className="stack panel">
      <h2>Обмен с ChatGPT</h2>
      <small>
        Ревизия {state.revision} · Файл содержит записи и заметки. Проверьте их
        перед отправкой.
      </small>
      <select
        aria-label="Период экспорта"
        value={range}
        onChange={(e) => choose(e.target.value)}
      >
        {[7, 14, 30, 90].map((n) => (
          <option key={n} value={n}>
            Последние {n} дней
          </option>
        ))}
        <option value="all">Вся история</option>
        <option value="custom">Свой период</option>
      </select>
      {range === "custom" && (
        <div className="grid2 date-range">
          <Field title="От" type="date" value={from} on={start} />
          <Field title="До" type="date" value={to} on={end} />
        </div>
      )}
      <Button onClick={download}>
        <Download />
        Экспорт JSON
      </Button>
      <Button
        variant="secondary"
        onClick={async () => {
          try {
            const r = await fetch("/instructions.txt");
            if (!r.ok) throw Error();
            await navigator.clipboard.writeText(await r.text());
            notify("Инструкция скопирована");
          } catch {
            notify("Копирование недоступно. Откройте /instructions.txt");
          }
        }}
      >
        <Copy />
        Скопировать инструкцию для ChatGPT
      </Button>
      <label className="flex-row items-center justify-center rounded-xl border border-line min-h-12 cursor-pointer">
        <Upload />
        Импорт рекомендаций
        <input
          className="sr-only"
          type="file"
          accept=".json,application/json"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            if (f.size > 1900000) return notify("Файл слишком большой");
            try {
              const file = JSON.parse((await f.text()).replace(/^\uFEFF/, ""));
              const r = await api("diary", {
                revision: state.revision,
                action: { op: "preview", file },
              });
              show({ file, diff: settingsDiff(state.settings, r.preview) });
            } catch (e) {
              notify(
                e instanceof SyntaxError ? "Некорректный JSON" : message(e),
              );
            }
          }}
        />
      </label>
      {preview && (
        <Sheet title="Предлагаемые изменения" close={() => show(undefined)}>
          <div className="stack">
            {preview.diff.map((v, i) => (
              <p
                key={i}
                className="whitespace-pre-line border-b border-line pb-3"
              >
                {v}
              </p>
            ))}
            {!preview.diff.length && "Изменений нет"}
            <Button
              disabled={!preview.diff.length}
              onClick={async () => {
                if (await run({ op: "import", file: preview.file })) {
                  show(undefined);
                  notify("Рекомендации применены");
                }
              }}
            >
              Подтвердить и применить
            </Button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
export function Profile() {
  const { state, logout, run } = useDiary(),
    [editing, edit] = useState(false);
  const s = state.settings;
  const [past, view] = useState<{
    id: string;
    revision: number;
    diff: string[];
  }>();
  async function inspect(id: string, revision: number) {
    try {
      const r = await api("diary", {
        revision: state.revision,
        action: { op: "version", id },
      });
      view({ id, revision, diff: settingsDiff(state.settings, r.snapshot) });
    } catch (e) {
      window.alert(message(e));
    }
  }
  const notes = [
    s.trainingGuidelines.text,
    s.recoveryGuidelines.text,
    s.analysis?.summary,
    ...(s.analysis?.observations ?? []),
    ...(s.analysis?.recommendations ?? []),
  ].filter(Boolean);
  return (
    <>
      <h1>Профиль</h1>
      <button className="panel text-left row" onClick={() => edit(true)}>
        <div>
          <h2>{state.name}</h2>
          <span className="dim">Профиль, цели и нормы питания</span>
        </div>
        <ChevronRight />
      </button>
      {editing && <Personal close={() => edit(false)} />}
      {notes.length > 0 && (
        <details className="panel">
          <summary>Рекомендации</summary>
          {notes.map((n, i) => (
            <p key={i} className="my-2 whitespace-pre-line">
              {n}
            </p>
          ))}
        </details>
      )}
      <Exchange />
      <details className="panel">
        <summary>История настроек · {state.versions.length}</summary>
        <small>
          Вернуть программу, цели и рекомендации до выбранного изменения. Записи
          дневника сохранятся.
        </small>
        {state.versions.map((v) => (
          <div key={v.id} className="row py-3">
            <div>
              <b>{v.source}</b>
              <p className="dim">
                {fmt(v.createdAt, true)} · № {v.revision}
              </p>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => inspect(v.id, v.revision)}
            >
              Сравнить
            </Button>
          </div>
        ))}
      </details>
      {past && (
        <Sheet
          title={"Возврат к версии " + past.revision}
          close={() => view(undefined)}
        >
          <div className="stack">
            {past.diff.map((v, i) => (
              <p
                key={i}
                className="whitespace-pre-line pb-3 border-b border-line"
              >
                {v}
              </p>
            ))}
            {!past.diff.length && "Изменений нет"}
            <Button
              disabled={!past.diff.length}
              onClick={async () => {
                if (await run({ op: "restore", id: past.id })) view(undefined);
              }}
            >
              Восстановить настройки
            </Button>
          </div>
        </Sheet>
      )}
      <InstallHelp />
      <Button variant="outline" onClick={logout}>
        <LogOut />
        Выйти
      </Button>
    </>
  );
}
