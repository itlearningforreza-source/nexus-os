import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111" });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 120)));
page.on("response", (r) => { if (r.url().includes("crm")) console.log("[resp]", r.status(), r.url()); });

await page.goto("/login");
await page.fill('input[type="email"]', "demo@example.com");
await page.fill('input[type="password"]', "demo123");
await page.click('button[type="submit"]');
await page.waitForURL("/dashboard");

await page.goto("/crm/contacts");
await page.waitForTimeout(2000);
console.log("URL:", page.url());
console.log("H1:", await page.locator("h1").allTextContents());
await browser.close();
