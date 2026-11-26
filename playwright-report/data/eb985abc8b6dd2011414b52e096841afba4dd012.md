# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: office.spec.ts >> Office Suite >> should create a new Writer document
- Location: e2e/office.spec.ts:15:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: page.waitForURL: Test timeout of 30000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Page snapshot

```yaml
- generic [ref=f2e2]:
  - complementary [ref=f2e3]:
    - generic [ref=f2e9]:
      - paragraph [ref=f2e10]: Nexus OS
      - paragraph [ref=f2e11]: Acme Corporation
    - generic [ref=f2e12]:
      - generic [ref=f2e14]:
        - link "Home" [ref=f2e16] [cursor=pointer]:
          - /url: /dashboard
        - link "Inbox3" [ref=f2e23] [cursor=pointer]:
          - /url: /inbox
        - link "Chat" [ref=f2e29] [cursor=pointer]:
          - /url: /chat
        - link "Calendar" [ref=f2e34] [cursor=pointer]:
          - /url: /calendar
      - generic [ref=f2e39]:
        - paragraph [ref=f2e40]: Operations
        - generic [ref=f2e41]:
          - link "CRM" [ref=f2e43] [cursor=pointer]:
            - /url: /crm
          - link "Sales" [ref=f2e50] [cursor=pointer]:
            - /url: /sales
          - link "Marketing" [ref=f2e56] [cursor=pointer]:
            - /url: /marketing
          - link "Support" [ref=f2e61] [cursor=pointer]:
            - /url: /support
      - generic [ref=f2e66]:
        - paragraph [ref=f2e67]: Work
        - generic [ref=f2e68]:
          - link "Projects" [ref=f2e70] [cursor=pointer]:
            - /url: /projects
          - link "Knowledge" [ref=f2e75] [cursor=pointer]:
            - /url: /knowledge
          - link "Documents" [ref=f2e81] [cursor=pointer]:
            - /url: /documents
      - generic [ref=f2e86]:
        - paragraph [ref=f2e87]: Office
        - generic [ref=f2e88]:
          - link "Office Suite" [ref=f2e90] [cursor=pointer]:
            - /url: /office
          - link "Writer" [ref=f2e96] [cursor=pointer]:
            - /url: /office?kind=writer
          - link "Spreadsheet" [ref=f2e102] [cursor=pointer]:
            - /url: /office?kind=spreadsheet
          - link "Presentation" [ref=f2e108] [cursor=pointer]:
            - /url: /office?kind=presentation
      - generic [ref=f2e113]:
        - paragraph [ref=f2e114]: People & Company
        - generic [ref=f2e115]:
          - link "HR" [ref=f2e117] [cursor=pointer]:
            - /url: /hr
          - link "Finance" [ref=f2e123] [cursor=pointer]:
            - /url: /finance
          - link "Legal" [ref=f2e128] [cursor=pointer]:
            - /url: /legal
          - link "IT" [ref=f2e135] [cursor=pointer]:
            - /url: /it
      - generic [ref=f2e140]:
        - paragraph [ref=f2e141]: Intelligence
        - generic [ref=f2e142]:
          - link "Analytics" [ref=f2e144] [cursor=pointer]:
            - /url: /analytics
          - link "Automation" [ref=f2e150] [cursor=pointer]:
            - /url: /automation
          - link "AI" [ref=f2e156] [cursor=pointer]:
            - /url: /ai
      - generic [ref=f2e161]:
        - paragraph [ref=f2e162]: Admin
        - generic [ref=f2e163]:
          - link "Admin" [ref=f2e165] [cursor=pointer]:
            - /url: /admin
          - link "Settings" [ref=f2e171] [cursor=pointer]:
            - /url: /settings
    - generic [ref=f2e177]:
      - generic [ref=f2e178]: AR
      - generic [ref=f2e179]:
        - paragraph [ref=f2e180]: Alex Rivera
        - paragraph [ref=f2e181]: owner
      - button "Collapse sidebar" [ref=f2e182]
  - generic [ref=f2e185]:
    - banner [ref=f2e186]:
      - button "Search" [ref=f2e187]: Search everything…⌘K
      - generic [ref=f2e191]:
        - button "Create" [ref=f2e194]
        - button "Notifications" [ref=f2e199]
        - button "Menu" [ref=f2e205]:
          - generic [ref=f2e206]: AR
    - main [ref=f2e207]:
      - generic [ref=f2e209]:
        - generic [ref=f2e210]:
          - link "Back" [ref=f2e211] [cursor=pointer]:
            - /url: /office
          - generic [ref=f2e215]:
            - heading "New document" [level=1] [ref=f2e216]
            - paragraph [ref=f2e217]: Pick a type and give your file a name.
        - generic [ref=f2e218]:
          - generic [ref=f2e219]:
            - text: Type
            - generic [ref=f2e220]:
              - button "WriterRich text document" [ref=f2e221]
              - button "SpreadsheetCells + formulas" [ref=f2e225]
              - button "PresentationSlides & deck" [ref=f2e229]
          - generic [ref=f2e233]:
            - text: Name
            - textbox "Untitled writer" [active] [ref=f2e234]
          - generic [ref=f2e235]:
            - button "Cancel" [ref=f2e236]
            - button "Create" [ref=f2e237]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.use({ storageState: 'e2e/auth.state.json' });
  4  | 
  5  | test.describe('Office Suite', () => {
  6  |   test.beforeEach(async ({ page }) => {
  7  |     await page.goto('/dashboard');
  8  |   });
  9  | 
  10 |   test('should navigate to Office Suite', async ({ page }) => {
  11 |     await page.goto('/office');
  12 |     await expect(page.locator('h1')).toContainText('Office Suite');
  13 |   });
  14 | 
  15 |   test('should create a new Writer document', async ({ page }) => {
  16 |     await page.goto('/office/new?kind=writer');
  17 |     await page.fill('input[placeholder="Untitled writer"]', 'Test Writer');
  18 |     await page.click('button[type="submit"]'); // unique on the new-doc form
> 19 |     await page.waitForURL(/\/office\/writer\//);
     |                ^ Error: page.waitForURL: Test timeout of 30000ms exceeded.
  20 |     await page.waitForSelector('input[aria-label="Document title"]', { state: 'visible', timeout: 10000 });
  21 |     await page.fill('input[aria-label="Document title"]', 'Test Writer Document');
  22 |     // Filling the title triggers the auto-save PATCH.
  23 |     await page.waitForResponse(
  24 |       (r) => r.url().includes('/api/office') && r.request().method() === 'PATCH',
  25 |       { timeout: 8000 }
  26 |     );
  27 |   });
  28 | 
  29 |   test('should create a new Spreadsheet', async ({ page }) => {
  30 |     await page.goto('/office/new?kind=spreadsheet');
  31 |     await page.fill('input[placeholder="Untitled spreadsheet"]', 'Test Spreadsheet');
  32 |     await page.click('button[type="submit"]');
  33 |     await page.waitForURL(/\/office\/spreadsheet\//);
  34 |     await page.waitForSelector('input[aria-label="Spreadsheet title"]', { state: 'visible', timeout: 10000 });
  35 |     await page.fill('input[aria-label="Spreadsheet title"]', 'Test Spreadsheet');
  36 |     // Assert the spreadsheet editor page loads and is interactive.
  37 |     await expect(page.locator('input[aria-label="Spreadsheet title"]')).toBeVisible({ timeout: 10000 });
  38 |     await expect(page.locator('div.sheet-wrap')).toBeVisible({ timeout: 10000 });
  39 |   });
  40 | 
  41 |   test('should create a new Presentation', async ({ page }) => {
  42 |     await page.goto('/office/new?kind=presentation');
  43 |     await page.fill('input[placeholder="Untitled presentation"]', 'Test Presentation');
  44 |     await page.click('button[type="submit"]');
  45 |     await page.waitForURL(/\/office\/presentation\//);
  46 |     await page.waitForSelector('input[aria-label="Presentation title"]', { state: 'visible', timeout: 10000 });
  47 |     await page.fill('input[aria-label="Presentation title"]', 'Test Presentation');
  48 |   });
  49 | 
  50 |   test('should export document as markdown', async ({ page }) => {
  51 |     await page.goto('/office/new?kind=writer');
  52 |     await page.fill('input[placeholder="Untitled writer"]', 'Export Test Doc');
  53 |     await page.click('button[type="submit"]');
  54 |     await page.waitForURL(/\/office\/writer\//);
  55 |     const result = await page.evaluate(async () => {
  56 |       const create = await fetch('/api/office', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: 'Export Test Doc', kind: 'writer' }) });
  57 |       const doc = await create.json().catch(() => null);
  58 |       if (!doc?.id) return { ok: false, error: 'create failed' };
  59 |       const exportRes = await fetch('/api/office/export', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: doc.id, format: 'markdown' }) });
  60 |       return { ok: exportRes.ok, body: await exportRes.json().catch(() => null) };
  61 |     });
  62 |     expect(result.ok).toBe(true);
  63 |     expect(result.body?.ok).toBe(true);
  64 |     // The export is derived from the document name (the writer title).
  65 |     expect(String(result.body?.filename ?? "")).toContain('Export Test Doc');
  66 |   });
  67 | });
  68 | 
```