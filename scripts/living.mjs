import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { cost } from "../src/budget.ts";
import { byFrequency, byHourValue, standing } from "../src/costCompare.ts";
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
// Four candidates from the selection page, checked against the same formulas.
async function four() {
  const page = await browser.newPage({
    viewport: { width: 320, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(25000);
  await page.goto(base + "#/recommend");
  await page.getByRole("button", { name: "確認選址", exact: true }).click();
  const list = page.locator(".recColumns .recList button");
  await list.nth(3).waitFor();
  for (let i = 0; i < 4; i++) {
    await list.nth(i).click();
    await page.getByRole("button", { name: /加入本點比較/ }).click();
  }
  await page.getByRole("button", { name: "取代已選地點並比較" }).click();
  await page.evaluate(() => (location.hash = "/living"));
  const cards = page.locator(".costs article");
  await cards.nth(3).waitFor();
  const input = [
    [21000, 35, 50],
    [22100, 10, 25],
    [24800, 10, 12.5],
    [24000, 45, 40],
  ];
  const homes = input.map(([housing, fare, minutes]) => ({
    housing: String(housing),
    fixed: "0",
    ticket: "0",
    rides: [
      {
        frequency: "20",
        unit: "monthly",
        out: String(fare),
        back: String(fare),
        seconds: String(minutes * 60),
        returnSeconds: String(minutes * 60),
        pass: false,
      },
    ],
  }));
  for (const [i, [housing, fare, minutes]] of input.entries()) {
    const card = cards.nth(i);
    await card.getByLabel("住房月付").fill(String(housing));
    for (const way of ["去程", "回程"]) {
      await card.getByLabel(way + "票價").fill(String(fare));
      await card.getByLabel(way + "分鐘").fill(String(minutes));
    }
  }
  const sums = homes.map(cost),
    money = (n) => Math.round(n).toLocaleString("zh-TW");
  const rows = await page
    .locator(".costTable tbody tr")
    .evaluateAll((l) =>
      l.map((r) => [...r.children].slice(1).map((c) => c.innerText)),
    );
  assert.deepEqual(
    rows[0],
    input.map((v) => money(v[0])),
  );
  assert.deepEqual(
    rows[3],
    sums.map((s) => money(s.fares)),
  );
  assert.deepEqual(
    rows[4],
    sums.map((s) => money(s.cash)),
  );
  const best = standing(sums);
  assert.deepEqual(
    rows[5],
    sums.map((s) => money(s.cash - sums[best.base].cash)),
  );
  const text = (await page.locator(".costCompare").innerText()).replace(
    /\s+/g,
    " ",
  );
  const { steps, never } = byHourValue(sums);
  assert(steps.length >= 3 && never.length === 1);
  for (const s of steps.slice(1))
    assert(text.includes(money(s.from) + " 元"), text);
  assert(text.includes("ABCD"[never[0]] + " 在任何情況下都不是最划算"), text);
  for (const { from, to, best } of byFrequency(homes, 0).ranges)
    assert(
      text.includes(
        (from === to ? from : from + "～" + to) +
          " 日：" +
          best.map((i) => "ABCD"[i]).join("、"),
      ),
      text,
    );
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "four places overflow " + width,
    );
  }
  if (process.env.CAPTURE)
    for (const width of [1440, 375]) {
      await page.setViewportSize({ width, height: 900 });
      await page
        .locator(".costCompare")
        .screenshot({ path: process.env.CAPTURE + `/costs-${width}.png` });
    }
  assert.deepEqual(errors, []);
  await page.close();
}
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
  assert.match(await q(".living").innerText(), /PM2.5\s+[0-9.]+ μg/);
  // Every candidate has its own column, and the shortcuts reach each section.
  for (const name of ["行政區名錄", "區域行情", "最近測站的音量"]) {
    const table = p.getByRole("region", { name, exact: true });
    assert.equal(await table.locator("thead th").count(), 3, name);
    assert.doesNotMatch(await table.innerText(), /…/, name);
  }
  const jumps = p.getByRole("group", { name: "跳到本頁段落" });
  for (const title of await jumps.getByRole("button").allInnerTexts()) {
    await jumps.getByRole("button", { name: title, exact: true }).click();
    assert.equal(
      await p.evaluate(() => document.activeElement.textContent),
      title,
    );
    assert(
      await p.evaluate(() => {
        const box = document.activeElement.getBoundingClientRect();
        return box.top >= 0 && box.bottom <= innerHeight;
      }),
      title,
    );
  }
  await p.getByLabel("住房月付").first().fill("17999");
  await click("載入雙地範例");
  await click("回到已選地點");
  assert.equal(await p.getByLabel("住房月付").first().inputValue(), "17999");
  await click("載入雙地範例");
  assert.match(await q(".costs").innerText(), /24,300/);
  assert.match(await q(".costs").innerText(), /24,100/);
  assert.match(await q(".costs").innerText(), /省 8 時 20 分/);
  const compared = async () =>
    (await q(".costCompare").innerText()).replace(/\s+/g, " ");
  let shown = await compared();
  for (const text of [
    "B 每月最低，24,100 元。 再多 200 元就和 A 一樣。",
    "A 多 200 元，每月還多花 8 小時 20 分通勤。",
    "0～14 日：A 最低；15～31 日：B 最低",
    "不論 1 小時值多少，都是 B 最划算",
  ])
    assert(shown.includes(text), text + "\n" + shown);
  const slider = p.getByLabel("試試每月往返次數");
  await slider.fill("10");
  assert.match(
    await q(".costTry").innerText(),
    /10 日[^]*A 23,650 元[^]*B 23,800 元/,
  );
  // Minutes are typed, and a wrong value takes the place out of the comparison.
  const minutes = p.getByLabel("去程分鐘").first();
  assert.equal(await minutes.inputValue(), "40");
  await minutes.press("End");
  await minutes.pressSequentially(".5");
  assert.equal(await minutes.inputValue(), "40.5");
  assert.match(await q(".total").first().innerText(), /25 時 10 分 0 秒/);
  await minutes.fill("5000");
  assert.equal(await minutes.inputValue(), "5000");
  assert.equal(await minutes.getAttribute("aria-invalid"), "true");
  assert((await compared()).includes("通勤時間未齊"));
  await minutes.fill("40");
  await p.getByLabel("日數", { exact: true }).first().fill("8");
  await click("次數套用到其他地點");
  assert.equal(
    await p.getByLabel("日數", { exact: true }).nth(1).inputValue(),
    "8",
  );
  assert((await compared()).includes("A 每月最低，23,520 元"));
  await p.getByLabel("住房月付").first().fill("");
  assert((await compared()).includes("A 的金額未齊"));
  await click("回到已選地點");
  await click("載入雙地範例");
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
  // The figures have placeholders from the start, so wait for the failure itself.
  await p
    .getByRole("button", { name: "資料無法載入，重試", exact: true })
    .waitFor();
  await p.unroute("**/market.json");
  await click("資料無法載入，重試");
  await p
    .getByRole("region", { name: "區域行情", exact: true })
    .getByText(/ 筆$/)
    .first()
    .waitFor();
  await p.getByRole("link", { name: "通勤", exact: true }).click();
  await p.getByText("試算住房與通勤月支出", { exact: true }).click();
  // 2,047 seconds from the route.
  assert.equal(await p.getByLabel("去程分鐘").first().inputValue(), "34.12");
  await four();
  assert.deepEqual(errors, []);
  console.log(
    channel,
    "living, costs, privacy, failure recovery and commute passed",
  );
} finally {
  await browser.close();
  await server?.close();
}
