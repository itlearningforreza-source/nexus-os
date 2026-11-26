import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111", storageState: "e2e/auth.state.json" });
page.on("response", async (r) => { if (r.url().includes("/api/office") && r.request().method() === "PATCH") console.log("[PATCH]", r.status(), r.request().url()); });

// 1. Spreadsheet save flow
await page.goto("/office/new?kind=spreadsheet");
await page.fill('input[placeholder="Untitled spreadsheet"]', "Test Spreadsheet");
await page.click('button[type="submit"]');
await page.waitForURL(/\/office\/spreadsheet\//);
console.log("on spreadsheet page");
await page.waitForSelector('input[aria-label="Spreadsheet title"]', { timeout: 10000 });
await page.fill('input[aria-label="Spreadsheet title"]', "Test Spreadsheet");
const saveButtons = await page.locator('button:has-text("Save")').count();
console.log("save buttons:", saveButtons);
await page.click('button:has-text("Save")').catch((e) => console.log("save click:", e.message.slice(0, 100)));
await page.waitForTimeout(3000);

// 2. CRM contact create toast
await page.goto("/crm/contacts");
await page.click('button:has-text("New Contact")');
await page.locator('div:has(label:has-text("First name")) > input').fill("John");
await page.locator('div:has(label:has-text("Last name")) > input').fill("Doe");
await page.locator('div:has(label:has-text("Email")) > input').fill("john.doe@example.com");
await page.locator('div:has(label:has-text("Phone")) > input').fill("+1 555 123 4567");
await page.locator('div:has(label:has-text("Title")) > input').fill("CEO");
await page.click('button:has-text("Create contact")');
await page.waitForTimeout(3000);
console.log("toast visible:", await page.locator(".toast").count(), await page.locator("div.fixed").count());
const body = await page.evaluate(() => document.body.innerText).catch(() => "");
console.log("HAS 'Contact created':", body.includes("Contact created"), "| HAS 'Failed to create':", body.includes("Failed to create"), "| HAS 'John Doe':", body.includes("John Doe"));
await browser.close();
