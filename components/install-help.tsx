"use client";
import { useEffect, useState } from "react";
import { Share, SquarePlus, Smartphone } from "lucide-react";
import { Sheet } from "./shared";
import { Button } from "./ui/button";

export function InstallHelp() {
  const [visible, setVisible] = useState(false);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const ios =
      /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed =
      (navigator as Navigator & { standalone?: boolean }).standalone ||
      window.matchMedia("(display-mode: standalone)").matches;
    setVisible(ios && !installed);
  }, []);
  if (!visible) return null;
  return (
    <>
      <Button
        variant="ghost"
        className="text-sm dim"
        onClick={() => setOpen(true)}
      >
        <Smartphone />
        Как добавить на экран «Домой»
      </Button>
      {open && (
        <Sheet title="TrainLog на экране «Домой»" close={() => setOpen(false)}>
          <div className="stack">
            <div className="flex items-center gap-3">
              <img
                className="rounded-2xl size-14"
                src="/apple-touch-icon.png"
                alt=""
              />
              <p>Откройте эту страницу в Safari.</p>
            </div>
            <div className="flex gap-3 items-center">
              <Share className="text-accent" />
              <p>Нажмите «Поделиться» на панели Safari или в меню страницы.</p>
            </div>
            <div className="flex gap-3 items-center">
              <SquarePlus className="text-accent" />
              <p>
                Выберите «На экран „Домой“». Если пункта нет, откройте
                «Редактировать действия».
              </p>
            </div>
            <p>
              Включите «Открыть как веб-приложение», если есть такой
              переключатель, и нажмите «Добавить».
            </p>
            <Button onClick={() => setOpen(false)}>Понятно</Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
