import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.env.BROWSER_CHANNEL ||
    (process.platform === "win32" ? "chrome" : undefined),
});
try {
  for (const width of [1280, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(30000);
    const el = (s) => page.locator(s);
    const capture = async (name, target) => {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "overflow " + width + " " + name,
      );
      if (process.env.CAPTURE === "1" && width === 375)
        await el(target)
          .first()
          .screenshot({ path: "docs/screenshots/" + name + ".png" });
    };
    await page.goto(url);
    await el(".mapbar>button").click();
    await page.getByLabel("機能熱力圖").check();
    await el(".key").filter({ hasText: "每格點數" }).waitFor();
    await page.keyboard.press("Escape");
    if (width < 760) await el(".quickPlaces button").nth(1).click();
    await page.goto(url + "#/compare");
    await el(".sensitivity summary").click();
    await el(".tradeOff").first().waitFor();
    await capture("trade-offs", ".comparison .card:has(.tradeOff)");
    await page.goto(url + "#/commute");
    await page.getByRole("button", { name: "雙人通勤選址" }).click();
    await page.getByLabel("目的地 第一人").selectOption({ index: 0 });
    await page.getByLabel("目的地 第二人").selectOption({ index: 1 });
    await el(".jointPin").first().waitFor();
    await el(".timeWindows summary").click();
    await el(".timeWindows button").nth(3).waitFor();
    await el(".tripBudget > summary").click();
    for (const [name, value] of Object.entries({
      第一人每月通勤天數: "10",
      第二人每月通勤天數: "20",
      家庭月收入: "80000",
      第一人單程費用: "10",
      第二人單程費用: "20",
    }))
      await page.getByLabel(name).fill(value);
    await el(".fareRow summary").first().click();
    for (const [name, value] of Object.entries({
      月租: "20000",
      押金: "40000",
      仲介費: "0",
      搬運費: "1000",
    }))
      await page.getByLabel("A · " + name).fill(value);
    const report = el(".homeReport").first();
    assert.match(await report.innerText(), /25\.0%.*61,000 元.*21,000 元/);
    assert.match(
      await report.innerText(),
      /可用月租 79,000 元.*首年支出 253,000 元/,
    );
    await capture("rental-plan", ".fareRow");
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => {
      window.print = () => {
        window.printed =
          document.querySelector(".homeReport").getBoundingClientRect().height >
          0;
      };
    });
    await el(".tripBudget button")
      .last()
      .evaluate((b) => b.click());
    assert(await page.evaluate(() => window.printed));
    assert(!(await report.isVisible()));
    if (width === 1280) {
      await page.evaluate(() => document.body.classList.add("printHomes"));
      assert(await report.isVisible());
      assert(await el(".reportRanks").isVisible());
      assert(await el(".costStrip").first().isVisible());
      assert(!(await el(".tripBudget input").first().isVisible()));
      const pdf = await page.pdf({ format: "A4" });
      assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
      assert(pdf.length > 10000);
      await page.evaluate(() => document.body.classList.remove("printHomes"));
    }
    await page.emulateMedia({ media: "screen" });
    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
