import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111", storageState: "e2e/auth.state.json" });
page.on("console", (m) => console.log("[console]", m.type(), m.text().slice(0, 150)));
page.on("response", async (r) => { if (r.url().includes("/api/crm/contacts")) console.log("[resp]", r.status(), (await r.text()).slice(0, 200)); });

await page.goto("/crm/contacts");
await page.click("button:has-text('New Contact')");
await page.locator('div:has(label:has-text("First name")) > input').fill("John");
await page.locator('div:has(label:has-text("Last name")) > input').fill("Doe");
await page.locator('div:has(label:has-text("Email")) > input').fill("john.doe@example.com");
await page.locator('div:has(label:has-text("Phone")) > input').fill("+1 555 123 4567");
await page.locator('div:has(label:has-text("Title")) > input').fill("CEO");
await page.click("button:has-text('Create contact')");
await page.waitForTimeout(4000);
console.log("URL:", page.url());
const body = await page.evaluate(() => document.body.innerText);
console.log("BODY:", JSON.stringify(body.slice(0, 500)));
await browser.close();
