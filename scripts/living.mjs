import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const base =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const channel = process.env.BROWSER_CHANNEL || "chrome";
const browser =
  channel === "firefox"
    ? await firefox.launch()
    : await chromium.launch({ channel });
try {
  const p = await browser.newPage(),
    errors = [],
    req = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => req.push(r.url()));
  p.setDefaultTimeout(10000);
  await p.goto(base + "#/living");
  const q = (s) => p.locator(s);
  await q(".metric").first().waitFor();
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await p.getByLabel("交易類型").selectOption("買賣");
  await p.getByLabel("設施類別").selectOption("圖書館");
  await p.getByLabel("交易類型").selectOption("租賃");
  await p.getByText(/公頃/).first().waitFor();
  await p
    .getByText(/起 30 日均值/)
    .first()
    .waitFor();
  assert.match(await q(".living").innerText(), /PM2.5 [0-9.]+ μg/);
  await p.getByLabel("住房月付").first().fill("17999");
  await click("載入雙地範例");
  await click("回到已選地點");
  assert.equal(await p.getByLabel("住房月付").first().inputValue(), "17999");
  await click("載入雙地範例");
  assert.match(await q(".costs").innerText(), /24,300/);
  assert.match(await q(".costs").innerText(), /24,100/);
  assert.match(await q(".costs").innerText(), /省 8 時 20 分/);
  for (const width of [1440, 1280, 1024, 900, 768, 540, 414, 375, 320]) {
    await p.setViewportSize({ width, height: 964 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
    if (process.env.CAPTURE && [1440, 768, 375].includes(width))
      await p.screenshot({
        path: process.env.CAPTURE + "/living-" + width + ".png",
        fullPage: true,
      });
  }
  await p.getByLabel("住房月付").first().fill("738419");
  assert(
    !JSON.stringify([
      req,
      p.url(),
      await p.evaluate(() => [localStorage, sessionStorage]),
    ]).includes("738419"),
  );
  await p.emulateMedia({ media: "print" });
  assert(!(await q(".costs").isVisible()));
  await p.emulateMedia({ media: "screen" });
  await p.route("**/market.json", (r) => r.fulfill({ body: "{}" }));
  await p.reload();
  await q(".metric").first().waitFor();
  await p.unroute("**/market.json");
  await click("資料無法載入，重試");
  await q(".living section:nth-of-type(3) article").first().waitFor();
  await p.getByRole("link", { name: "通勤", exact: true }).click();
  await p.getByText("試算住房與通勤月支出", { exact: true }).click();
  assert.equal(await p.getByLabel("去程秒數").first().inputValue(), "2047");
  assert.deepEqual(errors, []);
  console.log(
    channel,
    "living, costs, privacy, failure recovery and commute passed",
  );
} finally {
  await browser.close();
  await server?.close();
}
