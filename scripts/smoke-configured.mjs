import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const origin = process.argv[2] ?? "http://127.0.0.1:18753";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (/hydration|Minified React error/i.test(msg.text())) errors.push(msg.text());
  });
  const requests = new Set();
  await page.route("**/*", async (route) => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    if (url.hostname !== "example.supabase.co" || !url.pathname.startsWith("/rest/v1/"))
      return route.abort();
    requests.add(url.pathname.split("/").pop());
    return route.fulfill({
      json: [],
      headers: {
        "access-control-allow-origin": "*",
        "access-control-expose-headers": "content-range",
        "content-range": "*/0",
      },
    });
  });
  await page.routeWebSocket("**/*", (ws) => ws.close());
  await page.goto(origin);
  await page.getByRole("heading", { name: "Corridor snapshot" }).waitFor();
  await page.getByRole("radio", { name: "Experimental forecast" }).click();
  await page.getByText("Current forecast inputs unavailable.").waitFor();
  assert(requests.has("market_daily_bars"));
  await page.goto(origin + "/predictions");
  await page.getByText("Current inputs are incomplete or out of date.").waitFor();
  assert.equal(await page.getByText("Export CSV").count(), 0);
  await page.goto(origin + "/login");
  await page.getByText(/Access is by invitation/).waitFor();
  assert.equal(await page.getByText("Request access").count(), 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
