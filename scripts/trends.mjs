import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { choose, groups } from "../src/trendModel.ts";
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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1040 },
  });
  page.setDefaultTimeout(13000);
  const errors = [],
    requests = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => requests.push(r.url()));
  const locate = (s) => page.locator(s);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.goto(base + "#/trends");
  await locate(".tr-stats").waitFor();
  assert.equal(requests.filter((r) => /trends\/[a-z]-/.test(r)).length, 1);
  // The newest quarter is barely registered, so the page opens on the one before it.
  const quality = JSON.parse(
    await readFile("public/trends/quality.json", "utf8"),
  );
  const names = quality.batches.map((q) => q.replace("S", " Q"));
  const from = page.getByLabel("起季"),
    to = page.getByLabel("迄季");
  assert.equal(await to.inputValue(), names.at(-2));
  assert.equal(await from.inputValue(), "112 Q4", "rentals start later");
  await locate(".tr-late").waitFor();
  assert.equal(await locate(".tr-note").count(), 0);
  await to.selectOption(names.at(-1));
  const percent = (n) => Math.round(n * 100) + "%";
  assert.match(
    await locate(".tr-note").innerText(),
    new RegExp("租賃約只登錄最後件數的 " + percent(quality.late.c.a[0])),
  );
  await locate('.tr-plot circle[stroke-width="3"]').first().waitFor();
  await to.selectOption(names.at(-2));
  await page.getByLabel("交易類別").selectOption("買賣");
  assert.equal(await from.inputValue(), names[0], "five years of purchases");
  assert.deepEqual(
    (await locate(".tr-late dd b").allInnerTexts()).map(String),
    [0, 1, 2, 3].flatMap((i) => [
      percent(quality.late.a.a[i]),
      percent(quality.late.c.a[i]),
    ]),
  );
  assert.deepEqual(
    await locate(".tr-cover")
      .first()
      .locator("tbody tr")
      .first()
      .locator("td")
      .allInnerTexts(),
    quality.coverage.a.a.map((c) => String(c[1] || "·")).toReversed(),
  );
  const zoneRows = await locate(".tr-cover")
    .nth(1)
    .locator("tbody tr")
    .evaluateAll((l) =>
      l.map((r) => [...r.querySelectorAll("td")].map((c) => c.innerText)),
    );
  assert.equal(zoneRows.length, 12);
  quality.coverage.a.a.toReversed().forEach(([some, priced], i) => {
    const sizes = zoneRows.map((r) => Number(r[i + 1]) || 0);
    assert.equal(sizes.filter((n) => n >= 10).length, some);
    assert.equal(sizes.filter((n) => n >= 30).length, priced);
  });
  for (const row of zoneRows) {
    const top = Math.max(...row.slice(1, 5).map((n) => Number(n) || 0));
    assert.equal(
      row[0],
      top >= 30
        ? "已有價格"
        : top
          ? `最多 ${top} 件，還差 ${30 - top} 件`
          : "不到 10 件",
    );
  }
  assert.match(
    await locate(".tr-quality ul").innerText(),
    /重新下載 12 季原始檔比對，沒有檔案改過/,
  );
  await page.getByLabel("交易類別").selectOption("租賃");
  for (const width of [1440, 1280, 1024, 900, 768, 540, 414, 375, 320]) {
    await page.setViewportSize({ width, height: 1040 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
    if (process.env.CAPTURE && [1440, 768, 375].includes(width))
      await page.screenshot({
        path: process.env.CAPTURE + "/trends-" + width + ".png",
        animations: "disabled",
        fullPage: true,
        style: "*{content-visibility:visible!important}",
      });
  }
  await page.setViewportSize({ width: 1440, height: 1040 });
  assert.equal(await locate(".tr-fold[open]").count(), 3, "open on computers");
  // Sections are laid out when they come near. That must not move the page.
  await page.reload();
  await locate(".tr-fold").nth(2).waitFor();
  const full = () => page.evaluate(() => document.documentElement.scrollHeight);
  const guessed = await full();
  await page.mouse.move(700, 700);
  for (let i = 0; i < 12; i++) {
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(50);
  }
  assert(Math.abs((await full()) - guessed) < 40, "page height moved");
  await page.evaluate(() => scrollTo(0, 0));
  await locate(".tr-panel button").first().click();
  for (const [city, n] of [
    ["新北市", 29],
    ["桃園市", 13],
    ["臺中市", 29],
    ["臺南市", 37],
    ["高雄市", 38],
    ...Object.values(
      JSON.parse(await readFile("public/trends/index.json", "utf8")).cities,
    )
      .slice(6)
      .map((v) => [v.city, v.zones]),
    ["臺北市", 12],
  ]) {
    await click(city);
    await locate(".tr-grid h2").first().filter({ hasText: city }).waitFor();
    assert.equal(await locate(".tr-map path").count(), n);
    if (["新北市", "桃園市"].includes(city))
      await locate(".tr-panel button").first().click();
    if (city === "臺中市") {
      assert.equal(await locate(".tr-panel button").first().isDisabled(), true);
      const pending = page.waitForEvent("download");
      await click("下載比較 CSV");
      const csv = await readFile(await (await pending).path(), "utf8");
      assert.match(csv, /臺中市西屯區/);
      assert.match(csv, /臺北市大安區/);
      assert.doesNotMatch(csv, /地址|姓名/);
      assert.equal(
        await locate(".tr-scroll").nth(1).locator("tbody tr").count(),
        4 * 11,
      );
    }
  }
  await page.getByLabel("交易類別").selectOption("買賣");
  await page.getByLabel("成交屋齡").selectOption("30年以上");
  await from.selectOption(names.at(-2));
  assert.equal(
    await locate(".tr-scroll").nth(1).locator("tbody tr").count(),
    3,
  );
  await page.route(
    "**/trends/f-*.json",
    (route) => route.fulfill({ body: "{}" }),
    { times: 1 },
  );
  await click("新北市");
  await locate(".tr-page [role=alert]").waitFor();
  assert.equal(await locate(".tr-stats").count(), 0);
  await click("重試並更新資料");
  await locate(".tr-stats").waitFor();
  // Purchases never open on an empty chart when another group has prices.
  const index = JSON.parse(await readFile("public/trends/index.json", "utf8")),
    latest = index.batches.length - 2,
    found = {};
  for (const [id, item] of Object.entries(index.cities)) {
    const { city, zones } = JSON.parse(
      await readFile(
        `public/trends/${id}-${item.sha256.slice(0, 16)}.json`,
        "utf8",
      ),
    );
    const priced = (z) =>
      groups(z, false, 0, latest + 1).filter((g) => g.priced);
    const some = zones.some((z) => priced(z).length);
    for (const zone of zones) {
      const group = choose(zone, false, {}, 0, latest);
      if (group.instead) found.other ??= { city, zone: zone.name, group };
      if (some && !priced(zone).length)
        found.none ??= { city, zone: zone.name };
    }
    if (!some) found.nowhere ??= { city, zone: zones[0].name };
  }
  const buy = await browser.newPage();
  buy.setDefaultTimeout(13000);
  buy.on("pageerror", (e) => errors.push(e.message));
  await buy.goto(base + "#/trends");
  await buy.locator(".tr-stats").waitFor();
  const kind = buy.getByLabel("住宅類型"),
    age = buy.getByLabel("成交屋齡"),
    dots = buy.locator(".tr-plot circle"),
    empty = buy.locator(".tr-empty");
  const visit = async ({ city, zone }) => {
    await buy.getByRole("button", { name: city, exact: true }).click();
    await buy
      .locator(".tr-grid h2")
      .first()
      .filter({ hasText: city })
      .waitFor();
    await buy.getByLabel("行政區").first().selectOption(zone);
  };
  await buy.getByLabel("交易類別").selectOption("買賣");
  await visit(found.other);
  const { group } = found.other;
  assert.equal(await kind.inputValue(), group.category);
  assert.equal(await age.inputValue(), group.age);
  assert((await dots.count()) > 0);
  await buy.getByText("沒有可公開的價格，先顯示資料較完整的").waitFor();
  // A group picked by hand stays, with a way back to one that has prices.
  await age.selectOption(group.instead.age);
  await kind.selectOption(group.instead.category);
  await age.selectOption(group.instead.age);
  assert.equal(await dots.count(), 0);
  await empty.getByRole("button", { name: /^改看/ }).click();
  assert((await dots.count()) > 0);
  // Districts without any price point to others in the same city.
  await visit(found.none);
  await empty.getByText("價格較完整的行政區").waitFor();
  await empty.getByRole("button").first().click();
  assert((await dots.count()) > 0);
  // Once a district is pinned, every other one is compared on the same group.
  const pinned = [await kind.inputValue(), await age.inputValue()];
  await buy.getByRole("button", { name: /^固定/ }).click();
  await visit(found.nowhere);
  assert.deepEqual([await kind.inputValue(), await age.inputValue()], pinned);
  await buy.getByRole("button", { name: /^移除/ }).click();
  await empty.getByText("請改選其他縣市").waitFor();
  // Phones start with the long sections closed and pick the city from a list.
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  phone.setDefaultTimeout(13000);
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.goto(base + "#/trends");
  const folds = phone.locator(".tr-fold");
  await folds.nth(2).waitFor();
  assert.equal(await phone.locator(".tr-fold[open]").count(), 0);
  assert.equal(await phone.locator(".tr-fold table").count(), 0);
  const tall = await phone.evaluate(
    () => document.documentElement.scrollHeight,
  );
  assert(tall < 2600, "phone height " + tall);
  assert.match(
    await folds.nth(1).innerText(),
    new RegExp("租賃約只登錄最後件數的 " + percent(quality.late.c.a[0])),
  );
  assert.equal(await phone.locator(".tr-cities").isVisible(), false);
  const cities = phone.locator(".tr-city select");
  assert.equal(await cities.locator("option").count(), 22);
  for (const [i, tables] of [1, 2, 1].entries()) {
    const summary = folds.nth(i).locator("summary");
    assert((await summary.boundingBox()).height >= 44);
    await summary.focus();
    await phone.keyboard.press("Enter");
    await folds.nth(i).locator("table").first().waitFor();
    assert.equal(await folds.nth(i).locator("table").count(), tables);
  }
  // Closing one drops its table. The others stay open in the next city.
  await folds.nth(2).locator("summary").click();
  await phone.waitForFunction(
    () => document.querySelectorAll(".tr-fold table").length === 3,
  );
  await cities.selectOption("高雄市");
  await phone
    .locator(".tr-grid h2")
    .first()
    .filter({ hasText: "高雄市" })
    .waitFor();
  assert.deepEqual(await folds.evaluateAll((l) => l.map((d) => d.open)), [
    true,
    true,
    false,
  ]);
  assert(
    await phone.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  // The download holds every quarter even while the table is closed.
  await folds.first().locator("summary").click();
  const saved = phone.waitForEvent("download");
  await phone.getByRole("button", { name: "下載比較 CSV" }).click();
  const rows = await readFile(await (await saved).path(), "utf8");
  assert.equal(rows.match(/^"高雄市左營區","\d{3} Q\d"/gm).length, 11);
  // Without the reliability file the prices still show.
  const plain = await browser.newPage();
  await plain.route("**/trends/quality.json", (r) => r.abort());
  await plain.goto(base + "#/trends");
  await plain.locator(".tr-stats").waitFor();
  await plain.getByText("登錄完整度與涵蓋率尚未載入。").waitFor();
  // A page left open across a data update reloads itself on the second try.
  const stale = await browser.newPage();
  let old = 2;
  await stale.route("**/trends/index.json", (r) =>
    old-- > 0 ? r.fulfill({ json: { schema: 3 } }) : r.continue(),
  );
  await stale.goto(base + "#/trends");
  const again = stale.getByRole("button", { name: "重試並更新資料" });
  await again.click();
  await stale.waitForTimeout(500);
  await again.click();
  await stale.locator(".tr-stats").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "22 cities, 368 districts, 9 widths, 4-way CSV, phone sections, mismatched shard and retry passed",
    browser.version(),
  );
} finally {
  await browser.close();
  await server?.close();
}
