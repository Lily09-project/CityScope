import { chromium, firefox } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = process.argv[2]
  ? null
  : await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url =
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
  const p = await browser.newPage({ viewport: { width: 375, height: 844 } });
  p.setDefaultTimeout(19000);
  const path = "**/TCMSV_allavailable.xml";
  const requests = [];
  p.on("request", (r) => {
    if (r.url().includes("allavailable.xml"))
      requests.push([r.url(), r.headers().referer]);
  });
  await p.goto(url + "#/living");
  const box = p.locator(".parking");
  await box.getByText(/容量/).first().waitFor();
  const button = box.getByRole("button");
  const status = box.getByRole("status");
  assert.equal(requests.length, 0);
  if (process.env.CHECK_LIVE) {
    await button.click();
    await status.filter({ hasText: /更新於|無法取得/ }).waitFor();
    console.log(
      await status.innerText(),
      (await box.innerText()).slice(0, 185),
    );
    assert.match(await status.innerText(), /更新於/);
  }
  await p.route(path, (r) =>
    r.fulfill({
      contentType: "application/xml",
      headers: { "Access-Control-Allow-Origin": "*" },
      body: "<DATA><UPDATETIME>Thu Dec 24 01:20:00 CST 2020</UPDATETIME><PARK><ID>TPE0001</ID><AVAILABLECAR>0</AVAILABLECAR></PARK></DATA>",
    }),
  );
  await button.click();
  await status.filter({ hasText: /過期/ }).waitFor();
  assert.doesNotMatch(await box.innerText(), /剩餘 \d+/);
  assert(
    requests.length > 0 &&
      requests.every(
        ([u, ref]) =>
          !ref &&
          u ===
            "https://tcgbusfs.blob.core.windows.net/blobtcmsv/TCMSV_allavailable.xml",
      ),
  );
  console.log("parking on demand, stale response, private location passed");
} finally {
  await browser.close();
  await server?.close();
}
