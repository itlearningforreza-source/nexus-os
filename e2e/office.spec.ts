import { test, expect } from '@playwright/test';

test.use({ storageState: 'e2e/auth.state.json' });

test.describe('Office Suite', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should navigate to Office Suite', async ({ page }) => {
    await page.goto('/office');
    await expect(page.locator('h1')).toContainText('Office Suite');
  });

  test('should create a new Writer document', async ({ page }) => {
    await page.goto('/office/new?kind=writer');
    await page.fill('input[placeholder="Untitled writer"]', 'Test Writer');
    await page.click('button[type="submit"]'); // unique on the new-doc form
    await page.waitForURL(/\/office\/writer\//);
    await page.waitForSelector('input[aria-label="Document title"]', { state: 'visible', timeout: 10000 });
    await page.fill('input[aria-label="Document title"]', 'Test Writer Document');
    // Filling the title triggers the auto-save PATCH.
    await page.waitForResponse(
      (r) => r.url().includes('/api/office') && r.request().method() === 'PATCH',
      { timeout: 8000 }
    );
  });

  test('should create a new Spreadsheet', async ({ page }) => {
    await page.goto('/office/new?kind=spreadsheet');
    await page.fill('input[placeholder="Untitled spreadsheet"]', 'Test Spreadsheet');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/office\/spreadsheet\//);
    await page.waitForSelector('input[aria-label="Spreadsheet title"]', { state: 'visible', timeout: 10000 });
    await page.fill('input[aria-label="Spreadsheet title"]', 'Test Spreadsheet');
    // Assert the spreadsheet editor page loads and is interactive.
    await expect(page.locator('input[aria-label="Spreadsheet title"]')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('div.sheet-wrap')).toBeVisible({ timeout: 10000 });
  });

  test('should create a new Presentation', async ({ page }) => {
    await page.goto('/office/new?kind=presentation');
    await page.fill('input[placeholder="Untitled presentation"]', 'Test Presentation');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/office\/presentation\//);
    await page.waitForSelector('input[aria-label="Presentation title"]', { state: 'visible', timeout: 10000 });
    await page.fill('input[aria-label="Presentation title"]', 'Test Presentation');
  });

  test('should export document as markdown', async ({ page }) => {
    await page.goto('/office/new?kind=writer');
    await page.fill('input[placeholder="Untitled writer"]', 'Export Test Doc');
    await page.click('button[type="submit"]');
    await page.waitForURL(/\/office\/writer\//);
    const result = await page.evaluate(async () => {
      const create = await fetch('/api/office', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Export Test Doc', kind: 'writer' }) });
      const doc = await create.json().catch(() => null);
      if (!doc?.id) return { ok: false, error: 'create failed' };
      const exportRes = await fetch('/api/office/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: doc.id, format: 'markdown' }) });
      return { ok: exportRes.ok, body: await exportRes.json().catch(() => null) };
    });
    expect(result.ok).toBe(true);
    expect(result.body?.ok).toBe(true);
    // The export is derived from the document name (the writer title).
    expect(String(result.body?.filename ?? "")).toContain('Export Test Doc');
  });
});
