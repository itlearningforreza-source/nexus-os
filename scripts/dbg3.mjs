import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111", storageState: "e2e/auth.state.json" });
page.on("response", async (r) => { if (r.url().includes("/api/office") && r.request().method() === "PATCH") console.log("[PATCH]", r.status(), r.request().url()); });

// 1. CRM contact create — check toast + duplicates
await page.goto("/crm/contacts");
await page.click('button:has-text("New Contact")');
const suffix = Date.now().toString().slice(-6);
await page.locator('div:has(label:has-text("First name")) > input').fill("John");
await page.locator('div:has(label:has-text("Last name")) > input').fill("Doe");
await page.locator('div:has(label:has-text("Email")) > input').fill(`e2e-jane-${suffix}@example.com`);
await page.locator('div:has(label:has-text("Phone")) > input').fill("+1 555 123 4567");
await page.locator('div:has(label:has-text("Title")) > input').fill("CEO");
await page.click('button:has-text("Create contact")');
await page.waitForTimeout(3000);
const toastText = await page.locator("div.fixed").first().innerText().catch(() => "n/a");
console.log("1. toast text:", JSON.stringify(toastText.slice(0, 80)));
const contactName = await page.locator("text=John Doe").count();
console.log("1. 'John Doe' count:", contactName);

// 2. Office export flow
await page.goto("/office/new?kind=writer");
await page.fill('input[placeholder="Untitled writer"]', `Export Debug ${suffix}`);
await page.click('button[type="submit"]');
await page.waitForURL(/\/office\/writer\//, { timeout: 8000 });
console.log("2. writer page:", page.url());
await page.waitForSelector('input[aria-label="Document title"]', { timeout: 8000 });
await page.fill('input[aria-label="Document title"]', `Export Debug ${suffix}`);
await page.waitForTimeout(2000);
const id = page.url().split("/office/writer/")[1];
console.log("2. doc id:", id);
const result = await page.evaluate(async (docId) => {
  const r = await fetch(`/api/office/export?id=${docId}&format=markdown`, { method: "GET" }).catch(async (e) => ({ ok: false, body: { error: String(e) } }));
  const hasPost = true;
  return { ok: r.ok, body: await r.json().catch(() => null), hasPost };
}, id);
console.log("2. export result:", JSON.stringify(result).slice(0, 200));
await browser.close();
