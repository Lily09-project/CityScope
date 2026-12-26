import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
// What visitors see and keep while the files are still arriving.
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url =
  process.argv[2] ||
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "chrome" : undefined),
});
const errors = [];
async function open(hash, hold = [], options = {}) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
    ...options,
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
  const release = {};
  for (const [name, pattern, act] of hold) {
    const gate = new Promise((resolve) => (release[name] = resolve));
    await page.route(pattern, async (r) => {
      await gate;
      await (act ? act(r) : r.continue()).catch(() => {});
    });
  }
  await page.goto(url + hash, { waitUntil: "commit" });
  return { page, release };
}
const region = ["region", "**/newtaipei.json"];
try {
  {
    // Before the script: header, status and the saved theme are already there.
    const { page, release } = await open("", [["js", "**/assets/index-*.js"]], {
      colorScheme: "dark",
    });
    await page.locator("header .logo").waitFor();
    assert.match(await page.locator("[role=status]").innerText(), /正在載入/);
    assert(
      await page.evaluate(() => document.documentElement.matches(".dark")),
    );
    release.js();
    await page.locator(".metric").first().waitFor();
    assert.equal(await page.locator("#theme").innerText(), "淺色");
    await page.close();
    console.log("First paint passed");
  }
  {
    // Taipei can be used, and nothing chosen is lost when New Taipei arrives.
    const { page, release } = await open("", [region]);
    await page.getByText("新北資料載入中，目前先查臺北。").waitFor();
    const search = page.getByLabel("搜尋地點");
    await search.fill("士林捷運站");
    await page.locator(".results button").first().click();
    await page.getByRole("button", { name: /^比較 3 個地點/ }).waitFor();
    await search.fill("板橋");
    const before = await page.locator(".results").innerText();
    assert(!before.includes("板橋站"));
    await page.keyboard.press("Escape");
    await page.evaluate(() => (location.hash = "#/areas"));
    await page.locator(".skeleton").waitFor();
    assert.equal(await page.locator("header nav a").count(), 8);
    release.region();
    await page.getByRole("heading", { name: "依行政區找位置" }).waitFor();
    assert.equal(await page.getByLabel("行政區").locator("option").count(), 41);
    await page.evaluate(() => (location.hash = "#/"));
    await page.getByRole("button", { name: /^比較 3 個地點/ }).waitFor();
    assert.equal(await page.getByText(/新北資料(載入中|未載入)/).count(), 0);
    await search.fill("板橋捷運站");
    await page
      .locator(".results button", { hasText: "板橋站" })
      .first()
      .waitFor();
    await page.close();
    console.log("Taipei first passed");
  }
  {
    // A link that includes New Taipei is read once, after both cities arrive.
    const first = await open("");
    await first.page.locator(".metric").first().waitFor();
    const link = await first.page.evaluate(async () => {
      const get = (f) => fetch(f).then((r) => r.json());
      const [t, n] = await Promise.all([
        get("./taipei.json"),
        get("./newtaipei.json"),
      ]);
      const query = new URLSearchParams({
        v: t.revision + "-" + n.revision,
        model: t.model,
      });
      for (const [name, x, y] of [t.places.metro[0], n.places.metro[0]])
        query.append("p", ["metro", x, y, name].join("-"));
      return "#/compare?" + query;
    });
    await first.page.close();
    const { page, release } = await open(link, [region]);
    await page.locator(".skeleton").waitFor();
    release.region();
    await page.locator(".settings").waitFor();
    assert.equal(await page.locator(".switcher > div").count(), 2);
    assert.equal(await page.locator(".review").count(), 0);
    await page.close();
    console.log("Shared link passed");
  }
  {
    // Trends does not depend on the map data, and Taipei failing can be retried.
    const { page, release } = await open("#/trends", [
      ["taipei", "**/spatial/taipei.json", (r) => r.abort()],
    ]);
    release.taipei();
    await page.locator(".tr-plot").first().waitFor();
    await page.evaluate(() => (location.hash = "#/"));
    await page.getByText("無法載入臺北市資料。").waitFor();
    await page.getByRole("button", { name: "重試" }).waitFor();
    await page.close();
    console.log("Independent trends passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server?.close();
}
