import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({
      build: { outDir: process.env.TREND_DIST || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const base =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const channel =
  process.env.BROWSER_CHANNEL ||
  (process.platform === "win32" ? "chrome" : undefined);
const browser =
  channel === "firefox"
    ? await firefox.launch()
    : await chromium.launch({ channel });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const noise = page.locator('section[aria-label="環境音量"]');
  await page.goto(base + "#/living");
  const level = noise.getByText(/^\d+\.\d\d$/).first();
  await level.waitFor();
  const select = page.getByLabel("測點性質");
  const general = await noise.innerText();
  assert.match(general, /夜間/);
  await select.selectOption("道路交通");
  const traffic = await noise.innerText();
  assert.notEqual(general, traffic);
  assert.match(traffic, /日間/);
  assert.match(traffic, /晚間/);
  for (const width of [1440, 768, 375, 320]) {
    await page.setViewportSize({ width, height: 960 });
    assert(
      await noise.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      "overflow " + width,
    );
    if (process.env.CAPTURE)
      await noise.screenshot({
        path: process.env.CAPTURE + "/noise-" + width + ".png",
      });
  }
  await page.route("**/noise.json", (route) => route.fulfill({ body: "{}" }), {
    times: 1,
  });
  await page.reload();
  await page.getByText("重新載入音量季報").click();
  await level.waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Taipei quarterly report, both types, three time periods, retry passed",
    browser.version(),
  );
} finally {
  await browser.close();
  await server?.close();
}
