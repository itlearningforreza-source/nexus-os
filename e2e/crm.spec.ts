import { test, expect } from '@playwright/test';

test.use({ storageState: 'e2e/auth.state.json' });

test.describe('CRM Workflow', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/dashboard');
  });

  test('should navigate to CRM contacts', async ({ page }) => {
    await page.goto('/crm/contacts');
    await expect(page).toHaveURL('/crm/contacts');
    await expect(page.locator('h1')).toContainText('Contacts');
  });

  test('should create a new contact', async ({ page }) => {
    await page.goto('/crm/contacts');
    await page.click('button:has-text("New Contact")');
    const suffix = Date.now().toString().slice(-6);
    await page.locator('div:has(label:has-text("First name")) > input').fill('John');
    await page.locator('div:has(label:has-text("Last name")) > input').fill('Doe');
    await page.locator('div:has(label:has-text("Email")) > input').fill(`e2e-jane-${suffix}@example.com`);
    await page.locator('div:has(label:has-text("Phone")) > input').fill('+1 555 123 4567');
    await page.locator('div:has(label:has-text("Title")) > input').fill('CEO');
    await page.click('button:has-text("Create contact")');
    await expect(page.getByText('Contact created')).toBeVisible({ timeout: 10000 });
    await expect(page.locator('text=John Doe').first()).toBeVisible();
  });

  test('should navigate to CRM companies', async ({ page }) => {
    await page.goto('/crm/companies');
    await expect(page.locator('h1')).toContainText('Companies');
  });

  test('should create a new company', async ({ page }) => {
    await page.goto('/crm/companies');
    await page.click('button:has-text("New Company")');
    await page.locator('div:has(label:has-text("Company name")) > input').fill('Acme Corp');
    await page.click('button:has-text("Create company")');
    await expect(page.getByText('Company created')).toBeVisible({ timeout: 10000 });
  });

  test('should navigate to Sales pipeline', async ({ page }) => {
    await page.goto('/sales');
    await expect(page.locator('h1')).toContainText('Sales Pipeline');
  });
});
