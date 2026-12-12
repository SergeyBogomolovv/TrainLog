"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  X,
  ArrowUp,
  ArrowDown,
  Trash2,
  Sun,
  Moon,
  CalendarDays,
} from "lucide-react";
import { Button } from "./ui/button";
import type { State, Command } from "@/lib/model";
export class HttpError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function api(url: string, body?: unknown, method?: string) {
  const file = body instanceof File;
  const r = await fetch("/api/" + url, {
    method: method ?? (body ? "POST" : "GET"),
    headers: body && !file ? { "Content-Type": "application/json" } : {},
    body: file ? body : JSON.stringify(body),
    cache: "no-store",
  });
  const result = await r.json();
  if (!r.ok) throw new HttpError(result.error ?? "Ошибка запроса", r.status);
  return result;
}
export const message = (e: unknown) =>
  e instanceof HttpError ? e.message : "Нет связи с сервером";
export const Context = createContext<{
  state: State;
  run: (c: Command) => Promise<boolean>;
  reload: () => Promise<void>;
  go: (page: number) => void;
  notify: (text: string) => void;
  edit: (id: string) => void;
  logout: () => void;
}>(null!);
export const useDiary = () => useContext(Context);
export function Logo() {
  return (
    <div className="brand">
      <svg width="40" height="32" viewBox="0 0 42 32" fill="currentColor">
        <path d="M0 29 10 3h8L8 29zm12 0L22 3h8L20 29zm12 0L34 3h8L32 29z" />
      </svg>
      TrainLog
    </div>
  );
}
export function Theme() {
  const [light, set] = useState(false);
  return (
    <Button
      size="icon"
      className="theme"
      aria-label="Переключить тему"
      variant="outline"
      onClick={() => {
        const l = document.documentElement.classList.toggle("light");
        localStorage.theme = l ? "light" : "dark";
        set(l);
      }}
    >
      <Sun className="sun" />
      <Moon className="moon" data-light={light} />
    </Button>
  );
}
export const fmt = (d: string, year = false) =>
  new Date(d.slice(0, 10) + "T12:00").toLocaleDateString("ru-RU", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-black/70 z-40" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className="sheet"
        >
          <header className="row sticky top-0 bg-panel z-10 py-3">
            <Dialog.Title className="text-xl font-bold">{title}</Dialog.Title>
            <Dialog.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Закрыть">
                <X />
              </Button>
            </Dialog.Close>
          </header>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Field({
  title,
  value,
  on,
  type = "text",
  hint,
  required = false,
}: {
  title: string;
  value?: string | number | null;
  on: (v: string) => void;
  type?: string;
  hint?: string;
  required?: boolean;
}) {
  const props = {
    value: value ?? "",
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      on(e.target.value),
    placeholder: hint,
    required,
  };
  return (
    <label>
      {title}
      {type === "area" ? (
        <textarea {...props} />
      ) : type === "date" ? (
        <span className="date-field">
          <span aria-hidden="true">
            {value ? fmt(String(value), true) : "Выбрать дату"}
          </span>
          <CalendarDays aria-hidden="true" />
          <input type="date" {...props} />
        </span>
      ) : (
        <input
          type={type}
          inputMode={type === "number" ? "decimal" : undefined}
          step="any"
          {...props}
        />
      )}
    </label>
  );
}
export function reorder<T>(items: T[], i: number, j: number) {
  const result = items.slice();
  const [item] = result.splice(i, 1);
  if (j >= 0) result.splice(j, 0, item);
  return result;
}
export function Order<T>({
  items,
  i,
  change,
  remove = true,
}: {
  items: T[];
  i: number;
  change: (x: T[]) => void;
  remove?: boolean;
}) {
  return (
    <div className="flex">
      <Button
        size="icon"
        variant="ghost"
        aria-label="Выше"
        disabled={!i}
        onClick={() => change(reorder(items, i, i - 1))}
      >
        <ArrowUp />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        aria-label="Ниже"
        disabled={i === items.length - 1}
        onClick={() => change(reorder(items, i, i + 1))}
      >
        <ArrowDown />
      </Button>
      {remove && (
        <Button
          size="icon"
          variant="ghost"
          aria-label="Удалить"
          onClick={() => change(reorder(items, i, -1))}
        >
          <Trash2 />
        </Button>
      )}
    </div>
  );
}
export function Tabs({
  tabs,
  active,
  set,
}: {
  tabs: string[];
  active: number;
  set: (i: number) => void;
}) {
  return (
    <div className="tabs">
      {tabs.map((t, i) => (
        <button
          type="button"
          key={t}
          aria-pressed={i === active}
          onClick={() => set(i)}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
export function Meter({
  value,
  target,
  title,
  unit,
}: {
  value?: number | null;
  target?: number;
  title: string;
  unit: string;
}) {
  return (
    <div className="grow">
      <div className="row">
        <span className="dim">{title}</span>
        <b>
          {value ?? "—"}
          {target ? " / " + target : ""} {unit}
        </b>
      </div>
      <div className="bar">
        <div
          style={{
            width: target
              ? Math.min(100, ((value ?? 0) / target) * 100) + "%"
              : "0%",
          }}
        />
      </div>
    </div>
  );
}
