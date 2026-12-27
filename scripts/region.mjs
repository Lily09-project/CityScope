import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ??
    (process.platform === "win32" ? "chrome" : undefined),
});
try {
  for (const width of [1440, 375]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 375 ? 812 : 900 },
      hasTouch: true,
      colorScheme: "light",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(9000);
    await p.goto(url, { waitUntil: "domcontentloaded" });
    const search = p.locator(".picker input");
    await search.waitFor();
    if (width === 375) {
      for (const mode of ["full", "mini", "half", "full"]) {
        await p.locator(".drawerHandle").tap();
        await p.locator(".sheet-" + mode).waitFor();
      }
    }
    await search.fill("大安森鄰公園");
    await p.locator(".results button").first().waitFor();
    await search.fill("板橋站出口1");
    await p.locator(".results button").first().waitFor();
    await search.press("Enter");
    await p
      .getByText(/新北市板橋區/)
      .first()
      .waitFor();
    if (width === 375) await p.locator(".drawerHandle").tap();
    for (const r of [300, 500, 1000]) {
      const btn = p
        .locator(".circletools button")
        .filter({ hasText: String(r) });
      await btn.click();
      assert.equal(await btn.getAttribute("aria-pressed"), "true");
    }
    assert.match(await p.locator(".m3").innerText(), /涵蓋不足/);
    if (process.env.CAPTURE)
      await p.screenshot({ path: "docs/screenshots/region-" + width + ".png" });
    await p.locator(".cta").click();
    await p.getByRole("button", { name: "預算與單車" }).click();
    const prices = p.locator("input[type=number]");
    for (let i = 1; i <= 3; i++)
      await prices.nth(i).fill(String(15500 + i * 1000));
    await p.locator(".ranking").waitFor();
    assert(!p.url().includes("16500"));
    await p.goto(url + "#/data");
    await p.locator(".nt-report summary").click();
    assert.equal(await p.locator(".nt-report tbody tr").count(), 29);
    assert.deepEqual(errors, []);
    console.log(width, "cross-city passed");
    await p.close();
  }
  const fallback = await browser.newPage();
  await fallback.route("**/newtaipei.json", (r) =>
    r.fulfill({ json: { schema: 9 } }),
  );
  await fallback.goto(url, { waitUntil: "domcontentloaded" });
  await fallback
    .getByText(/新北資料未載入/)
    .first()
    .waitFor();
  assert.equal(await fallback.locator(".metric").count(), 4);
  console.log("invalid extension isolated");

  const retry = await browser.newPage();
  const retryErrors = [];
  retry.on("pageerror", (e) => retryErrors.push(e.message));
  let attempts = 0;
  await retry.route("**/taipei.json", (r) => {
    attempts++;
    return attempts === 1 ? r.abort("internetdisconnected") : r.continue();
  });
  await retry.goto(url, { waitUntil: "domcontentloaded" });
  const initialDocument = await retry.evaluate(() => performance.timeOrigin);
  const error = retry
    .getByRole("alert")
    .filter({ hasText: "無法載入臺北市資料" });
  await error.getByRole("button", { name: "重試" }).click();
  await retry.locator(".picker input").waitFor();
  assert.equal(attempts, 2);
  assert.equal(
    await retry.evaluate(() => performance.timeOrigin),
    initialDocument,
  );
  assert.deepEqual(retryErrors, []);
  console.log("Taipei snapshot retries in the same document");
} finally {
  await browser.close();
  await server?.close();
}
