import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({
      build: { outDir: process.env.SCORING_DIST || "dist" },
      preview: { host: "127.0.0.1", port: 0 },
    });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  for (const width of [1440, 375]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 375 ? 812 : 960 },
      colorScheme: "light",
    });
    p.setDefaultTimeout(12000);
    const errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => requests.push(r.url() + " " + (r.postData() || "")));
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (url) => {
            window.shared = url;
          },
        },
      });
      const fill = CanvasRenderingContext2D.prototype.fillText;
      window.drawn = [];
      CanvasRenderingContext2D.prototype.fillText = function (...args) {
        window.drawn.push(args[0]);
        return fill.apply(this, args);
      };
    });
    await p.goto(url + "#/compare", { waitUntil: "domcontentloaded" });
    const click = (name) => p.getByText(name, { exact: true }).first().click();
    const download = async (name) => {
      const dl = p.waitForEvent("download");
      await click(name);
      const chunks = [];
      for await (const chunk of await (await dl).createReadStream())
        chunks.push(chunk);
      return Buffer.concat(chunks);
    };
    await p.locator(".ranking").waitFor();
    const first = await p.locator(".score b").allTextContents();
    await p.locator(".charts summary").press("Enter");
    assert.equal(await p.locator(".charts svg:visible").count(), 2);
    await p.locator(".charts select").selectOption("3");
    assert.equal(await p.locator(".charts table:last-of-type").count(), 2);
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.CAPTURE)
      await p
        .locator(".lab")
        .screenshot({ path: "docs/screenshots/scoring-" + width + ".png" });
    await p.locator(".trials summary").press("Space");
    const apply = p.locator(".scenario button").first();
    p.once("dialog", (d) => d.dismiss());
    await apply.click();
    assert.deepEqual(await p.locator(".score b").allTextContents(), first);
    p.once("dialog", (d) => d.accept());
    await apply.click();
    const adjusted = await p.locator(".score b").allTextContents();
    assert.notDeepEqual(adjusted, first);
    const baseline = await download("周邊 CSV");
    await p.locator(".settings select").first().selectOption({ index: 1 });
    const prices = p.locator("input[type=number]");
    for (const [i, v] of [21937, 23456, 19543].entries())
      await prices.nth(i).fill(String(v));
    await p.getByLabel("排除超出預算").check();
    await p.locator(".score b").filter({ hasText: "超出預算" }).waitFor();
    assert.equal(await p.locator(".ranking").count(), 0);
    assert.deepEqual(await download("周邊 CSV"), baseline);
    const image = await download("周邊 PNG");
    assert.equal(image.toString("ascii", 1, 4), "PNG");
    const drawn = await p.evaluate(() => window.drawn);
    await p.emulateMedia({ media: "print" });
    const print = await p.locator("body").innerText();
    assert(print.includes("周邊比較"));
    for (const score of adjusted.map((v) => v.split(" · ").at(-1))) {
      assert(
        print.includes(score) &&
          baseline.toString().includes(score) &&
          drawn.includes(score),
      );
    }
    await p.emulateMedia({ media: "screen" });
    await click("收藏至此裝置");
    p.once("dialog", (d) => d.accept());
    await click("分享公開地標");
    const link = await p.evaluate(() => window.shared);
    assert(new URLSearchParams(link.split("?")[1]).get("w").startsWith("0,"));
    const saved = await p.evaluate(() => localStorage.getItem("cityscope-v1"));
    assert(saved);
    for (const output of [
      print,
      drawn.join(),
      baseline.toString(),
      saved,
      link,
      ...requests,
    ])
      assert.doesNotMatch(output, /21937|23456|19543/);
    await p.goto(link);
    await p.locator(".ranking").waitFor();
    assert.deepEqual(await p.locator(".score b").allTextContents(), adjusted);
    assert.equal(await p.locator("input[type=number]").count(), 0);

    const stale = new URL(link);
    const params = new URLSearchParams(stale.hash.split("?")[1]);
    params.set("v", "expired");
    stale.hash = "/compare?" + params;
    await p.goto(stale.href);
    await p.getByText(/快照或評分版本不同/).waitFor();
    await click("載入可用地標");
    await p.locator(".ranking").waitFor();
    if (width === 1440) {
      await click("返回地圖");
      await p.getByLabel("加入地圖中心").click();
      await p.locator(".cta").click();
      await p.locator(".score").nth(2).waitFor();
      const pinCsv = (await download("周邊 CSV")).toString();
      assert.match(pinCsv, /私人位置 C/);
      assert.doesNotMatch(pinCsv, /121\.\d{4}|25\.\d{4}|custom/);
      await click("收藏至此裝置");
      await p.evaluate(() => (window.shared = ""));
      p.once("dialog", (d) => d.accept());
      await click("分享公開地標");
      const [publicLink, favorite] = await p.evaluate(() => [
        window.shared,
        localStorage.getItem("cityscope-v1"),
      ]);
      assert.equal(
        new URLSearchParams(publicLink.split("?")[1]).getAll("p").length,
        2,
      );
      const originalIds = params.getAll("p");
      assert.deepEqual(
        new URLSearchParams(publicLink.split("?")[1]).getAll("p"),
        originalIds,
      );
      assert.deepEqual(JSON.parse(favorite).ids, originalIds);
      assert.doesNotMatch(requests.join(" "), /custom121|121\.\d{4}/);
    }
    assert.deepEqual(errors, []);
    console.log(
      browser.version(),
      width,
      first,
      adjusted,
      "scenario, keyboard, CSV, PNG, print, share and privacy passed",
    );
    await p.close();
  }
} finally {
  await browser.close();
  await server?.close();
}
