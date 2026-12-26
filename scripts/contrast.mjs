import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

// Runs the full accessibility rules on every page in both themes, then text contrast with controls hovered.
const server = process.argv[2]
  ? null
  : await preview({
      base: "/CityScope/",
      preview: { host: "127.0.0.1", port: 0 },
    });
const url =
  process.argv[2] ??
  "http://127.0.0.1:" + server.httpServer.address().port + "/CityScope/";
const axe = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const browser = await chromium.launch({
  channel:
    process.platform === "win32" ? "chrome" : process.env.BROWSER_CHANNEL,
});
const routes = [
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
const problems = new Map();
async function scan(page, label, runOnly) {
  const found = await page.evaluate(async (runOnly) => {
    const result = await axe.run(document, runOnly ? { runOnly } : {});
    return result.violations.flatMap((v) =>
      v.nodes.map((n) => [
        v.id + " " + n.target.join(" "),
        n.any[0]?.message ?? v.help,
      ]),
    );
  }, runOnly);
  for (const [target, message] of found) {
    const key = target + " · " + message;
    problems.set(key, [...(problems.get(key) ?? []), label]);
  }
}
async function hoverAll(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root } = await cdp.send("DOM.getDocument");
  const { nodeIds } = await cdp.send("DOM.querySelectorAll", {
    nodeId: root.nodeId,
    selector: "button, a, summary",
  });
  for (const nodeId of nodeIds)
    await cdp.send("CSS.forcePseudoState", {
      nodeId,
      forcedPseudoClasses: ["hover"],
    });
}
async function check(route, colorScheme, width) {
  const context = await browser.newContext({
    colorScheme,
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  try {
    const page = await context.newPage();
    // Street tiles are not needed to judge the interface colours.
    await page.route(/tile\.openstreetmap\.org/, (r) => r.abort());
    const [path, state] = route.split("+");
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
    await page.addStyleTag({ content: "*{transition:none!important}" });
    await page.evaluate(() =>
      document.querySelectorAll("details").forEach((d) => (d.open = true)),
    );
    await page.waitForLoadState("networkidle");
    await page.addScriptTag({ path: axe });
    const label = [route || "home", colorScheme, width].join("/");
    await scan(page, label);
    await hoverAll(page);
    await scan(page, label + "/hover", ["color-contrast"]);
  } finally {
    await context.close();
  }
}
try {
  const jobs = routes.flatMap((route) =>
    ["light", "dark"].flatMap((scheme) =>
      [390, 1280].map((width) => [route, scheme, width]),
    ),
  );
  const total = jobs.length;
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (jobs.length) await check(...jobs.shift());
    }),
  );
  for (const [key, where] of problems)
    console.log(key, "\n   ", where.join(", "));
  assert.equal(problems.size, 0, "Accessibility problems: " + problems.size);
  console.log(
    "Accessibility and contrast passed on",
    total,
    "page, theme and width combinations",
  );
} finally {
  await browser.close();
  await server?.close();
}
