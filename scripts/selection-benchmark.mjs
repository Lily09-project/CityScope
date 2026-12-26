import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  build: { outDir: process.env.SELECT_DIST || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "chrome" : undefined),
});
const url =
  "http://127.0.0.1:" + server.httpServer.address().port + "/#/recommend";
const stats = (xs) => {
  xs.sort((a, b) => a - b);
  return [50, 95].map((p) => xs[Math.ceil((xs.length * p) / 100) - 1]);
};
try {
  console.log(browser.version());
  for (let round = 1; round <= 3; round++) {
    const cold = { 100: [], 1000: [] },
      warm = { 100: [], 1000: [] },
      cancel = [];
    const context = await browser.newContext();
    const p = await context.newPage();
    const session = await context.newCDPSession(p);
    await session.send("Network.enable");
    const ready = async () => {
      await p.goto("about:blank");
      await session.send("Network.clearBrowserCache");
      await p.goto(url);
      await p.waitForSelector(".recGo");
    };
    async function run(size, cancelling = false) {
      await p.getByLabel("掃描範圍").selectOption(String(size));
      return p.evaluate(
        async ({ size, cancelling }) => {
          const go = () => document.querySelector(".recGo");
          const frame = () => new Promise(requestAnimationFrame);
          const start = performance.now();
          go().click();
          await Promise.resolve();
          if (cancelling) {
            if (!go().textContent.includes("取消")) throw Error("未開始計算");
            go().click();
          }
          while (
            !go().textContent.includes("確認") ||
            (!cancelling &&
              document.querySelectorAll(".recGrid rect").length !== size)
          ) {
            if (performance.now() - start > 20000) throw Error("選址逾時");
            await frame();
          }
          await frame();
          await frame();
          return Math.round(performance.now() - start);
        },
        { size, cancelling },
      );
    }
    for (const size of [100, 1000]) {
      for (let i = 0; i < 20; i++) {
        await ready();
        cold[size].push(await run(size));
      }
    }
    for (let i = 0; i < 20; i++) {
      warm[100].push(await run(100));
      cancel.push(await run(1000, true));
      assert.equal(await p.locator(".recGrid rect").count(), 100);
      warm[1000].push(await run(1000));
    }
    console.log(
      JSON.stringify({
        round,
        cold100: stats(cold[100]),
        cold1000: stats(cold[1000]),
        warm100: stats(warm[100]),
        warm1000: stats(warm[1000]),
        cancel: stats(cancel),
      }),
    );
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
