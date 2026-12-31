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
// Every figure in the condition study must agree with the scenario preview.
async function conditions() {
  const p = await browser.newPage({ viewport: { width: 1280, height: 960 } });
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "#/recommend");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("填入範例");
  await click("解析條件");
  await click("套用到表單");
  await p.getByText("設施直線距離上限（公尺）").click();
  await p.getByLabel("公園（最多 1,200）").fill("250");
  await click("確認選址");
  await p.locator(".study").waitFor();
  const list = p.locator(".recColumns .recList button");
  const study = p.locator(".study");
  const fits = async () =>
    Number((await study.innerText()).match(/目前 (\d+) 處符合/)[1]);
  const before = await fits();
  assert.equal(
    before,
    Number(
      (await p.getByRole("button", { name: /^符合 \d+/ }).innerText()).match(
        /\d+/,
      )[0],
    ),
  );
  const lines = await study
    .locator("tbody tr")
    .evaluateAll((l) => l.map((r) => [...r.children].map((c) => c.innerText)));
  assert.deepEqual(
    lines.map((l) => l[0].trim()),
    ["通勤時間", "離捷運", "離公園", "離圖書館", "預算"],
  );
  assert.equal(lines[4][1], "尚未填報價");
  const [, limit, blocked, wider, keeps] = lines[0];
  assert.equal(limit, "40 分");
  const slide = p.getByLabel("試試通勤時間上限");
  const tried = async (goal, key) => {
    for (let i = 0; i < 300; i++) {
      if ((await slide.getAttribute("aria-valuetext")) === goal) break;
      await slide.press(key);
    }
    assert.equal(await slide.getAttribute("aria-valuetext"), goal);
    const read = await study.locator(".studyTry").innerText();
    await click("在 04 預覽這個上限");
    const seen = (await p.locator(".recDiff").innerText()).match(
      /符合\s*(\d+)\s*→\s*(\d+)/,
    );
    assert.deepEqual(
      [Number(seen[1]), Number(seen[2])],
      [before, Number(read.match(/(\d+) 處符合/)[1])],
    );
    await click("取消預覽");
    return Number(seen[2]);
  };
  assert((await tried(wider, "ArrowRight")) > before);
  assert(Number(blocked.match(/\d+/)[0]) > 0);
  const top = (await list.first().innerText()).split("\n")[0];
  assert((await tried(keeps, "ArrowLeft")) > 0);
  await slide.press("ArrowLeft");
  assert.match(await study.locator(".studyTry").innerText(), /與目前不同|0 處/);
  assert(top.length > 0);
  await study.getByRole("button", { name: "離公園" }).click();
  await p.getByLabel("試試離公園上限").press("Home");
  assert.match(await study.locator(".studyTry").innerText(), /公尺\s*1 處符合/);
  for (const width of [1440, 768, 375, 320]) {
    await p.setViewportSize({ width, height: 960 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "condition study overflow " + width,
    );
    if (process.env.CAPTURE && [1440, 375].includes(width))
      await study.screenshot({
        path: process.env.CAPTURE + "/conditions-" + width + ".png",
      });
  }
  assert.deepEqual(errors, []);
  await p.close();
  console.log("condition study passed");
}
try {
  await conditions();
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
  await p.evaluate(() => {
    window.tasks = [];
    if (PerformanceObserver.supportedEntryTypes.includes("longtask"))
      new PerformanceObserver((list) =>
        window.tasks.push(...list.getEntries().map((e) => e.duration)),
      ).observe({ type: "longtask" });
  });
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
  const map = p.locator(".recGrid");
  await map.focus();
  await p.keyboard.press("ArrowRight");
  assert.equal(await list.nth(2).getAttribute("aria-pressed"), "true");
  assert(await map.evaluate((el) => document.activeElement === el));
  const target = p.getByLabel("調整一項");
  await target.selectOption("3");
  await p.getByLabel("新值").fill("70");
  await click("預覽差異");
  await p.locator(".recTable").waitFor();
  assert.match(await p.locator(".recDiff").innerText(), /貢獻差/);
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
  await click("同意並套用");
  await click("復原上次方案");
  assert.deepEqual((await list.allTextContents()).slice(0, 5), first);
  await p.getByLabel("掃描範圍").selectOption("1000");
  // Cancel on the first busy render, before a fast runner finishes the scan
  // during Playwright's round trip for a second click.
  await p.evaluate(() => {
    const observer = new MutationObserver(() => {
      const cancel = document.querySelector(".recGo");
      if (cancel?.textContent.trim() !== "取消計算") return;
      observer.disconnect();
      cancel.click();
    });
    observer.observe(document.body, { childList: true, subtree: true });
  });
  await click("確認選址");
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
  const ask = async (q) => {
    await p.getByLabel("描述選址需求").fill(q);
    await click("解析條件");
  };
  const minutes = p.getByLabel("單程（分）");
  await ask("只多五分鐘會多哪些選擇");
  assert.equal(await minutes.inputValue(), "30");
  await click("同意並套用");
  assert.equal(await minutes.inputValue(), "35");
  await ask("通勤增加5分鐘，其他不變");
  await click("同意並套用");
  assert.equal(await minutes.inputValue(), "40");
  await ask("撤銷");
  assert.equal(await minutes.inputValue(), "35");
  await ask("再復原");
  assert.equal(await minutes.inputValue(), "30");
  assert.equal(await p.getByLabel("整戶總支出").inputValue(), "26313");
  await ask("通勤增加5分鐘且預算增加1000元");
  assert.equal(await p.locator(".recTable").count(), 0);
  await ask("私人地址秘密路89號，月租27719元");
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
  await p.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (url) => (window.link = url) },
    });
    location.hash = "/compare";
  });
  p.on("dialog", (d) => d.accept());
  const dl = p.waitForEvent("download");
  await click("周邊 CSV");
  const csv = await (await dl).createReadStream();
  let text = "";
  for await (const part of csv) text += part;
  await click("分享公開地標");
  const link = await p.evaluate(() => window.link);
  assert(link, "應有至少兩處公開地標");
  const secret = /27129|26313|27719|秘密路|多五分鐘/;
  assert(!secret.test(text + decodeURIComponent(link) + requests.join("|")));
  await p.goBack();
  await p.locator(".rec").waitFor();
  assert.equal(await p.getByLabel("描述選址需求").inputValue(), "");
  assert(
    !secret.test(
      await p.evaluate(() =>
        JSON.stringify([location.href, localStorage, sessionStorage]),
      ),
    ),
  );
  await p.evaluate(() => (window.tasks = []));
  await p.evaluate(async () => {
    const size = document.querySelector(".recColumns select");
    const go = () => document.querySelector(".recGo");
    for (let i = 0; i < 50; i++) {
      size.value = i % 2 ? "100" : "1000";
      size.dispatchEvent(new Event("change", { bubbles: true }));
      await Promise.resolve();
      go().click();
      await new Promise((r) => setTimeout(r, 3));
    }
  });
  await wait("已比較");
  await p.waitForTimeout(400);
  assert.equal(await grid.count(), 100);
  assert.match(await p.locator(".recDiff").innerText(), /同一批 100 處/);
  console.log(
    "50 changes, long tasks ms",
    await p.evaluate(() => window.tasks),
  );
  await p.getByLabel("掃描範圍").selectOption("1000");
  await p.evaluate(() => (window.tasks = []));
  await click("確認選址");
  await wait("已比較");
  await p.waitForFunction(
    () => document.querySelectorAll(".recGrid rect").length === 1000,
  );
  await p.waitForTimeout(100);
  console.log(
    "1k grid, long tasks ms",
    await p.evaluate(() => window.tasks),
    await p
      .getByText(/完整繪製/)
      .last()
      .textContent(),
  );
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
