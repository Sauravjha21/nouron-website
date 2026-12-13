// Smoke, behaviour and accessibility checks against the built site (dist/),
// served with the same security headers Cloudflare Pages will send.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const KEY = '3f2b1c4d-0000-4000-8000-123456789abc';

test.beforeEach(async ({ page }) => {
  /** @type {string[]} */
  const problems = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(msg.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  // Stash for the afterEach check below.
  page.problems = problems;
});

test.afterEach(async ({ page }) => {
  // Catches CSP violations and script errors on every page load.
  expect(page.problems, 'console errors').toEqual([]);
});

test('home page renders the main sections', async ({ page }) => {
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/Nouron AI/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Better insights. Smarter solutions.');
  for (const id of ['services', 'about', 'work', 'contact']) {
    await expect(page.locator(`#${id}`)).toBeVisible();
  }
  await expect(page.getByRole('heading', { name: 'What I can help you with' })).toBeVisible();
  await expect(page.locator('#work article')).toHaveCount(6);
});

test('self-hosted font and favicon load', async ({ page, request }) => {
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => document.fonts.check('700 16px Inter'))).toBe(true);
  const icon = await request.get('/favicon.svg');
  expect(icon.status()).toBe(200);
  expect(await icon.text()).toContain('<svg');
});

test('services menu opens, closes on Escape and on link use', async ({ page }) => {
  await page.goto('/');
  const button = page.getByRole('button', { name: 'Services' });
  // The panel inside #svcMenu is absolutely positioned, so check that.
  const menu = page.locator('#svcMenu .drop');
  await button.click();
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await menu.getByRole('link', { name: 'Market research' }).click();
  await expect(menu).toBeHidden();
  await expect(page).toHaveURL(/#services$/);
});

test.describe('contact form', () => {
  test('flags missing fields', async ({ page }) => {
    await page.goto('/#contact');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#formStatus')).toContainText('Please enter your name.');
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  test('explains when no form key is configured', async ({ page }) => {
    await page.goto('/#contact');
    await page.getByLabel('Name').fill('Ada');
    await page.getByLabel('Email').fill('ada@example.org');
    await page.getByLabel('Message').fill('Hello');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#formStatus')).toContainText('not set up yet');
  });

  test('sends to Web3Forms and shows the thank-you panel', async ({ page }) => {
    /** @type {Record<string, string> | undefined} */
    let sent;
    await page.route('https://api.web3forms.com/submit', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { success: true }, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await page.goto('/#contact');
    // Simulate a build that injected a real key.
    await page.locator('input[name="access_key"]').evaluate((el, key) => (el.value = key), KEY);
    await page.getByLabel('Name').fill('Ada');
    await page.getByLabel('Email').fill('ada@example.org');
    await page.getByLabel('Organization').fill('Analytical Engines');
    await page.getByLabel('I’m interested in').selectOption('Market research');
    await page.getByLabel('Message').fill('We would like a survey.');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.getByRole('heading', { name: 'Thanks, your message is on its way' })).toBeVisible();
    expect(sent).toMatchObject({
      access_key: KEY,
      name: 'Ada',
      email: 'ada@example.org',
      organization: 'Analytical Engines',
      interest: 'Market research',
      message: 'We would like a survey.',
    });
    await page.getByRole('button', { name: 'Send another message' }).click();
    await expect(page.getByLabel('Name')).toBeVisible();
  });
});

test('has no detectable accessibility violations', async ({ page }) => {
  await page.goto('/');
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
});

test('has no detectable accessibility violations with the menu open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Services' }).click();
  const results = await new AxeBuilder({ page }).include('#svcMenu').analyze();
  expect(results.violations.map((v) => v.id)).toEqual([]);
});

test('sends the security headers', async ({ request }) => {
  const res = await request.get('/');
  const headers = res.headers();
  expect(headers['content-security-policy']).toContain("default-src 'self'");
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
});
