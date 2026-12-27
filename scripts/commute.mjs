import { chromium, firefox } from "playwright";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const base =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const url = base + "#/commute";
const browser =
  process.env.BROWSER_CHANNEL === "firefox"
    ? await firefox.launch()
    : await chromium.launch({
        channel:
          process.env.BROWSER_CHANNEL ||
          (process.platform === "win32" ? "chrome" : undefined),
      });
try {
  const p = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
  p.setDefaultTimeout(18000);
  const errors = [],
    requests = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  p.on("request", (r) => requests.push(r.url()));
  const q = (s) => p.locator(s);
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  const capture = async (name) => {
    if (process.env.CAPTURE)
      await p.screenshot({
        path: process.env.CAPTURE + "/" + name + ".png",
        animations: "disabled",
      });
  };
  await p.goto(url);
  await q(".tripDetail strong").waitFor();
  assert.equal(await q(".tripDetail strong").textContent(), "34 分 7 秒");
  const counts = [];
  for (const n of [15, 30, 45, 60]) {
    await click(n + " 分");
    const size = parseInt(await q("#cellCount").textContent());
    assert(size >= (counts.at(-1) ?? 0));
    counts.push(size);
  }
  await p.waitForFunction(
    () =>
      document.querySelector(".journeyMap svg")?.getBoundingClientRect().width >
        250 && document.querySelector(".journeyMap img")?.complete,
  );
  assert((await q(".journeyMap svg path").count()) >= counts[3]);
  await capture("commute");
  await q(".tripView summary").first().click();
  const c = q(".tripCells button").first();
  const expected = (await c.innerText()).split(" · ")[1];
  await c.press("Enter");
  assert.equal(await q(".tripDetail strong").innerText(), expected);
  await click("回到原目的地");
  await q(".tripView summary").first().click();
  await click("跨河步行");
  assert.match(await q(".tripDetail").innerText(), /5551 m/);
  assert.match(await q(".tripDetail").innerText(), /橋梁路段 [1-9]/);
  await capture("river");
  await click("22 路公車");
  assert.match(await q(".tripDetail").innerText(), /估算/);
  assert.match(await q(".tripRow").first().innerText(), /待確認/);
  await click("捷運轉乘");
  for (let i = 0; i < 2; i++) {
    await click("＋ 起點");
    await click("＋ 目的地");
  }
  assert.equal(await q(".tripRow").count(), 4);
  assert.equal(await q(".tripGoal").count(), 3);
  await p.getByLabel("學校出發").selectOption("2");
  await p.getByLabel("家人出發").selectOption("3");
  await q(".tripGoal input[type=number]").first().fill("1");
  assert.match(await q(".tripTable").innerText(), /超時/);
  await click("分享公開車站");
  const link = await q(".tripTable output").innerText();
  assert.equal(new URLSearchParams(link.split("?")[1]).getAll("o").length, 4);
  const download = p.waitForEvent("download");
  await click("公開行程 CSV");
  const csv = await readFile(await (await download).path(), "utf8");
  assert.equal(csv.split("\n").length, 13);
  await p.goto(link);
  await q(".tripTable").waitFor();
  assert.equal(await q(".tripRow").count(), 4);
  assert.equal(await p.getByText(/已更新。時間依目前資料/).count(), 0);
  // Updated data keeps the trip and says so. Lost stops ask first.
  await p.goto(link.replace(/walk=[^&]+/, "walk=older"));
  await p.getByText(/步行路網已更新。時間依目前資料/).waitFor();
  assert.equal(await q(".tripRow").count(), 4);
  await p.goto(link + "&o=tymc%3AA12");
  await p.getByText("找不到站點：tymc:A12").waitFor();
  assert.equal(await q(".tripRow").count(), 0);
  await click("載入可用站點");
  assert.equal(await q(".tripRow").count(), 4);
  // Format used up to 1.7.0.
  const { version } = await p.evaluate(() =>
    fetch("./walk.json").then((r) => r.json()),
  );
  const former = new URLSearchParams([
    ["v", "TRTC-20261003-B22-20261223-1" + version],
    ["m", "metro"],
    ["o", "板橋站出口1"],
    ["o", "頂溪站出口1"],
    ["o", "西門站出口1"],
    ["d", "台北車站M4|2"],
  ]);
  await p.goto(base + "#/commute?" + former);
  await p.waitForFunction(
    () => document.querySelectorAll(".tripRow").length === 3,
  );
  assert.equal(await p.getByText(/已更新。時間依目前資料/).count(), 0);
  await p.goto(link);
  await q(".tripTable").waitFor();
  for (const width of [1440, 1280, 1024, 900, 768, 540, 414, 375, 320]) {
    await p.setViewportSize({ width, height: 844 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "overflow " + width,
    );
    if (width === 375) await capture("commute-mobile");
  }
  await p.goto(base + "#/commute?v=old");
  await click("改看目前範例");
  await p.setViewportSize({ width: 1440, height: 1050 });
  await p.getByText("返回地圖", { exact: true }).first().click();
  await p.getByLabel("加入地圖中心").click();
  await p.getByRole("link", { name: "通勤", exact: true }).click();
  await click("帶入地圖選點");
  assert.equal(await q(".tripRow").count(), 3);
  await click("分享公開車站");
  assert.doesNotMatch(
    await q(".tripTable output").innerText(),
    /custom|121\.\d{4}/,
  );
  assert.doesNotMatch(requests.join(" "), /custom|121\.\d{4}/);
  assert.doesNotMatch(
    await p.evaluate(() => JSON.stringify(localStorage)),
    /custom|121\.\d{4}/,
  );
  await p.route("**/walk.bin", (r) => r.fulfill({ body: "corrupt" }));
  await p.reload();
  await p.getByRole("alert").filter({ hasText: "通勤路網" }).waitFor();
  await p.unroute("**/walk.bin");
  await click("重試通勤資料");
  await q(".tripDetail").waitFor();
  await p.getByText("桃園、雙北捷運試算", { exact: true }).click();
  const [from, to] = [p.getByLabel("走廊起點"), p.getByLabel("走廊終點")];
  // The airport line works on its own, even while the city files are broken.
  await p.route("**/metro-*.json", (r) => r.fulfill({ body: "{}" }));
  await to.selectOption({ label: "臺北 · A1 台北車站" });
  await click("核對走廊旅次");
  await p.getByText("約 73 分鐘，09:13 抵達").waitFor();
  await to.selectOption({ label: "臺北 · 忠孝新生站出口2" });
  await click("核對走廊旅次");
  await p.getByText(/缺少相符的城市資料/).waitFor();
  await p.unroute("**/metro-*.json");
  await click("核對走廊旅次");
  await p.getByText("約 92 分鐘，09:32 抵達").waitFor();
  await p.getByText("北捷台北車站").waitFor();
  await from.selectOption({ label: "新北 · 板橋站出口1" });
  await click("核對走廊旅次");
  await p.getByText(/^約 [0-9]+ 分鐘，08:[0-9]+ 抵達$/).waitFor();
  assert.deepEqual(errors, []);
  console.log({
    url,
    counts,
    csv: csv.length,
    browser: browser.version(),
    errors,
  });
} finally {
  await browser.close();
  await server?.close();
}
