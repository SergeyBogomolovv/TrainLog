"use client";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  MoreHorizontal,
  Plus,
  Timer,
  TimerOff,
  X,
  Trash2,
  ArrowLeftRight,
} from "lucide-react";
import { Button } from "./ui/button";
import {
  api,
  Field,
  HttpError,
  message,
  Order,
  Sheet,
  useDiary,
} from "./shared";
import { Data, Entry, Exercise, newExercise, Workout } from "@/lib/model";
import {
  completed,
  prepare,
  previous,
  volume,
  weightLabel,
} from "@/lib/training";
import { round } from "@/lib/report";
const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
};
type Draft = { data: Data; version: number };
function read(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as Draft | null;
  } catch {
    return null;
  }
}
export function Session({ workout: w }: { workout: Workout }) {
  const { state, run, edit, notify } = useDiary(),
    live = !w.finishedAt;
  const key = "trainlog:" + state.userId + ":" + w.id;
  const [initial] = useState(() => (live ? read(key) : null));
  const [data, set] = useState(initial?.data ?? w.data);
  const draft = useRef<Draft>({ data, version: initial?.version ?? w.version }),
    dirty = useRef(!!initial),
    sending = useRef<Promise<void> | null>(null);
  const [status, show] = useState(initial ? "На устройстве" : "Сохранено");
  const [now, tick] = useState(Date.now),
    [timer, toggle] = useState(
      () => localStorage.getItem(key + ":timer") !== "off",
    ),
    [until, rest] = useState(() => Number(localStorage.getItem(key + ":rest")));
  const [modal, open] = useState(""),
    [busy, wait] = useState(false),
    [selected, select] = useState<[number, number]>([0, 0]),
    [custom, name] = useState("");
  const [conflict, block] = useState(false);
  const history = state.workouts.filter(
    (h) => h.finishedAt && h.startedAt < w.startedAt,
  );
  const catalog = Array.from(
    new Map(
      [
        ...history.flatMap((h) => h.data.exercises.map((x) => x.plan)),
        ...state.settings.programs.flatMap((p) =>
          p.days.flatMap((d) => d.exercises),
        ),
      ].map((e) => [e.id, e]),
    ).values(),
  );
  function persist() {
    try {
      localStorage.setItem(key, JSON.stringify(draft.current));
    } catch {
      notify("Браузер не разрешил локальное сохранение");
    }
  }
  function update(next: Data) {
    draft.current.data = next;
    set(next);
    if (live) {
      dirty.current = true;
      persist();
      show("На устройстве");
    }
  }
  function sync() {
    if (!live || !dirty.current || sending.current || conflict) return;
    const { data: copy, version } = draft.current;
    sending.current = api("diary", {
      revision: state.revision,
      action: { op: "workout", id: w.id, version, data: copy, finish: false },
    })
      .then(({ saved }) => {
        draft.current.version = saved;
        if (draft.current.data === copy) {
          dirty.current = false;
          localStorage.removeItem(key);
          show("Сохранено");
        } else persist();
      })
      .catch((e) => {
        if (e instanceof HttpError && e.status === 409) {
          block(true);
          show("Конфликт версий");
        } else
          show(e instanceof HttpError ? e.message : "Нет сети · на устройстве");
      })
      .finally(() => {
        sending.current = null;
      });
  }
  useEffect(() => {
    if (!live || busy) return;
    const t = setInterval(() => tick(Date.now()), 1000),
      retry = setInterval(sync, 6000),
      save = setTimeout(sync, 550);
    window.addEventListener("online", sync);
    return () => {
      clearInterval(t);
      clearInterval(retry);
      clearTimeout(save);
      window.removeEventListener("online", sync);
    };
  }, [data, live, busy, conflict]);
  function countdown(end: number) {
    rest(end);
    localStorage.setItem(key + ":rest", String(end));
  }
  async function submit(discard = false) {
    wait(true);
    await sending.current;
    const base = { id: w.id, version: draft.current.version };
    const ok = await run(
      discard
        ? { op: "discard", ...base }
        : { op: "workout", ...base, data, finish: live },
    );
    if (ok) {
      for (const suffix of ["", ":rest", ":timer"])
        localStorage.removeItem(key + suffix);
      window.scrollTo(0, 0);
    } else wait(false);
  }
  function exercises(exercises: Data["exercises"]) {
    update({ ...data, exercises });
  }
  function change(i: number, v: Partial<Data["exercises"][number]>) {
    exercises(data.exercises.map((e, j) => (i === j ? { ...e, ...v } : e)));
  }
  function patch(i: number, j: number, v: Partial<Entry>) {
    const e = data.exercises[i],
      s = { ...e.sets[j], ...v };
    if (s.done && (!s.reps || s.weight == null || s.weight < 0)) {
      notify("Укажите вес (0 для собственного) и повторения");
      s.done = false;
    }
    if (s.done && v.done && timer && live)
      countdown(Date.now() + e.plan.rest * 1000);
    change(i, { sets: e.sets.map((a, k) => (j === k ? s : a)) });
  }
  const [idx, si] = selected,
    chosen = data.exercises[idx],
    entry = chosen?.sets[si];
  function add(p: Exercise) {
    const fresh = prepare(p, history);
    if (modal === "replace") change(idx, { ...fresh, extra: chosen.extra });
    else exercises([...data.exercises, { ...fresh, extra: true }]);
    open("");
    name("");
  }
  const sets = completed(data),
    all = data.exercises
      .filter((x) => !x.skipped)
      .reduce((n, e) => n + e.sets.length, 0);
  return (
    <div className="stack">
      <div className="sticky top-[env(safe-area-inset-top)] z-20 bg-[var(--base)] pb-3 pt-2">
        <div className="row">
          <div>
            <h2>{data.name}</h2>
            <small>
              {live
                ? clock(now - Date.parse(w.startedAt)) + " · " + status
                : "Исправление результатов"}
            </small>
          </div>
          <div className="flex items-center">
            {live && (
              <Button
                size="icon"
                variant="ghost"
                aria-label="Таймер отдыха"
                onClick={() => {
                  localStorage.setItem(key + ":timer", timer ? "off" : "on");
                  toggle(!timer);
                  countdown(0);
                }}
              >
                {timer ? <Timer /> : <TimerOff />}
              </Button>
            )}
            <Button
              size="sm"
              disabled={busy || conflict}
              onClick={() => (live ? open("finish") : submit())}
            >
              {live ? "Завершить" : "Сохранить"}
            </Button>
          </div>
        </div>
        <div className="bar">
          <div
            style={{ width: all ? (sets.length / all) * 100 + "%" : "0%" }}
          />
        </div>
        {live && timer && until > now && (
          <div className="row bg-muted p-2 mt-2 rounded-xl">
            <b className="text-accent">Отдых · {clock(until - now)}</b>
            <div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => countdown(until + 30000)}
              >
                +30 с
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Пропустить отдых"
                onClick={() => countdown(0)}
              >
                <X />
              </Button>
            </div>
          </div>
        )}
        {conflict && (
          <div className="stack panel">
            <p>
              На сервере другая версия. Локальные правки сохранены в этом
              браузере.
            </p>
            <Button
              variant="secondary"
              onClick={() => {
                if (
                  confirm("Загрузить с сервера и сбросить локальные правки?")
                ) {
                  localStorage.removeItem(key);
                  location.reload();
                }
              }}
            >
              Загрузить с сервера
            </Button>
          </div>
        )}
      </div>
      {!live && (
        <>
          <Field
            title="Комментарий"
            type="area"
            value={data.comment}
            on={(comment) => update({ ...data, comment })}
          />
          <Button variant="outline" onClick={() => edit("")}>
            Отменить правки
          </Button>
        </>
      )}
      {!data.exercises.length && (
        <p className="dim">
          Добавьте первое упражнение, чтобы записать подходы.
        </p>
      )}
      {data.exercises.map(({ plan: p, skipped, sets }, i) => {
        const old = previous(p, history);
        return (
          <section className="panel stack" key={p.id + i}>
            <div className="row">
              <h3>
                {i + 1}. {p.name}
              </h3>
              <Button
                size="icon"
                variant="secondary"
                aria-label="Настроить упражнение"
                onClick={() => {
                  select([i, 0]);
                  open("exercise");
                }}
              >
                <MoreHorizontal />
              </Button>
            </div>
            {skipped ? (
              <Button
                variant="outline"
                onClick={() => change(i, { skipped: false })}
              >
                Пропущено · Вернуть
              </Button>
            ) : (
              <>
                <p className="dim text-sm">
                  {p.sets} × {p.min}–{p.max} · {weightLabel(p)} · RIR {p.rir} ·{" "}
                  {p.rest} с
                </p>
                {p.notes && <small>{p.notes}</small>}
                <div className="set-grid dim text-xs">
                  <span>№</span>
                  <span>Было</span>
                  <span>Кг</span>
                  <span>Повт.</span>
                  <span>Готово</span>
                </div>
                {sets.map((s, j) => {
                  const prior =
                    old[sets.slice(0, j).filter((s) => !s.warmup).length];
                  return (
                    <div
                      className={"set-grid " + (s.done ? "checked" : "")}
                      key={j}
                    >
                      <button
                        aria-label={"Подход " + (j + 1)}
                        className="h-12 font-semibold"
                        onClick={() => {
                          select([i, j]);
                          open("set");
                        }}
                      >
                        {s.warmup ? "Р" : j + 1}
                        <MoreHorizontal className="mx-auto size-4" />
                      </button>
                      <small>
                        {!s.warmup && prior
                          ? prior.weight + "×" + prior.reps
                          : "—"}
                      </small>
                      {(["weight", "reps"] as const).map((k) => (
                        <input
                          key={k}
                          type="number"
                          step={k === "weight" ? "any" : 1}
                          inputMode={k === "weight" ? "decimal" : "numeric"}
                          aria-label={k === "weight" ? "Вес" : "Повторения"}
                          value={s[k] ?? ""}
                          placeholder="—"
                          onFocus={(e) => e.target.select()}
                          onChange={(e) =>
                            patch(i, j, {
                              [k]:
                                e.target.value === "" ? null : +e.target.value,
                            })
                          }
                        />
                      ))}
                      <Button
                        size="icon"
                        variant={s.done ? "default" : "secondary"}
                        aria-pressed={s.done}
                        aria-label="Выполнено"
                        onClick={() => patch(i, j, { done: !s.done })}
                      >
                        <Check />
                      </Button>
                    </div>
                  );
                })}
                <Button
                  variant="secondary"
                  onClick={() =>
                    change(i, {
                      sets: [
                        ...sets,
                        {
                          ...sets.at(-1),
                          weight: sets.at(-1)?.weight ?? p.weight,
                          reps: sets.at(-1)?.reps ?? p.min,
                          rir: null,
                          comment: "",
                          warmup: false,
                          done: false,
                        },
                      ],
                    })
                  }
                >
                  <Plus />
                  Подход
                </Button>
              </>
            )}
          </section>
        );
      })}
      <Button onClick={() => open("add")}>
        <Plus />
        Добавить упражнение
      </Button>
      {live && (
        <Button
          variant="ghost"
          className="text-danger"
          disabled={busy}
          onClick={() => {
            if (confirm("Удалить незавершённую тренировку?")) submit(true);
          }}
        >
          Отменить тренировку
        </Button>
      )}
      {modal && (
        <Sheet
          title={
            (
              {
                finish: "Итоги тренировки",
                exercise: chosen?.plan.name,
                set: "Подход " + (si + 1),
                replace: "Замена упражнения",
                add: "Добавить упражнение",
              } as Record<string, string>
            )[modal]
          }
          close={() => open("")}
        >
          <div className="stack">
            {modal === "set" && (
              <>
                <label className="flex-row items-center">
                  <input
                    type="checkbox"
                    checked={entry.warmup}
                    onChange={() => patch(idx, si, { warmup: !entry.warmup })}
                  />
                  Разминочный подход
                </label>
                <Field
                  title="Запас повторений (RIR)"
                  value={entry.rir}
                  type="number"
                  on={(v) => patch(idx, si, { rir: v ? +v : null })}
                />
                <Field
                  title="Комментарий"
                  type="area"
                  value={entry.comment}
                  on={(comment) => patch(idx, si, { comment })}
                />
                <Button onClick={() => open("")}>Готово</Button>
                <Button
                  variant="destructive"
                  onClick={() => {
                    change(idx, {
                      sets: chosen.sets.filter((_, k) => k !== si),
                    });
                    open("");
                  }}
                >
                  <Trash2 />
                  Удалить подход
                </Button>
              </>
            )}
            {modal === "exercise" && (
              <>
                <div className="row">
                  Порядок
                  <Order
                    i={idx}
                    items={data.exercises}
                    remove={!!chosen.extra}
                    change={(list) => {
                      exercises(list);
                      open("");
                    }}
                  />
                </div>
                <Button
                  variant="outline"
                  onClick={() => {
                    if (
                      !chosen.sets.some((s) => s.done) ||
                      confirm("При замене сбросятся подходы. Продолжить?")
                    )
                      open("replace");
                  }}
                >
                  <ArrowLeftRight />
                  Заменить
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => {
                    change(idx, { skipped: !chosen.skipped });
                    open("");
                  }}
                >
                  {chosen.skipped ? "Вернуть" : "Пропустить"}
                </Button>
              </>
            )}
            {(modal === "add" || modal === "replace") && (
              <>
                <Field title="Новое упражнение" value={custom} on={name} />
                <Button
                  disabled={!custom.trim()}
                  onClick={() => add(newExercise(custom.trim()))}
                >
                  Добавить
                </Button>
                {(modal === "replace" ? chosen.plan.alternatives : []).map(
                  (a) => (
                    <Button
                      variant="outline"
                      key={a}
                      onClick={() =>
                        add(catalog.find((e) => e.name === a) ?? newExercise(a))
                      }
                    >
                      {a}
                    </Button>
                  ),
                )}
                {catalog
                  .filter((e) =>
                    e.name.toLowerCase().includes(custom.toLowerCase()),
                  )
                  .map((e) => (
                    <Button
                      variant="secondary"
                      key={e.id}
                      onClick={() => add(e)}
                    >
                      {e.name}
                    </Button>
                  ))}
              </>
            )}
            {modal === "finish" && (
              <>
                <h2>
                  {clock(now - Date.parse(w.startedAt))} · {sets.length} из{" "}
                  {all} подх.
                </h2>
                <p>Рабочий объём — {round(volume(completed(data, true)))} кг</p>
                <Field
                  title="Как самочувствие?"
                  type="area"
                  value={data.comment}
                  on={(comment) => update({ ...data, comment })}
                />
                <Button
                  disabled={busy || !sets.length}
                  onClick={() => submit()}
                >
                  Сохранить тренировку
                </Button>
              </>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
