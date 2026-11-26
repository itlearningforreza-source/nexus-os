import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111" });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 200)));
page.on("pageerror", (e) => console.log("[pageerror]", e.message));
page.on("requestfailed", (r) => console.log("[requestfailed]", r.url(), r.failure()?.errorText));
page.on("response", (r) => { if (r.url().includes("/api/office")) console.log("[resp]", r.url(), r.status()); });

await page.goto("/login");
await page.fill('input[type="email"]', "demo@example.com");
await page.fill('input[type="password"]', "demo123");
await page.click('button[type="submit"]');
await page.waitForURL("/dashboard");
console.log("LOGGED IN:", page.url());

await page.goto("/office/new?kind=writer");
console.log("URL:", page.url());
const ph = page.locator('input[placeholder="Untitled writer"]');
console.log("placeholder count:", await ph.count());
await ph.fill("Test Writer");
console.log("filled ok");
await page.click('button:has-text("Create")');
console.log("clicked Create; waiting for URL...");
try {
  await page.waitForURL(/\/office\/writer\//, { timeout: 8000 });
  console.log("NAVIGATED:", page.url());
} catch {
  console.log("NO NAVIGATION. URL:", page.url());
}
const body = await page.locator("body").innerText().catch(() => "");
console.log("BODY SNIPPET:", body.slice(0, 300).replace(/\n/g, " | "));
await browser.close();
