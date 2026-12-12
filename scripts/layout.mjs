// Use a disposable local database. No requests to the deployed service.
import { webkit, chromium, devices } from "playwright";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const url = process.env.TEST_URL || "http://localhost:33117";
assert.match(url, /^http:\/\/localhost:\d+$/);
const sizes = [
  [390, 844],
  [320, 568],
  [430, 932],
  [440, 956],
  [440, 894],
  [844, 390],
  [1280, 800],
];
const failures = new Set();
let count = 0;
for (const engine of [webkit, chromium]) {
  const name = engine.name();
  const browser = await engine.launch(
    engine === chromium
      ? { channel: process.env.CHROME_CHANNEL || "chrome" }
      : {},
  );
  const folder = ".local/layout/" + name;
  mkdirSync(folder, { recursive: true });
  const ctx = await browser.newContext({
    ...devices["iPhone 13"],
    deviceScaleFactor: 1,
    locale: "ru-RU",
    serviceWorkers: "block",
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(7500);
  p.on("pageerror", (err) => failures.add(err.message));
  // Playwright's emulated mobile screens have zero insets, even for notched devices.
  await p.route("**/*.css*", async (route) => {
    const response = await route.fetch();
    const css = (await response.text())
      .replaceAll(/env\(safe-area-inset-(\w+)\)/g, "var(--test-$1,0px)")
      .replaceAll(/\(display-mode:\s*standalone\)/g, "(min-width:0px)");
    await route.fulfill({ response, body: css });
  });
  await p.addInitScript(() =>
    Object.defineProperty(navigator, "standalone", { value: true }),
  );
  const click = (label) => p.getByText(label, { exact: true }).first().click();
  const nav = (label) =>
    p.locator("nav").getByText(label, { exact: true }).click();
  const close = () => p.getByLabel("Закрыть", { exact: true }).click();
  const command = async (action, revision) => {
    const r = await ctx.request.post(url + "/api/diary", {
      headers: { origin: url },
      data: { revision, action },
    });
    assert.ok(r.ok(), await r.text());
    return r.json();
  };
  async function check(screen) {
    for (const [width, height] of sizes) {
      await p.setViewportSize({ width, height });
      await p.evaluate(
        async ([w, h]) => {
          const sides = w > h && w < 1000 ? 47 : 0;
          for (const [k, n] of Object.entries({
            left: sides,
            right: sides,
            top:
              w === 440 ? (h === 956 ? 62 : 0) : w >= 375 && w < 500 ? 52 : 0,
            bottom: sides ? 21 : w >= 375 && w < 500 ? 34 : 0,
          }))
            document.documentElement.style.setProperty("--test-" + k, n + "px");
          await document.fonts.ready;
          await new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          );
        },
        [width, height],
      );
      const issues = await p.evaluate(() => {
        const errors = [];
        const root = document.querySelector("[role=dialog]") || document;
        const nav = document.querySelector("nav");
        const scroller =
          document.querySelector(".page-scroll") || document.scrollingElement;
        const rect = (el) => el.getBoundingClientRect();
        const describe = (el) =>
          el.tagName +
          " " +
          (
            el.getAttribute("aria-label") ||
            el.innerText ||
            el.type ||
            el.className
          )
            .toString()
            .slice(0, 22);
        for (const el of [
          document.documentElement,
          scroller,
          ...root.querySelectorAll(
            ".sheet,.panel,.hero,.row,.grid2,.tabs,.set-grid,nav,form",
          ),
        ]) {
          if (el.scrollWidth > el.clientWidth + 2)
            errors.push(
              describe(el) + " overflow " + (el.scrollWidth - el.clientWidth),
            );
        }
        for (const el of root.querySelectorAll(
          "input:not([type=file]),select,textarea,button,summary,h1,h2,.sheet",
        )) {
          const box = rect(el);
          if (!box.width) continue;
          if (box.x < -1 || box.right > innerWidth + 1)
            errors.push(describe(el) + " outside viewport");
          if (el.type === "date") {
            const field = rect(el.closest("label"));
            if (
              box.width < 128 ||
              box.x < field.x - 1 ||
              box.right > field.right + 1
            )
              errors.push("date outside label");
            const frame = el.closest(".date-field");
            const bounds = rect(frame);
            for (const part of frame.querySelectorAll("span,svg")) {
              const child = rect(part);
              if (
                Math.abs(
                  (child.top + child.bottom - bounds.top - bounds.bottom) / 2,
                ) > 1
              )
                errors.push("date not centered");
              if (
                child.height > 26 ||
                child.left < bounds.left ||
                child.right > bounds.right
              )
                errors.push("wrapped or overflowing date");
            }
            if (
              Math.abs(box.width - bounds.width) > 2 ||
              Math.abs(box.height - bounds.height) > 2
            )
              errors.push("native date picker misses part of field");
          }
        }
        if (root !== document) {
          const before = root.scrollTop;
          root.scrollTop = root.scrollHeight;
          const buttons = root.querySelectorAll("button");
          const last = buttons[buttons.length - 1];
          if (last && rect(last).bottom > innerHeight + 1)
            errors.push("dialog action cut off");
          root.scrollTop = before;
        }
        if (nav && root === document) {
          const before = scroller.scrollTop;
          const inset = parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue(
              "--test-bottom",
            ),
          );
          for (const y of [0, scroller.scrollHeight]) {
            scroller.scrollTop = y;
            if (Math.abs(rect(nav).bottom - innerHeight) > 1)
              errors.push(
                "nav bottom " + rect(nav).bottom + " / " + innerHeight,
              );
            for (const button of nav.querySelectorAll("button")) {
              const label = rect(button.querySelector("span"));
              const gap = innerHeight - label.bottom;
              if (Math.abs(gap - Math.max(14, inset)) > 1)
                errors.push("unexpected space below navigation label: " + gap);
              if (
                rect(button).height < 44 ||
                Math.abs(rect(button).bottom - innerHeight) > 1
              )
                errors.push("navigation tap area is too small or detached");
            }
          }
          const last = document.querySelector("main")?.lastElementChild;
          if (last && rect(last).bottom > rect(nav).top + 1)
            errors.push("content hidden by nav");
          scroller.scrollTop = before;
        }
        return [...new Set(errors)];
      });
      count++;
      for (const e of issues) failures.add([name, screen, width, e].join(" "));
      if (
        engine === webkit &&
        (width === 390 ||
          (width === 440 &&
            [
              "profile",
              "nutrition",
              "programs-empty",
              "short-after-scroll",
            ].includes(screen)) ||
          (width === 320 &&
            ["strength", "measurements", "profile"].includes(screen)))
      )
        await p.screenshot({
          path:
            folder +
            "/" +
            screen +
            (width === 320 ? "-320" : width === 440 ? "-" + height : "") +
            ".png",
        });
    }
    await p.setViewportSize({ width: 390, height: 844 });
  }
  try {
    await p.goto(url);
    await p.locator("input[name=name]").waitFor();
    await check("login");
    await click("Зарегистрироваться");
    await check("register");
    await p.locator("[name=name]").fill("layout" + randomUUID().slice(0, 9));
    await p.locator("[name=password]").fill(randomUUID());
    await click("Создать аккаунт");
    await p.locator("nav").waitFor();
    await check("home-empty");
    await nav("Тренировки");
    await check("programs-empty");
    await click("Новая программа");
    await click("Упражнение");
    await check("editor");
    await close();
    await nav("Питание");
    const dateInput = p.locator("input[type=date]");
    await dateInput.fill("2025-11-28");
    assert.equal(await dateInput.inputValue(), "2025-11-28");
    assert.match(
      await p.locator(".date-field span").innerText(),
      /28.*нояб?.*2025/,
    );
    await dateInput.blur();
    await check("nutrition");
    await click("Добавить запись");
    await check("nutrition-form");
    await close();
    await click("Восстановление");
    assert.equal(await dateInput.inputValue(), "2025-11-28");
    await check("recovery");
    await click("Добавить запись");
    await check("recovery-form");
    await close();
    await nav("Прогресс");
    await click("Записать замеры");
    await check("measurements-form");
    await close();
    await click("Фото");
    await check("photos-empty");
    await p.locator("input[type=file]").setInputFiles("public/icon-192.png");
    await p.locator("img").first().click();
    await check("photo-view");
    await close();
    await nav("Профиль");
    await p.getByLabel("Период экспорта").selectOption("custom");
    await check("profile");
    await click("Профиль, цели и нормы питания");
    await check("personal");
    await close();
    await p
      .locator("input[type=file]")
      .setInputFiles("docs/examples/import.json");
    await p.getByText("Подтвердить и применить").waitFor();
    await check("preview");
    await click("Подтвердить и применить");
    await p.getByText("Рекомендации применены").waitFor();
    const date = new Date().toISOString().slice(0, 10);
    const s = await command(
      {
        op: "day",
        date,
        values: {
          measurements: { weight: 77, waist: 80 },
          recovery: { steps: 8000, sleep: 7 },
          nutrition: { kcal: 2345, protein: 123, fat: 60, carbs: 245 },
        },
      },
      2,
    );
    await command({ op: "start", date, free: false }, s.revision);
    await p.reload();
    await p.getByLabel("Выполнено").first().click();
    await check("session");
    await p.getByLabel("Подход 1", { exact: true }).click();
    await check("set");
    await close();
    await p.getByLabel("Настроить упражнение").click();
    await check("exercise");
    await close();
    await click("Добавить упражнение");
    await check("add-exercise");
    await close();
    await click("Завершить");
    await check("finish");
    await click("Сохранить тренировку");
    await p.locator("nav").waitFor();
    await check("home");
    await nav("Тренировки");
    await check("programs");
    await click("История");
    await p.locator("summary").first().click();
    await check("history");
    await click("Изменить результаты");
    await check("edit-workout");
    await click("Отменить правки");
    await nav("Прогресс");
    await check("measurements");
    await click("Сила");
    await check("strength");
    await nav("Питание");
    await check("nutrition-full");
    await p.getByLabel("Переключить тему").click();
    await check("light");
    await p
      .locator(".page-scroll")
      .evaluate((el) => (el.scrollTop = el.scrollHeight));
    await nav("Тренировки");
    await check("short-after-scroll");
    assert.equal(
      await p.locator(".page-scroll").evaluate((el) => el.scrollTop),
      0,
    );
    await nav("Профиль");
    await p.locator("summary").last().click();
    await click("Сравнить");
    await p.getByRole("dialog").waitFor();
    await check("versions");
  } catch (err) {
    await p.screenshot({ path: folder + "/error.png" });
    console.log([...failures]);
    throw err;
  } finally {
    await browser.close();
  }
  console.log(name, count, "checks so far", [...failures].slice(0, 25));
}
assert.deepEqual([...failures], []);
