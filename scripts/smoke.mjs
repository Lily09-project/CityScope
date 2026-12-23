import { chromium } from "playwright";
import { preview } from "vite";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";
const project = "CityScope";
const server = process.argv[2]
  ? null
  : await preview({
      base: "/" + project + "/",
      preview: { port: 0, host: "127.0.0.1", open: false },
    });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/" + project + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
const errors = [];
mkdirSync(".local", { recursive: true });
const captures = process.env.CAPTURE === "1";
if (captures) mkdirSync("docs/screenshots", { recursive: true });
try {
  for (const [name, width, height] of [
    ["desktop", 1440, 900],
    ["tablet", 768, 1024],
    ["mobile", 375, 844],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: "light",
      isMobile: width < 500,
      hasTouch: width < 500,
    });
    page.on("pageerror", (e) => {
      errors.push(String(e));
      console.log(e.stack);
    });
    page.setDefaultTimeout(12000);
    await page.goto(url, { waitUntil: "domcontentloaded" });
    async function capture() {
      await page.waitForTimeout(900);
      const dest = captures ? "docs/screenshots" : ".local";
      await page.screenshot({ path: dest + "/" + name + ".png" });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "horizontal overflow",
      );
    }
    await page.locator(".metric").first().waitFor();
    await capture();
    await page.locator("#theme").click();
    assert.equal(await page.locator("html.dark").count(), 1);
    if (captures && name === "desktop")
      await page.screenshot({ path: "docs/screenshots/dark.png" });
    await page.reload();
    await page.locator("#theme").waitFor();
    assert.equal(await page.locator("html.dark").count(), 1);
    await page.locator("#theme").click();
    assert.equal(await page.locator("html.dark").count(), 0);
    if (name === "desktop" && process.env.BENCH) {
      await page.locator(".map").waitFor();
      const timings = await page.evaluate(async () => {
        const entries = performance.getEntriesByType("resource");
        const own = entries.filter(
          (e) => new URL(e.name).origin === location.origin,
        );
        const p95 = async (fn) => {
          const times = [];
          for (let i = 0; i < 100; i++) {
            const t = performance.now();
            fn(i);
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
            times.push(performance.now() - t);
          }
          return times.sort((a, b) => a - b)[94];
        };
        const map = document.querySelector(".map"),
          rect = map.getBoundingClientRect();
        const query = await p95((i) => {
          if (document.querySelector(".shade"))
            document.querySelector(".shade button").click();
          map.dispatchEvent(
            new MouseEvent("click", {
              bubbles: true,
              clientX: rect.left + rect.width / 2 + (i % 9),
              clientY: rect.top + rect.height / 2 + (i % 7),
            }),
          );
        });
        return {
          query,
          bytes: own.reduce((n, e) => n + e.encodedBodySize, 0),
          changes: document.querySelectorAll(".switcher>div").length,
        };
      });
      console.log(browser.version(), timings);
      await page.reload();
      await page.locator(".metric").first().waitFor();
    }
    console.log(await page.locator(".metric").allTextContents());
    await page.locator(".picker input").fill("台北車站");
    await page.locator(".results button").first().click();
    await page.locator(".cta").click();
    await page.locator(".score").nth(2).waitFor();
    await page.getByText("綠地", { exact: true }).click();
    await page.locator(".settings select").first().selectOption({ index: 1 });
    const prices = page.locator("input[type=number]");
    for (let i = 1; i <= 3; i++) await prices.nth(i).fill("20000");
    assert(
      !(await page.locator(".score b").first().innerText()).includes("待補"),
    );
    const dl = page.waitForEvent("download");
    await page.getByText("周邊 CSV", { exact: true }).click();
    const csv = await (await dl).createReadStream();
    let text = "";
    for await (const part of csv) text += part;
    assert(!text.includes("20000"));
    await page.getByText("收藏至此裝置").click();
    assert(
      !(await page.evaluate(() =>
        localStorage.getItem("cityscope-v1").includes("20000"),
      )),
    );
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (url) => (window.link = url) },
      }),
    );
    page.on("dialog", (d) => d.accept());
    await page.getByText("分享公開地標").click();
    const link = await page.evaluate(() => window.link);
    assert(link && !link.includes("20000"));
    await page.goto(link);
    await page
      .locator("input[type=number]")
      .first()
      .waitFor({ state: "detached" });
    const previousNames = await page.locator(".score strong").allTextContents();
    const alternate = new URL(link),
      params = new URLSearchParams(alternate.hash.split("?")[1]);
    const ids = params.getAll("p");
    params.delete("p");
    ids.reverse().forEach((id) => params.append("p", id));
    alternate.hash = "/compare?" + params;
    await page.goto(alternate.href);
    await page.waitForFunction(
      (name) =>
        document.querySelector(".score strong")?.textContent?.includes(name),
      previousNames[2].slice(1).trim(),
    );
    params.delete("p");
    params.append("p", "unknown");
    alternate.hash = "/compare?" + params;
    await page.goto(alternate.href);
    await page.getByText("找不到分享地標").waitFor();
    assert.equal(await page.locator(".score").count(), 0);
    await page.getByText("重新搜尋").click();
    await page.locator(".picker input").fill("台北車站");
    await page.locator(".results button").first().click();
    await page.locator(".metric").first().waitFor();
    await page.goto(link);
    await page.reload();
    await page.locator(".score").nth(2).waitFor();
    assert.equal(await page.locator("input[type=number]").count(), 0);
    await page.locator("nav a").first().click();
    await page.locator(".map").focus();
    await page.keyboard.press("Enter");
    await page.locator(".switcher>div").nth(3).waitFor();
    await page.locator(".cta").click();
    await page.locator(".score").nth(3).waitFor();
    if (process.env.BENCH && name === "desktop")
      console.log(
        "4-place P95",
        await page.evaluate(async () => {
          const times = [];
          for (let i = 0; i < 100; i++) {
            const start = performance.now();
            document.querySelectorAll(".presets button")[i % 3].click();
            await new Promise((r) =>
              requestAnimationFrame(() => requestAnimationFrame(r)),
            );
            times.push(performance.now() - start);
          }
          return times.sort((a, b) => a - b)[94];
        }),
      );
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      "four-place overflow",
    );
    await page.getByText("清除並重設").click();
    await page.locator(".map").waitFor();
    assert.equal(
      await page.evaluate(() => localStorage.getItem("cityscope-v1")),
      null,
    );
    await page.locator("nav a").nth(2).click();
    await page.locator(".areas button").first().waitFor();
    await page.locator("nav a").nth(3).click();
    await page.reload();
    await page.locator(".docs").waitFor();
    assert.equal(await page.locator(".qualityGrid meter").count(), 4);
    console.log(name, "passed");
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
