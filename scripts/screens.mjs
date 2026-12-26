/** Every screen worth looking at, as page or page+state. */
export const screens = [
  "",
  "compare",
  "areas",
  "data",
  "commute",
  "living",
  "recommend",
  "trends",
  "living+costs",
  "recommend+result",
];
/** Opens one screen with all sections unfolded and all data loaded. */
export async function show(page, url, screen) {
  // Street tiles are not needed to judge the interface.
  await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
  const [path, state] = screen.split("+");
  await page.goto(url + "#/" + path);
  await page.waitForSelector("#theme");
  await page.waitForLoadState("networkidle");
  if (state) {
    await page
      .getByRole("button", {
        name: state === "costs" ? "載入雙地範例" : "確認選址",
      })
      .click();
    await page.locator(state === "costs" ? ".costTry" : ".study").waitFor();
  }
  await page.evaluate(() =>
    document.querySelectorAll("details").forEach((d) => (d.open = true)),
  );
  await page.waitForLoadState("networkidle");
}
