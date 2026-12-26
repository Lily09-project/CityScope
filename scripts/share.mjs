import { chromium } from "playwright";
import { preview } from "vite";
import { readFileSync } from "node:fs";

// Draws the picture shown when a link to the site is pasted into a chat. Run after a build.
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  const site = "http://127.0.0.1:" + server.httpServer.address().port + "/";
  const page = await browser.newPage({
    viewport: { width: 1100, height: 1000 },
    colorScheme: "light",
    deviceScaleFactor: 2,
  });
  await page.goto(site + "#/trends");
  await page.locator(".tr-stats").waitFor();
  await page.waitForTimeout(1500);
  // Only the district map and the price trend, without the city buttons above them.
  const box = await page.locator(".tr-grid").boundingBox();
  const shot = await page.screenshot({
    fullPage: true,
    clip: { x: box.x, y: box.y, width: 860, height: box.height },
  });
  const icon = readFileSync("public/favicon.svg", "utf8");
  await page.setViewportSize({ width: 1200, height: 630 });
  await page.setContent(`<!doctype html><style>
    * { box-sizing: border-box; margin: 0 }
    body { width: 1200px; height: 630px; overflow: hidden; position: relative;
      font-family: "Microsoft JhengHei", "Noto Sans TC", sans-serif;
      background: #f1f6fb; color: #10283f }
    .words { position: absolute; left: 64px; top: 92px; width: 440px }
    .words svg { width: 84px; height: 84px }
    h1 { font-size: 72px; line-height: 1.1; margin: 22px 0 14px; letter-spacing: -1px }
    h2 { font-size: 33px; line-height: 1.4; font-weight: 700 }
    p { font-size: 25px; line-height: 1.65; margin-top: 22px; color: #40586e }
    img { position: absolute; left: 548px; top: 64px; width: 760px; border-radius: 18px;
      box-shadow: 0 18px 50px #0b253b38 }
  </style>
  <div class="words">${icon}<h1>CityScope</h1><h2>台灣居住環境評估平台</h2><p>比較生活圈、通勤與居住成本，<br>看懂全臺各區行情變化。</p></div>
  <img src="data:image/png;base64,${shot.toString("base64")}">`);
  await page.evaluate(() => document.fonts.ready);
  const small = await browser.newPage({
    viewport: { width: 1200, height: 630 },
  });
  const full = await page.screenshot();
  await small.setContent(
    `<style>body{margin:0}img{width:1200px;display:block}</style><img src="data:image/png;base64,${full.toString("base64")}">`,
  );
  await small.screenshot({
    path: "public/share.jpg",
    type: "jpeg",
    quality: 86,
  });
} finally {
  await browser.close();
  await server.close();
}
