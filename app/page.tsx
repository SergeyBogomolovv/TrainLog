"use client";
import { useEffect, useRef, useState } from "react";
import {
  House,
  Dumbbell,
  ChartNoAxesCombined,
  Utensils,
  UserRound,
  LockKeyhole,
  Eye,
  EyeOff,
  ArrowRight,
  LoaderCircle,
} from "lucide-react";
import {
  api,
  Context,
  HttpError,
  Logo,
  message,
  Theme,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import type { Command, State } from "@/lib/model";
import { Home, Training } from "@/components/training";
import { Session } from "@/components/session";
import { Progress, Nutrition } from "@/components/daily";
import { Profile } from "@/components/profile";
import { InstallHelp } from "@/components/install-help";
function Auth({ reload }: { reload: () => Promise<void> }) {
  const [register, toggle] = useState(false),
    [enabled, allow] = useState(false),
    [show, reveal] = useState(false),
    [error, set] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    api("auth")
      .then((r) => allow(r.registration))
      .catch((e) => set(message(e)));
  }, []);
  return (
    <main className="auth">
      <section className="cover">
        <Logo />
        <div className="slogan">
          <div className="eyebrow">Дневник тренировок</div>
          <div>
            Каждый подход
            <br />
            <span>имеет значение</span>
          </div>
        </div>
      </section>
      <section className="login">
        <Theme />
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            wait(true);
            set("");
            try {
              await api("auth", {
                action: register ? "register" : "login",
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
              await reload();
            } catch (e) {
              set(message(e));
            } finally {
              wait(false);
            }
          }}
        >
          <div className="mb-3">
            <h1>{register ? "Регистрация" : "Вход в аккаунт"}</h1>
            <p className="dim mt-2">
              {register
                ? "Создайте свой дневник тренировок"
                : "Продолжайте тренировки с TrainLog"}
            </p>
          </div>
          <label>
            Логин
            <div className="input-icon">
              <UserRound />
              <input
                required
                name="name"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoComplete="username"
                minLength={3}
                maxLength={32}
                placeholder="Введите логин"
              />
            </div>
          </label>
          <label>
            Пароль
            <div className="input-icon">
              <LockKeyhole />
              <input
                required
                name="password"
                type={show ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                minLength={10}
                maxLength={128}
                placeholder={
                  register ? "Не менее 10 символов" : "Введите пароль"
                }
              />
              <Button
                size="icon"
                variant="ghost"
                aria-label="Показать или скрыть пароль"
                onClick={() => reveal(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </label>
          {error && <p role="alert">{error}</p>}
          <Button type="submit" className="mt-2 h-14 text-base" disabled={busy}>
            {register ? "Создать аккаунт" : "Войти"}
            {busy ? <LoaderCircle className="animate-spin" /> : <ArrowRight />}
          </Button>
          {enabled && (
            <div className="text-center text-sm dim mt-2">
              {register ? "Уже есть аккаунт?" : "Нет аккаунта?"}{" "}
              <button
                type="button"
                className="font-semibold text-accent py-2"
                onClick={() => {
                  toggle(!register);
                  set("");
                }}
              >
                {register ? "Войти" : "Зарегистрироваться"}
              </button>
            </div>
          )}
          <InstallHelp />
        </form>
      </section>
    </main>
  );
}
const pages = ["Главная", "Тренировки", "Прогресс", "Питание", "Профиль"];
const icons = [House, Dumbbell, ChartNoAxesCombined, Utensils, UserRound];
export default function Page() {
  const scrollArea = useRef<HTMLDivElement>(null);
  const [state, set] = useState<State | null>(),
    [page, change] = useState(0),
    [editing, edit] = useState(""),
    [toast, notify] = useState(""),
    [failure, fail] = useState(false);
  async function reload() {
    try {
      set(await api("diary"));
      fail(false);
    } catch (e) {
      if (e instanceof HttpError && e.status === 401) set(null);
      else {
        fail(true);
        notify(message(e));
      }
    }
  }
  useEffect(() => {
    void reload();
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production")
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .catch(() => {});
  }, []);
  useEffect(() => {
    if (!failure) return;
    window.addEventListener("online", reload);
    return () => window.removeEventListener("online", reload);
  }, [failure]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => notify(""), 4800);
    return () => clearTimeout(t);
  }, [toast]);
  if (state === undefined)
    return (
      <main className="h-dvh grid place-items-center">
        {failure ? (
          <Button onClick={reload}>Повторить подключение</Button>
        ) : (
          <Logo />
        )}
      </main>
    );
  if (!state) return <Auth reload={reload} />;
  function go(p: number) {
    change(p);
    notify("");
    edit("");
    scrollArea.current?.scrollTo(0, 0);
  }
  async function run(action: Command) {
    try {
      const r = await api("diary", { revision: state!.revision, action });
      set(r);
      edit("");
      return true;
    } catch (e) {
      notify(message(e));
      return false;
    }
  }
  async function logout() {
    try {
      await api("auth", { action: "logout" });
      set(null);
      go(0);
    } catch (e) {
      notify(message(e));
    }
  }
  const active = state.workouts.find((w) =>
    editing ? w.id === editing : !w.finishedAt,
  );
  const Screen = [Home, Training, Progress, Nutrition, Profile][page];
  return (
    <Context.Provider value={{ state, run, go, reload, notify, edit, logout }}>
      {active ? (
        <div className="shell session-shell">
          <Session key={active.id} workout={active} />
        </div>
      ) : (
        <div className="app-frame">
          <div className="page-scroll" ref={scrollArea}>
            <div className="shell">
              <header className="top row">
                <Logo />
                <div className="flex items-center gap-3">
                  <Theme />
                  <button
                    className="avatar"
                    onClick={() => go(4)}
                    aria-label="Профиль"
                  >
                    {state.name[0].toUpperCase()}
                  </button>
                </div>
              </header>
              <main className="stack pb-8">
                <Screen />
              </main>
            </div>
          </div>
          <nav aria-label="Основные разделы">
            {pages.map((p, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={p}
                  aria-current={page === i ? "page" : undefined}
                  onClick={() => go(i)}
                >
                  <Icon />
                    <span>{p}</span>
                </button>
              );
            })}
          </nav>
        </div>
      )}
      {toast && (
        <div role="status" className="toast" onClick={() => notify("")}>
          {toast}
        </div>
      )}
    </Context.Provider>
  );
}
