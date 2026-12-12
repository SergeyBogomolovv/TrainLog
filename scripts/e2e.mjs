import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const url = process.env.TEST_URL || "http://localhost:3000";
if (!/^http:\/\/localhost:\d+$/.test(url)) throw Error("Local test only");
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
  headless: true,
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  serviceWorkers: "block",
});
const page = await ctx.newPage();
const text = (s) => page.getByText(s, { exact: true }).first();
const click = (s) => text(s).click({ timeout: 9500 });
const snap = async (name) =>
  page.screenshot({ path: ".local/" + name + ".png", fullPage: true });
page.on("pageerror", (e) => console.error(e.message));
page.on("response", async (r) => {
  if (r.status() >= 400 && r.url().includes("/api/"))
    console.log(r.status(), (await r.text().catch(() => "")).slice(0, 200));
});
const account = "tester" + randomUUID().slice(0, 9),
  password = randomUUID();
const post = (action, revision = 1, context = ctx) =>
  context.request.post(url + "/api/diary", {
    headers: { origin: url },
    data: { revision, action },
  });
const get = async (context = ctx) =>
  (await context.request.get(url + "/api/diary")).json();
try {
  await page.goto(url);
  await text("Зарегистрироваться").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await snap("mobile");
  await page.setViewportSize({ width: 1366, height: 850 });
  await snap("desktop");
  await page.setViewportSize({ width: 390, height: 844 });
  await click("Зарегистрироваться");
  await page.locator("[name=name]").fill(account);
  await page.locator("[name=password]").fill(password);
  await click("Создать аккаунт");
  await click("Профиль");
  console.log("account ok");
  await page
    .locator("input[type=file]")
    .setInputFiles(process.env.TEST_IMPORT || "docs/examples/import.json");
  await click("Подтвердить и применить");
  await text("Рекомендации применены").waitFor({ timeout: 8000 });
  const state = await get();
  assert.equal(state.revision, 2);
  const file = JSON.parse(
    readFileSync(
      process.env.TEST_IMPORT || "docs/examples/import.json",
      "utf8",
    ),
  );
  assert.equal((await post({ op: "import", file }, 2)).status(), 409);
  await click("Главная");
  await snap("home");
  await click("Начать тренировку");
  await page.getByLabel("Выполнено").first().waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: ".local/workout.png" });
  const secondWindow = await ctx.newPage();
  await secondWindow.goto(url);
  await secondWindow.getByLabel("Выполнено").first().waitFor();
  const draft = (await get()).workouts[0];
  await ctx.setOffline(true);
  await page.getByLabel("Вес", { exact: true }).first().fill("57.5");
  await page.getByLabel("Выполнено").first().click();
  await page.waitForTimeout(1100);
  await ctx.setOffline(false);
  await page.reload();
  await page.getByLabel("Выполнено").first().waitFor();
  await page.waitForTimeout(1400);
  const w = (await get()).workouts[0];
  assert.equal(w.data.exercises[0].sets[0].weight, 57.5);
  assert.equal(w.data.exercises[0].sets[0].done, true);
  assert.equal(
    (
      await post(
        {
          op: "workout",
          id: w.id,
          version: draft.version,
          data: draft.data,
          finish: false,
        },
        3,
      )
    ).status(),
    409,
  );
  await secondWindow.getByLabel("Вес", { exact: true }).first().fill("48");
  await secondWindow
    .getByText("Конфликт версий", { exact: false })
    .first()
    .waitFor({ timeout: 8000 });
  assert.equal(
    (await get()).workouts[0].data.exercises[0].sets[0].weight,
    57.5,
  );
  await secondWindow.close();
  await click("Завершить");
  await click("Сохранить тренировку");
  await text("Главная").waitFor({ timeout: 8000 });
  assert.ok((await get()).workouts[0].finishedAt);
  console.log("draft recovery + stale write + finish ok");
  await click("Питание");
  await click("Добавить запись");
  const inputs = page.locator("[role=dialog] input");
  for (const [i, n] of ["2400", "145", "70", "300"].entries())
    await inputs.nth(i).fill(n);
  await click("Сохранить");
  await page.locator("[role=dialog]").waitFor({ state: "hidden" });
  await click("Прогресс");
  await click("Записать замеры");
  await page.getByLabel("Вес, кг").fill("77");
  await click("Сохранить");
  await page.locator("[role=dialog]").waitFor({ state: "hidden" });
  await click("Фото");
  await page.locator("input[type=file]").setInputFiles("public/icon-192.png");
  await page.locator("img").first().waitFor({ timeout: 8000 });
  const own = await get(),
    photo = url + "/api/photo?id=" + own.photos[0].id;
  assert.equal((await ctx.request.get(photo)).status(), 200);
  const other = await browser.newContext();
  const signup = await other.request.post(url + "/api/auth", {
    headers: { origin: url },
    data: { action: "register", name: account + "b", password },
  });
  assert.ok(signup.ok());
  const second = await get(other);
  assert.equal(
    second.workouts.length +
      second.days.length +
      second.settings.programs.length +
      second.photos.length,
    0,
  );
  assert.equal((await other.request.get(photo)).status(), 404);
  assert.equal(
    (
      await post(
        {
          op: "workout",
          id: w.id,
          version: w.version + 1,
          data: w.data,
          finish: false,
        },
        1,
        other,
      )
    ).status(),
    404,
  );
  assert.equal(
    (await post({ op: "restore", id: own.versions[0].id }, 1, other)).status(),
    404,
  );
  const report = await (
    await post(
      { op: "export", period: { from: "2020-01-01", to: "2099-01-01" } },
      own.revision,
    )
  ).json();
  assert.equal(report.workouts.length, 1);
  assert.equal(report.summary.nutritionAverages.kcal, 2400);
  assert.equal(report.bodyMeasurements.length, 1);
  assert.equal(report.photos, undefined);
  const edited = structuredClone(file);
  edited.baseRevision = own.revision;
  edited.changes.program.days[0].exercises[0].weight = 45;
  const stale = { ...edited, baseRevision: 1 };
  assert.equal(
    (await post({ op: "preview", file: stale }, own.revision)).status(),
    409,
  );
  assert.equal((await get()).revision, own.revision);
  const updated = await (
    await post({ op: "import", file: edited }, own.revision)
  ).json();
  assert.equal(updated.settings.programs.length, 1);
  assert.equal(updated.settings.programs[0].days[0].exercises[0].weight, 45);
  assert.deepEqual(updated.workouts, own.workouts);
  const restored = await (
    await post({ op: "restore", id: updated.versions[0].id }, updated.revision)
  ).json();
  assert.deepEqual(restored.settings, own.settings);
  assert.deepEqual(restored.workouts, own.workouts);
  console.log("stale revision + version rollback ok");
  await page.reload();
  await click("Тренировки");
  await click("История");
  await page.locator("summary").first().click();
  await click("Изменить результаты");
  await page.getByLabel("Вес", { exact: true }).first().fill("52");
  await click("Сохранить");
  await text("Главная").waitFor({ timeout: 8000 });
  assert.equal((await get()).workouts[0].data.exercises[0].sets[0].weight, 52);
  await click("Профиль");
  await click("Выйти");
  await text("Войти").waitFor();
  await page.locator("[name=name]").fill(account);
  await page.locator("[name=password]").fill(password);
  await click("Войти");
  await text("Главная").waitFor({ timeout: 9000 });
  console.log(
    "measurements + nutrition + photo + isolation + export + login ok",
  );
  await click("Тренировки");
  await click("Новая программа");
  await page.getByLabel("Название программы").fill("Тестовая");
  await click("Упражнение");
  await page.getByLabel("Название", { exact: true }).fill("Подтягивания");
  await click("Сохранить и выбрать");
  await page
    .locator("[role=dialog]")
    .waitFor({ state: "hidden", timeout: 5000 });
  assert.equal((await get()).settings.programs.length, 2);
  await click("Начать тренировку");
  await page.getByLabel("Вес", { exact: true }).first().fill("0");
  await page.getByLabel("Выполнено").first().click();
  await click("Завершить");
  await click("Сохранить тренировку");
  await text("Главная").waitFor({ timeout: 8000 });
  await click("Свободная тренировка");
  await click("Добавить упражнение");
  await click("Подтягивания");
  assert.equal(
    await page.getByLabel("Вес", { exact: true }).first().inputValue(),
    "0",
  );
  page.once("dialog", (dialog) => dialog.accept());
  await click("Отменить тренировку");
  await text("Главная").waitFor({ timeout: 8000 });
  console.log("new program + bodyweight + free session ok");
} catch (e) {
  await snap("failure");
  console.log((await page.locator("body").innerText()).slice(0, 400));
  throw e;
} finally {
  await browser.close();
}
