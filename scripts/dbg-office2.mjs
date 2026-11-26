import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111" });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 200)));
page.on("requestfailed", (r) => console.log("[requestfailed]", r.url(), r.failure()?.errorText));
page.on("response", async (r) => { if (r.url().includes("/api/office")) console.log("[resp]", r.url(), r.status(), await r.text().catch(() => "")); });

await page.goto("/login");
await page.fill('input[type="email"]', "demo@example.com");
await page.fill('input[type="password"]', "demo123");
await page.click('button[type="submit"]');
await page.waitForURL("/dashboard");

await page.goto("/office/new?kind=writer");
const buttons = await page.locator("button").allTextContents();
console.log("BUTTONS:", JSON.stringify(buttons));
const forms = await page.locator("form").count();
console.log("FORM COUNT:", forms);
await page.locator('input[placeholder="Untitled writer"]').fill("Test Writer");
console.log("filled");
await page.locator('button:has-text("Create")').click({ timeout: 5000 });
console.log("clicked");
await page.waitForTimeout(4000);
console.log("URL NOW:", page.url());
const allText = await page.evaluate(() => document.body.innerText);
console.log("BODY:", JSON.stringify(allText.slice(0, 400)));
await browser.close();
