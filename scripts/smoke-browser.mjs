import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "http://127.0.0.1:18753";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.setDefaultTimeout(9000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && /hydration|Minified React error/i.test(msg.text()))
      errors.push(msg.text());
  });
  await page.route("**/*", (route) =>
    route
      .request()
      .url()
      .startsWith(origin + "/")
      ? route.continue()
      : route.abort(),
  );
  await page.goto(origin);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
  await page.getByText("Demo · Sample data", { exact: true }).first().waitFor();
  await page
    .getByRole("link", { name: "Cuyo" })
    .or(page.getByRole("link", { name: "Pampeana" }))
    .first()
    .waitFor();
  console.log(
    "Landing page",
    await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      transferBytes: performance
        .getEntriesByType("resource")
        .reduce((total, e) => total + e.transferSize, 0),
      readyMs: Math.round(performance.now()),
    })),
  );
  await page.getByRole("radio", { name: "Experimental forecast" }).click();
  await page
    .getByRole("link", { name: /Dengue/ })
    .first()
    .click();
  await page.waitForURL(/predictions.*disease=dengue/);
  await page.getByText("Composite outbreak risk", { exact: true }).first().waitFor();
  await page.goto(origin + "/map?region=Patagonia%20Norte&disease=dengue");
  await page.getByRole("heading", { name: "Dengue map" }).waitFor();
  await page.getByText("Patagonia Norte", { exact: true }).first().waitFor();
  await page.goto(origin + "/dashboard?disease=dengue");
  await page.getByRole("button", { name: "Total cases" }).waitFor();
  const filter = page.getByRole("button", { name: /Pathogen filter/ });
  await filter.focus();
  await page.keyboard.press("Enter");
  await page.getByText("All pathogens", { exact: true }).filter({ visible: true }).first().click();
  await page.waitForURL(origin + "/dashboard");
  await page.goBack();
  await page.getByRole("heading", { name: /Dengue Fever Surveillance/ }).waitFor();
  await page.reload();
  await page.getByRole("heading", { name: /Dengue Fever Surveillance/ }).waitFor();
  await page.goto(origin + "/login");
  await page.getByText("Demo workspace").waitFor();
  assert.equal(await page.locator("input").count(), 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
