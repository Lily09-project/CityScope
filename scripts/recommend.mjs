import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({
      build: { outDir: process.env.SELECT_DIST || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const base =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser =
  process.env.BROWSER_CHANNEL === "firefox"
    ? await firefox.launch()
    : await chromium.launch({
        channel:
          process.env.BROWSER_CHANNEL ||
          (process.platform === "win32" ? "chrome" : undefined),
      });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  p.setDefaultTimeout(25000);
  const requests = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => requests.push(r.url() + " " + (r.postData() || "")));
  await p.goto(base + "#/recommend");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const wait = (text) =>
    p.getByRole("status").filter({ hasText: text }).first().waitFor();
  await click("填入範例");
  await click("解析條件");
  await click("套用到表單");
  await click("復原建議");
  const start = Date.now();
  await click("確認選址");
  await wait("已比較");
  console.log("grid ms", Date.now() - start);
  const grid = p.locator(".recGrid rect");
  assert.equal(await grid.count(), 100);
  assert((await p.locator(".recGrid").boundingBox()).width > 220);
  const list = p.locator(".recList button");
  const first = await list.allTextContents();
  assert.equal(first.length, 5);
  await p.locator(".recColumns section:last-child select").selectOption("10");
  assert.deepEqual((await list.allTextContents()).slice(0, 5), first);
  await list.nth(1).click();
  assert.match(await list.nth(1).getAttribute("aria-pressed"), /true/);
  for (const width of [1440, 1280, 1024, 900, 768, 540, 414, 375, 320]) {
    await p.setViewportSize({ width, height: 960 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
    if (process.env.CAPTURE && [1440, 768, 375].includes(width))
      await p.screenshot({
        path: process.env.CAPTURE + "/recommend-" + width + ".png",
        fullPage: true,
      });
  }
  await p.setViewportSize({ width: 1440, height: 960 });
  await p.getByLabel("掃描範圍").selectOption("1000");
  await click("確認選址");
  await click("取消計算");
  await wait("已取消");
  assert.equal(await grid.count(), 100);
  await p.getByLabel("掃描範圍").selectOption("0");
  await p.getByLabel("描述選址需求").fill("總支出 27129 元，單程不到半小時");
  await click("解析條件");
  await click("套用到表單");
  await click("確認選址");
  await wait("已比較");
  assert((await grid.count()) <= 4);
  assert.match(await p.locator(".rec").innerText(), /待查|超出通勤限制/);
  await p.getByLabel("整戶總支出").fill("26313");
  assert(!requests.some((x) => /27129|26313/.test(x)));
  assert(
    !/27129|26313/.test(
      await p.evaluate(() =>
        JSON.stringify([location.href, localStorage, sessionStorage]),
      ),
    ),
  );
  await p.emulateMedia({ media: "print" });
  assert(!(await p.locator(".rec").isVisible()));
  await p.emulateMedia({ media: "screen" });
  await click("重設選址");
  await waitForCount(grid, 0);
  assert.deepEqual(errors, []);
  console.log(
    browser.version(),
    "recommendation, explanation, private inputs, 9 widths, cancellation and route integration passed",
  );
} finally {
  await browser.close();
  await server?.close();
}
async function waitForCount(locator, count) {
  assert.equal(await locator.count(), count);
}
