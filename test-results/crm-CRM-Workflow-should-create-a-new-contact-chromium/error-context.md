# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: crm.spec.ts >> CRM Workflow >> should create a new contact
- Location: e2e/crm.spec.ts:16:3

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('div:has(label:has-text("First name")) > input')

```

# Page snapshot

```yaml
- generic [ref=f1e2]:
  - complementary [ref=f1e3]:
    - generic [ref=f1e9]:
      - paragraph [ref=f1e10]: Nexus OS
      - paragraph [ref=f1e11]: Acme Corporation
    - generic [ref=f1e12]:
      - generic [ref=f1e14]:
        - link "Home" [ref=f1e16] [cursor=pointer]:
          - /url: /dashboard
        - link "Inbox3" [ref=f1e23] [cursor=pointer]:
          - /url: /inbox
        - link "Chat" [ref=f1e29] [cursor=pointer]:
          - /url: /chat
        - link "Calendar" [ref=f1e34] [cursor=pointer]:
          - /url: /calendar
      - generic [ref=f1e39]:
        - paragraph [ref=f1e40]: Operations
        - generic [ref=f1e41]:
          - link "CRM" [ref=f1e43] [cursor=pointer]:
            - /url: /crm
          - link "Sales" [ref=f1e50] [cursor=pointer]:
            - /url: /sales
          - link "Marketing" [ref=f1e56] [cursor=pointer]:
            - /url: /marketing
          - link "Support" [ref=f1e61] [cursor=pointer]:
            - /url: /support
      - generic [ref=f1e66]:
        - paragraph [ref=f1e67]: Work
        - generic [ref=f1e68]:
          - link "Projects" [ref=f1e70] [cursor=pointer]:
            - /url: /projects
          - link "Knowledge" [ref=f1e75] [cursor=pointer]:
            - /url: /knowledge
          - link "Documents" [ref=f1e81] [cursor=pointer]:
            - /url: /documents
      - generic [ref=f1e86]:
        - paragraph [ref=f1e87]: Office
        - generic [ref=f1e88]:
          - link "Office Suite" [ref=f1e90] [cursor=pointer]:
            - /url: /office
          - link "Writer" [ref=f1e96] [cursor=pointer]:
            - /url: /office?kind=writer
          - link "Spreadsheet" [ref=f1e102] [cursor=pointer]:
            - /url: /office?kind=spreadsheet
          - link "Presentation" [ref=f1e108] [cursor=pointer]:
            - /url: /office?kind=presentation
      - generic [ref=f1e113]:
        - paragraph [ref=f1e114]: People & Company
        - generic [ref=f1e115]:
          - link "HR" [ref=f1e117] [cursor=pointer]:
            - /url: /hr
          - link "Finance" [ref=f1e123] [cursor=pointer]:
            - /url: /finance
          - link "Legal" [ref=f1e128] [cursor=pointer]:
            - /url: /legal
          - link "IT" [ref=f1e135] [cursor=pointer]:
            - /url: /it
      - generic [ref=f1e140]:
        - paragraph [ref=f1e141]: Intelligence
        - generic [ref=f1e142]:
          - link "Analytics" [ref=f1e144] [cursor=pointer]:
            - /url: /analytics
          - link "Automation" [ref=f1e150] [cursor=pointer]:
            - /url: /automation
          - link "AI" [ref=f1e156] [cursor=pointer]:
            - /url: /ai
      - generic [ref=f1e161]:
        - paragraph [ref=f1e162]: Admin
        - generic [ref=f1e163]:
          - link "Admin" [ref=f1e165] [cursor=pointer]:
            - /url: /admin
          - link "Settings" [ref=f1e171] [cursor=pointer]:
            - /url: /settings
    - generic [ref=f1e177]:
      - generic [ref=f1e178]: AR
      - generic [ref=f1e179]:
        - paragraph [ref=f1e180]: Alex Rivera
        - paragraph [ref=f1e181]: owner
      - button "Collapse sidebar" [ref=f1e182]
  - generic [ref=f1e185]:
    - banner [ref=f1e186]:
      - button "Search" [ref=f1e187]: Search everything…⌘K
      - generic [ref=f1e191]:
        - button "Create" [ref=f1e194]
        - button "Notifications" [ref=f1e199]
        - button "Menu" [ref=f1e205]:
          - generic [ref=f1e206]: AR
    - main [ref=f1e207]:
      - generic [ref=f1e211]:
        - generic [ref=f1e212]:
          - heading "Contacts" [level=1] [ref=f1e213]
          - paragraph [ref=f1e214]: 500+ contacts across your organization.
        - button "New Contact" [active] [ref=f1e216]
```

# Test source

```ts
  1  | import { test, expect } from '@playwright/test';
  2  | 
  3  | test.use({ storageState: 'e2e/auth.state.json' });
  4  | 
  5  | test.describe('CRM Workflow', () => {
  6  |   test.beforeEach(async ({ page }) => {
  7  |     await page.goto('/dashboard');
  8  |   });
  9  | 
  10 |   test('should navigate to CRM contacts', async ({ page }) => {
  11 |     await page.goto('/crm/contacts');
  12 |     await expect(page).toHaveURL('/crm/contacts');
  13 |     await expect(page.locator('h1')).toContainText('Contacts');
  14 |   });
  15 | 
  16 |   test('should create a new contact', async ({ page }) => {
  17 |     await page.goto('/crm/contacts');
  18 |     await page.click('button:has-text("New Contact")');
  19 |     const suffix = Date.now().toString().slice(-6);
> 20 |     await page.locator('div:has(label:has-text("First name")) > input').fill('John');
     |                                                                         ^ Error: locator.fill: Test timeout of 30000ms exceeded.
  21 |     await page.locator('div:has(label:has-text("Last name")) > input').fill('Doe');
  22 |     await page.locator('div:has(label:has-text("Email")) > input').fill(`e2e-jane-${suffix}@example.com`);
  23 |     await page.locator('div:has(label:has-text("Phone")) > input').fill('+1 555 123 4567');
  24 |     await page.locator('div:has(label:has-text("Title")) > input').fill('CEO');
  25 |     await page.click('button:has-text("Create contact")');
  26 |     await expect(page.getByText('Contact created')).toBeVisible({ timeout: 10000 });
  27 |     await expect(page.locator('text=John Doe').first()).toBeVisible();
  28 |   });
  29 | 
  30 |   test('should navigate to CRM companies', async ({ page }) => {
  31 |     await page.goto('/crm/companies');
  32 |     await expect(page.locator('h1')).toContainText('Companies');
  33 |   });
  34 | 
  35 |   test('should create a new company', async ({ page }) => {
  36 |     await page.goto('/crm/companies');
  37 |     await page.click('button:has-text("New Company")');
  38 |     await page.locator('div:has(label:has-text("Company name")) > input').fill('Acme Corp');
  39 |     await page.click('button:has-text("Create company")');
  40 |     await expect(page.getByText('Company created')).toBeVisible({ timeout: 10000 });
  41 |   });
  42 | 
  43 |   test('should navigate to Sales pipeline', async ({ page }) => {
  44 |     await page.goto('/sales');
  45 |     await expect(page.locator('h1')).toContainText('Sales Pipeline');
  46 |   });
  47 | });
  48 | 
```