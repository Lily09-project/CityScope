import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";

const outDir = process.argv[2] || "dist";
const largest = Math.max(
  ...readdirSync(outDir + "/assets")
    .filter((x) => x.endsWith(".js"))
    .map((x) => statSync(outDir + "/assets/" + x).size),
);
console.log({ outDir, largest });
const server = await preview({
  build: { outDir },
  preview: { host: "127.0.0.1", port: 0, open: false },
});
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  for (const [hash, ready] of [
    ["/compare", ".score"],
    ["/data", ".docs"],
    ["/", ".map"],
  ]) {
    for (let n = 0; n < 3; n++) {
      const page = await browser.newPage({
        viewport: { width: 1440, height: 900 },
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      await page.route("https://tile.openstreetmap.org/**", (r) => r.abort());
      await page.goto(
        "http://127.0.0.1:" + server.httpServer.address().port + "/#" + hash,
      );
      await page.locator(ready).first().waitFor({ timeout: 8000 });
      const data = await page.evaluate(async () => {
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const res = [
          ...performance.getEntriesByType("navigation"),
          ...performance.getEntriesByType("resource"),
        ].filter((e) => new URL(e.name).origin === location.origin);
        return {
          ms: Math.round(performance.now()),
          bytes: res.reduce((sum, e) => sum + e.encodedBodySize, 0),
          map: res.some((e) => /\/Map-[^/]+\.js/.test(e.name)),
        };
      });
      console.log(hash, data);
      if (!process.argv[2]) {
        assert.equal(data.map, hash === "/");
        if (hash !== "/") {
          await page.locator(".back").click();
          await page.locator(".map").waitFor();
          await page.goBack();
          await page.locator(ready).first().waitFor();
        }
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
  }
  if (!process.argv[2]) assert(largest < 500000);
} finally {
  await browser.close();
  await server.close();
}
