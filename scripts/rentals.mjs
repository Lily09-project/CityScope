import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";
import { createRequire } from "node:module";
const server = await preview({ preview: { host: "127.0.0.1", port: 0 } });
const url = "http://127.0.0.1:" + server.httpServer.address().port + "/";
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
try {
  for (const width of [1280, 375, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      colorScheme: width === 320 ? "dark" : "light",
    });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const el = (s) => page.locator(s),
      click = async (s) => el(s).first().click();
    async function check(name, selector) {
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " overflow " + width,
      );
      await page.addScriptTag({
        path: createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
      });
      const issues = await page.evaluate(async () =>
        (await axe.run()).violations.map((x) => [
          x.id,
          x.nodes.slice(0, 2).map((n) => n.target),
        ]),
      );
      if (issues.length) errors.push([name, ...issues]);
      if (process.env.CAPTURE === "1" && width === 1280) {
        await el(selector)
          .first()
          .evaluate((node) => node.scrollIntoView({ block: "center" }));
        await el(selector)
          .first()
          .screenshot({ path: "docs/screenshots/" + name + ".png" });
      }
    }
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    await page.goto(url);
    if (width < 760) {
      await el(".thumbNav").waitFor();
      const reachable = await el(".thumbNav button").evaluateAll((buttons) =>
        buttons.map((button) => {
          const box = button.getBoundingClientRect();
          return (
            box.height >= 44 &&
            box.bottom <= innerHeight &&
            document.elementFromPoint(
              box.left + box.width / 2,
              box.top + box.height / 2,
            ) === button
          );
        }),
      );
      assert.deepEqual(reachable, [true, true, true, true]);
    }

    await click("#ruler");
    const map = await el(".map").boundingBox();
    for (const r of [0.28, 0.72])
      await page.mouse.click(map.x + map.width * r, map.y + map.height * 0.42);
    assert.match(await el(".boxSearch").innerText(), /直線/);
    await click("#ruler");
    await click(".mapbar button");
    await el("#walkArea").selectOption("15");
    await el("#walkResult")
      .filter({ hasText: /分鐘內/ })
      .waitFor();
    await page.keyboard.press("Escape");
    if (width < 760) await click(".thumbNav button:nth-child(3)");
    else await click("#rentals summary");
    await click(".saveRental");
    assert.match(await el(".rentals [role=status]").innerText(), /名稱/);
    const fill = async (name, rent) => {
      for (const [i, v] of [name, rent, "12.5", "20", "1000"].entries())
        await el(".rentals fieldset input").nth(i).fill(v);
      await el(".rentals fieldset select").selectOption("4");
      await el(".rentals fieldset input[type=checkbox]").first().check();
      await el(".rentals textarea").first().fill("採光好");
    };
    await fill("春日公寓", "15000");
    await el(".rentals input[type=file]").setInputFiles(
      "docs/screenshots/decision.png",
    );
    await el(".rentals fieldset img").waitFor();
    await click(".saveRental");
    await fill("河畔雅房", "18000");
    await click(".saveRental");
    await page.reload();
    await click(".rentals summary");
    await el(".rentalReport article img").waitFor();
    await el(".rentalReport input").first().fill("18000");
    await el(".rentalReport input").last().fill("5000");
    assert.match(
      await el(".rentalReport article").first().innerText(),
      /-19000/,
    );
    assert.equal(await el(".rentalReport article").count(), 2);
    await click(".rentalPair summary");
    assert.equal(await el(".rentalPair tbody tr").count(), 10);
    assert.match(await el(".rentalPair").innerText(), /\+36,000/);
    await click(".rentalPair button");
    assert.match(await el(".rentalPair").innerText(), /-36,000/);
    await click(".rentalPair input");
    assert.equal(await el(".rentalPair tbody tr").count(), 5);
    assert.match(await el(".movePlan").innerText(), /2 個月/);
    await el(".movePlan input").first().fill("0");
    assert.match(await el(".movePlan").innerText(), /0 小時 0 分/);
    await el(".movePlan input").first().fill("22");
    const stay = el(".stayPlan input");
    await stay.press("Home");
    assert.match(
      await el(".stayPlan").innerText(),
      /多付 2,000 元。超出所選期間/,
    );
    await stay.fill("12");
    const fee = el(".movePlan input").nth(1);
    await fee.fill("");
    assert.equal(await el(".stayPlan svg").count(), 0);
    assert.equal(await el(".stayLimits").count(), 0);
    await fee.fill("5000");
    assert.match(
      await el(".stayPlan").innerText(),
      /228,000 元.*197,000 元.*省下 31,000 元.*第 2 個月/,
    );
    const plot = await el(".stayPlan svg").boundingBox();
    assert(plot.width > 140 && plot.height > plot.width * 0.45);
    assert.match(
      await el(".stayLimits").innerText(),
      /17,583 元[\s\S]*36,000 元/,
    );
    const pending = page.waitForEvent("download");
    await click(".stayLimits a");
    const file = await pending;
    assert.equal(file.suggestedFilename(), "CityScope-12-months.csv");
    const csv = await readFile(await file.path(), "utf8");
    assert.doesNotMatch(csv, /河畔雅房|春日公寓|採光好/);
    const lines = csv.split("\r\n");
    assert.equal(lines.length, 14);
    assert.equal(lines[1], "0,0,5000,-5000");
    assert.equal(lines.at(-1), "12,228000,197000,31000");
    await check("stay-plan", ".stayPlan");
    const offer = el(".offerPlan input");
    await offer.fill("0");
    assert.match(await el(".offerPlan").innerText(), /正整數/);
    await offer.fill("14000");
    assert.equal(
      await el(".stayLimits a").getAttribute("href"),
      "data:text/csv;charset=utf-8," + encodeURIComponent(csv),
    );
    await fee.fill("");
    assert.match(await el(".offerPlan").innerText(), /填寫搬家費/);
    await fee.fill("5000");
    assert.match(
      await el(".offerPlan").innerText(),
      /185,000 元.*少付 12,000 元.*少付 43,000 元/,
    );
    await stay.fill("1");
    assert.match(await el(".offerPlan").innerText(), /多付 1,000 元/);
    await stay.fill("12");
    await check("rent-offer", ".offerPlan");
    const target = el(".goalPlan input");
    await target.fill("0");
    assert.match(await el(".goalPlan").innerText(), /原月租已達標/);
    assert.equal(await el(".goalPlan button").count(), 0);
    await target.fill("50000");
    assert.match(await el(".goalPlan").innerText(), /13,416 元.*1,584 元/);
    assert.match(await el(".offerPlan").innerText(), /還差 7,000 元/);
    await check("rent-goal", ".goalPlan");
    await click(".goalPlan button");
    assert.equal(await offer.inputValue(), "13416");
    assert.match(await el(".offerPlan").innerText(), /50,008 元.*已達節省目標/);
    await stay.fill("1");
    assert.match(await el(".goalPlan").innerText(), /免租也無法達標/);
    assert.equal(await el(".goalPlan button").count(), 0);
    await stay.fill("12");
    await offer.fill("14000");
    await click(".leaseOptions summary");
    assert.match(await el(".leaseOptions p").innerText(), /第 14 個月首次達標/);
    await click(".leaseOptions > button");
    assert.equal(await stay.inputValue(), "14");
    assert.match(await el(".offerPlan").innerText(), /已達節省目標/);
    await click(".leaseOptions div button");
    assert.equal(await stay.inputValue(), "6");
    assert.match(
      await el(".leaseOptions button").first().innerText(),
      /19,000 元/,
    );
    await offer.fill("");
    assert.match(await el(".leaseOptions p").innerText(), /第 19 個月首次達標/);
    await offer.fill("14000");
    await el(".leaseOptions div button").nth(1).click();
    assert.equal(await stay.inputValue(), "12");
    await check("lease-options", ".leaseOptions");
    assert.match(
      await el(".leaseOptions").innerText(),
      /還差 7,000 元[\s\S]*超出 41,000 元/,
    );
    const termsDownload = page.waitForEvent("download");
    await click(".leaseOptions a");
    const termsFile = await termsDownload;
    assert.equal(termsFile.suggestedFilename(), "CityScope-lease-options.csv");
    const termText = await readFile(await termsFile.path(), "utf8");
    assert.doesNotMatch(termText, /河畔雅房|春日公寓|採光好/);
    assert.equal(termText.split("\r\n").length, 5);
    assert.equal(
      termText.split("\r\n")[2],
      "12,議價月租,14000,5000,43000,50000,-7000,14",
    );
    await target.fill("43000");
    assert.match(await el(".leaseOptions").innerText(), /剛好達標/);
    await target.fill("50000");
    await page.evaluate(() => {
      window.print = () => {};
    });
    await click(".movePlan > button");
    await page.emulateMedia({ media: "print" });
    assert.equal(await el(".pairSheet tbody tr").count(), 10);
    assert(await el(".pairSheet").isVisible());
    assert(!(await el(".rentals").isVisible()));
    const report = await el(".pairSheet").innerText();
    assert.match(report, /省下 31,000 元/);
    assert.match(
      report,
      /租期比較.*議價月租.*第 14 個月首次達標[\s\S]*36 個月少付 139,000 元/,
    );
    assert.match(report, /議價試算.*185,000 元.*43,000 元/);
    assert.match(report, /河畔雅房/);
    assert.match(report, /春日公寓/);
    assert.doesNotMatch(report, /採光好/);
    assert.equal(await el(".pairSheet img").count(), 0);
    const pdf = await page.pdf({ format: "A4" });
    assert.equal(pdf.subarray(0, 4).toString(), "%PDF");
    assert.equal(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length, 1);
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await page.emulateMedia({ media: "screen" });
    assert(!(await el(".pairSheet").isVisible()));
    await click(".rentalPair button");
    assert.equal(await offer.inputValue(), "");
    assert.equal(await target.inputValue(), "");
    await click(".rentalPair button");
    assert.equal(await offer.getAttribute("placeholder"), "15000");
    await click(".rentalPair summary");
    await click(".rentalReport article button:nth-child(2)");
    await click(".rentals fieldset div button");
    await click(".saveRental");
    assert.equal(await el(".rentalReport img").count(), 0);
    await check("rentals", ".rentalReport article");
    await click(".rentalReport article button:first-child");
    assert(!decodeURIComponent(page.url()).includes("春日公寓"));
    page.once("dialog", (d) => d.accept());
    await click(".rentalReport article button:last-child");
    assert.equal(await el(".rentalReport article").count(), 1);
    assert.equal(await el(".rentalPair").count(), 0);

    assert.deepEqual(errors, []);
    console.log(width, "passed");
    await page.close();
  }
} finally {
  await browser.close();
  await server.close();
}
