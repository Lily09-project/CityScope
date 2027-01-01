/** Every screen worth looking at, as page or page+state. */
export const screens = [
  "",
  "compare",
  "areas",
  "data",
  "commute",
  "commute+pair",
  "living",
  "recommend",
  "trends",
  "living+costs",
  "recommend+result",
  "trends+empty",
];
/** Opens one screen with all sections unfolded and all data loaded. */
export async function show(page, url, screen) {
  // Street tiles are not needed to judge the interface.
  await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  const [path, state] = screen.split("+");
  await page.goto(url + "#/" + path);
  await page.waitForSelector("#theme");
  await page.waitForLoadState("networkidle");
  if (state === "pair") {
    await page.getByRole("button", { name: "雙人通勤選址" }).click();
    await page.getByLabel("第一人上限分鐘").fill("1");
    await page.getByLabel("第二人上限分鐘").fill("1");
    await page.locator(".limitHint").waitFor();
  } else if (state === "empty") {
    // A kind of home that is hardly ever sold in this district.
    await page.getByLabel("交易類別").selectOption("買賣");
    await page.getByLabel("住宅類型").selectOption("透天厝");
    await page.locator(".tr-empty").waitFor();
  } else if (state) {
    await page
      .getByRole("button", {
        name: state === "costs" ? "載入雙地範例" : "確認選址",
      })
      .click();
    await page.locator(state === "costs" ? ".costTry" : ".study").waitFor();
  }
  // A picture of the whole page would otherwise miss what is not laid out yet.
  await page.addStyleTag({
    content: "*{content-visibility:visible!important}",
  });
  await page.evaluate(() =>
    document.querySelectorAll("details").forEach((d) => (d.open = true)),
  );
  await page.waitForLoadState("networkidle");
}
