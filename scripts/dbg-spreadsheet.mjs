import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111", storageState: "e2e/auth.state.json" });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 150)));
page.on("response", async (r) => { if (r.url().includes("/api/office") && r.request().method() === "POST") console.log("[resp]", r.status(), (await r.text()).slice(0, 150)); });
page.on("requestfailed", (r) => console.log("[requestfailed]", r.url(), r.failure()?.errorText));

await page.goto("/office/new?kind=spreadsheet");
console.log("URL:", page.url());
const ph = page.locator('input[placeholder="Untitled spreadsheet"]');
console.log("placeholder count:", await ph.count());
await ph.fill("Test Spreadsheet");
console.log("filled name");
await page.click('button[type="submit"]');
console.log("clicked submit");
await page.waitForTimeout(5000);
console.log("URL after:", page.url());
const body = await page.evaluate(() => document.body.innerText).catch(() => "");
console.log("BODY:", JSON.stringify(body.slice(0, 300).replace(/\n/g, " | ")));
await browser.close();
