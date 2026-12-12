import assert from "node:assert/strict";
import { webkit, chromium, devices } from "playwright";
import sharp from "sharp";
const root = new URL(process.env.TEST_URL || "http://localhost:3000");
assert.ok(root.protocol === "https:" || root.hostname === "localhost");
for (const engine of [webkit, chromium]) {
  const browser = await engine.launch(
    engine === chromium
      ? { channel: process.env.CHROME_CHANNEL || "chrome" }
      : {},
  );
  try {
    const context = await browser.newContext(devices["iPhone 13"]);
    const p = await context.newPage();
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (err) => errors.push(err.message));
    await p.goto(root.href);
    const help = p.getByText("Как добавить на экран «Домой»", { exact: true });
    await help.click();
    await p.getByText("Понятно", { exact: true }).click();
    const meta = async (key) =>
      p.locator('meta[name="' + key + '"]').getAttribute("content");
    assert.equal(await meta("apple-mobile-web-app-capable"), "yes");
    assert.equal(await meta("apple-mobile-web-app-title"), "TrainLog");
    assert.equal(
      await p
        .locator('meta[name="apple-mobile-web-app-status-bar-style"]')
        .count(),
      0,
    );
    assert.match(await meta("viewport"), /viewport-fit=cover/);
    const resource = async (rel) => {
      const path = await p
        .locator('link[rel="' + rel + '"]')
        .getAttribute("href");
      const response = await context.request.get(new URL(path, root).href);
      assert.ok(response.ok());
      return response;
    };
    const manifest = await (await resource("manifest")).json();
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.start_url, "/");
    const icon = await sharp(
      await (await resource("apple-touch-icon")).body(),
    ).metadata();
    assert.deepEqual(
      [icon.width, icon.height, icon.hasAlpha],
      [180, 180, false],
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await p.waitForFunction(
      () => navigator.serviceWorker?.controller?.state === "activated",
    );
    if (engine === chromium) {
      await context.setOffline(true);
      await p.reload();
      await p.getByText("Нет подключения", { exact: true }).waitFor();
      await context.setOffline(false);
      await help.waitFor();
    }
    await p.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", {
        value: true,
        configurable: true,
      }),
    );
    await p.reload();
    await p.getByText("Войти", { exact: true }).waitFor();
    assert.equal(await help.count(), 0);
    const privateCache = await p.evaluate(async () => {
      const lists = await Promise.all(
        (await caches.keys()).map(async (key) =>
          (await (await caches.open(key)).keys()).map(
            (r) => new URL(r.url).pathname,
          ),
        ),
      );
      return lists.flat().filter((path) => path.startsWith("/api/"));
    });
    assert.deepEqual(privateCache, []);
    assert.deepEqual(errors, []);
    console.log(engine.name(), root.host, "PWA checks passed");
  } finally {
    await browser.close();
  }
}
