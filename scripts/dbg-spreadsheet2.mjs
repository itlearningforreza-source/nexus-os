import { chromium } from "playwright";

const browser = await chromium.launch();
const page = await browser.newPage({ baseURL: "http://localhost:3111", storageState: "e2e/auth.state.json" });
page.on("response", async (r) => { if (r.url().includes("/api/office") && r.request().method() === "PATCH") console.log("[PATCH]", r.status(), r.request().url()); });
page.on("console", (m) => { if (m.type() === "error") console.log("[console]", m.text().slice(0, 120)); });

await page.goto("/office/new?kind=spreadsheet");
await page.fill('input[placeholder="Untitled spreadsheet"]', "Test Spreadsheet");
await page.click("button[type='submit']");
await page.waitForURL(/\/office\/spreadsheet\//, { timeout: 8000 });
console.log("spreadsheet page:", page.url());
await page.waitForSelector('input[aria-label="Spreadsheet title"]', { timeout: 8000 });
console.log("title input visible");
await page.fill('input[aria-label="Spreadsheet title"]', "Test Spreadsheet");
console.log("title filled");
await page.waitForTimeout(2500);
console.log("done waiting");
await browser.close();
