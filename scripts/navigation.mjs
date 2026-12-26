import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";

// Page titles, the way back, readable dates, the skip link and the link preview.
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url =
  process.argv[2] ??
  "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
const pages = [
  ["", "CityScope｜台灣居住環境評估平台"],
  ["compare", "地點比較｜CityScope"],
  ["areas", "區域探索｜CityScope"],
  ["data", "資料與方法｜CityScope"],
  ["commute", "通勤｜CityScope"],
  ["living", "居住｜CityScope"],
  ["recommend", "選址｜CityScope"],
  ["trends", "趨勢｜CityScope"],
];
const errors = [];
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  await page.goto(url);
  const main = page.locator("main:not(.skeleton), [role=main]");
  for (const [path, title] of pages) {
    await page.evaluate((p) => (location.hash = "/" + p), path);
    await page.waitForFunction((t) => document.title === t, title);
    await main.waitFor();
    await page.waitForLoadState("networkidle");
    await page.evaluate(() =>
      document.querySelectorAll("details").forEach((d) => (d.open = true)),
    );
    await page.waitForLoadState("networkidle");
    const text = await page.locator("body").innerText();
    const raw = text.match(/.*(?:\d{4}-\d\d-\d\dT\d|\bCST\b).*/g) ?? [];
    assert.deepEqual(raw, [], title);
  }

  // Leave two long pages part way down, walk back and forward, then reload.
  const top = () => page.evaluate(() => Math.round(scrollY));
  const go = async (path) => {
    await page.evaluate((p) => (location.hash = "/" + p), path);
    await main.waitFor();
    await page.waitForLoadState("networkidle");
  };
  const down = async (y) => {
    await page.mouse.move(190, 400);
    await page.waitForFunction(
      (y) => document.documentElement.scrollHeight > y + innerHeight,
      y,
    );
    await page.evaluate((y) => scrollTo(0, y), y);
    await page.waitForTimeout(150);
    assert.equal(await top(), y);
  };
  const arrives = (y) =>
    page.waitForFunction((y) => Math.abs(scrollY - y) <= 2, y);
  await go("areas");
  await down(600);
  await go("data");
  assert.equal(await top(), 0, "a new page starts at the top");
  await down(400);
  await go("living");
  assert.equal(await top(), 0);
  await page.goBack();
  await arrives(400);
  await page.goBack();
  await arrives(600);
  await page.waitForTimeout(700);
  assert.equal(await top(), 600, "stays put once the page is complete");
  await page.goForward();
  await arrives(400);
  await page.reload();
  await main.waitFor();
  await arrives(400);
  await page.goBack();
  await arrives(600);

  // Someone who scrolls while the page is still settling keeps control.
  await page.goForward();
  await page.mouse.wheel(0, -5000);
  await page.waitForTimeout(600);
  assert((await top()) < 400, "the reader's own scrolling wins");

  // The skip control moves the keyboard past the navigation bar.
  await go("areas");
  await page.locator(".skip").focus();
  assert(
    await page.evaluate(() => {
      const box = document.activeElement.getBoundingClientRect();
      return box.top >= 0 && box.height >= 24;
    }),
  );
  await page.keyboard.press("Enter");
  assert.equal(
    await page.evaluate(() => document.activeElement.tagName),
    "MAIN",
  );
  assert.match(page.url(), /#\/areas$/);

  // Links inside sentences are recognisable without colour, and stand apart.
  await go("living");
  await page.locator(".living > p a").nth(1).waitFor();
  const links = await page
    .locator(".living > p a")
    .evaluateAll((l) =>
      l.map((a) => [
        getComputedStyle(a).textDecorationLine,
        a.nextSibling?.textContent ?? "",
      ]),
    );
  assert.deepEqual(
    links.map((l) => l[0]),
    ["underline", "underline"],
  );
  assert.match(links[0][1], /·/);

  // What a chat app reads when the link is pasted.
  const meta = await page.evaluate(() =>
    Object.fromEntries(
      [...document.querySelectorAll("meta[property], meta[name]")].map((m) => [
        m.getAttribute("property") ?? m.name,
        m.content,
      ]),
    ),
  );
  for (const key of ["description", "og:title", "og:description", "og:url"])
    assert(meta[key]?.length > 5, key);
  assert.equal(meta["twitter:card"], "summary_large_image");
  const picture = new URL(meta["og:image"]);
  assert.equal(picture.protocol, "https:");
  const size = await page.evaluate(
    async (src) => {
      const image = new Image();
      image.src = src;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    },
    url + picture.pathname.split("/").pop(),
  );
  assert.deepEqual(size.map(String), [
    meta["og:image:width"],
    meta["og:image:height"],
  ]);
  assert.deepEqual(errors, []);
  console.log("Titles, way back, dates, skip link and link preview passed");
} finally {
  await browser.close();
  await server?.close();
}
