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

const PAGES = [
  { path: '/', title: /Research, Data/, h1: 'Better insights. Smarter solutions.', form: false },
  { path: '/services', title: /^What we do/, h1: 'Our capabilities', form: true },
  { path: '/about', title: /^About us/, h1: 'Research, data and engineering', form: false },
  { path: '/work', title: /^Our work/, h1: 'Our work across sectors', form: false },
];

for (const { path, title, h1, form } of PAGES) {
  test(`${path} renders with the shared header and footer`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(title);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(h1);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    // The contact form is only on the Services page.
    await expect(page.locator('#contactForm')).toHaveCount(form ? 1 : 0);
    await expect(page.locator('footer')).not.toContainText('India & Europe');
    await expect(page.locator('footer')).not.toContainText(/GitHub|Google Scholar|Socials/);
    await expect(page.locator('footer')).not.toContainText('LinkedIn');
    await expect(page.locator('footer')).toBeVisible();
  });

  test(`${path} has no detectable accessibility violations`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}

test('home page keeps the hero compact and links to the other pages', async ({ page }) => {
  await page.goto('/');
  const h1 = page.getByRole('heading', { level: 1 });
  const fontSize = await h1.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
  expect(fontSize).toBeLessThanOrEqual(64);
  // On desktop the hero should fit on the first screen, leaving room below it.
  if (!test.info().project.name.includes('mobile')) {
    const heroHeight = await page.locator('#top').evaluate((el) => el.getBoundingClientRect().height);
    expect(heroHeight).toBeLessThan(720);
  }
  await expect(page.locator('.cap-card')).toHaveCount(4);
  // Cards run AI applications, Data science & engineering, Impact evaluation, Data & AI governance.
  await expect(page.locator('.cap-card h3')).toHaveText([
    'AI applications & intelligent systems',
    'Data science & engineering',
    'Impact evaluation',
    'Data & AI governance',
  ]);
  for (const card of await page.locator('.cap-card').all()) {
    await expect(card.locator('.cap-text')).not.toBeEmpty();
  }
  await page.locator('.cap-card').first().click();
  await expect(page).toHaveURL(/\/services#ai-applications$/);
  await expect(page.locator('#ai-applications')).toBeInViewport();
});

test('navigation moves between pages and marks the current one', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  await nav.getByRole('link', { name: 'About us' }).click();
  await expect(page).toHaveURL(/\/about$/);
  await expect(nav.getByRole('link', { name: 'About us' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Our work' }).click();
  await expect(page).toHaveURL(/\/work$/);
  await page.getByRole('link', { name: 'Nouron AI home' }).click();
  await expect(page).toHaveURL(/\/$/);
  // Home comes first in the menu, before What we do, and is marked on the home page.
  const home = nav.getByRole('link', { name: 'Home', exact: true });
  await expect(home).toHaveAttribute('aria-current', 'page');
  const [homeBox, whatBox] = await Promise.all([
    home.boundingBox(),
    nav.getByRole('link', { name: 'What we do', exact: true }).boundingBox(),
  ]);
  expect(homeBox.x).toBeLessThan(whatBox.x);
});

test('contact links on every page lead to the form on the Services page', async ({ page }) => {
  await page.goto('/about');
  await page.getByRole('link', { name: /Contact us/ }).click();
  await expect(page).toHaveURL(/\/services#contact$/);
  await expect(page.locator('#contactForm')).toBeInViewport();
});

test('About us page shows two team cards', async ({ page }) => {
  await page.goto('/about');
  await expect(page.locator('#team article')).toHaveCount(2);
});

test('About page shows the founder photo', async ({ page }) => {
  await page.goto('/about');
  const photo = page.getByRole('img', { name: /Saurav Jha of Nouron AI/ });
  await expect(photo).toBeVisible();
  await expect.poll(() => photo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
  // LinkedIn sits just below the photo, with no visible "new tab" text.
  const linkedin = page.getByRole('link', { name: /LinkedIn/ });
  await expect(linkedin).toHaveAttribute('href', 'https://www.linkedin.com/in/saurav-jha-5b7420136/');
  await expect(linkedin).toHaveText('LinkedIn');
  const [photoBox, linkBox] = await Promise.all([photo.boundingBox(), linkedin.boundingBox()]);
  expect(linkBox.y).toBeGreaterThan(photoBox.y + photoBox.height);
});

test('home page draws the moving wavy lines and the new logo', async ({ page }) => {
  await page.goto('/');
  const canvas = page.locator('#heroWaves');
  await expect(canvas).toBeVisible();
  // Something has been drawn: at least one pixel is not transparent.
  await expect
    .poll(() =>
      canvas.evaluate((c) => {
        const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
        return data.some((value, i) => i % 4 === 3 && value > 0);
      }),
    )
    .toBe(true);
  const logo = page.getByRole('link', { name: 'Nouron AI home' }).locator('img');
  await expect(logo).toHaveAttribute('src', '/images/logo.png');
  await expect.poll(() => logo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test('Our work slides the sectors from right to left instead of listing capabilities', async ({ page }) => {
  await page.goto('/work');
  const strip = page.locator('.marquee ul[aria-label="Sectors"] li');
  await expect(strip).toHaveText([
    'Agriculture & forestry',
    'Energy & environment',
    'Governance',
    'Health & nutrition',
    'Livelihood',
  ]);
  await expect(page.locator('.marquee')).not.toContainText('Impact evaluation');
  const x = () => page.locator('.marquee-track').evaluate((el) => el.getBoundingClientRect().x);
  const start = await x();
  await expect.poll(x).toBeLessThan(start);
});

test('About us artwork plays on its own, without hints or closing line', async ({ page }) => {
  await page.goto('/about');
  await expect(page.locator('#heroArt')).toHaveAttribute('data-scene', 'constellation');
  await expect(page.getByText('Click anywhere')).toHaveCount(0);
  await expect(page.getByText('Let’s build solutions that make a difference.')).toHaveCount(0);
});

test('footer carries the new tagline', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('footer')).toContainText('Intelligent solutions, measurable impact.');
});

test('capability cards reveal more detail on hover', async ({ page }) => {
  test.skip(
    test.info().project.name.includes('mobile'),
    'No hover on phones; the detail always shows there.',
  );
  await page.goto('/');
  const card = page.locator('.cap-card').first();
  const extra = card.locator('.cap-extra');
  await expect.poll(() => extra.evaluate((el) => el.getBoundingClientRect().height)).toBeLessThan(2);
  await card.hover();
  await expect.poll(() => extra.evaluate((el) => el.getBoundingClientRect().height)).toBeGreaterThan(80);
});

test('Our work shows the five sectors in alphabetical order', async ({ page }) => {
  await page.goto('/work');
  await expect(page.locator('#sectors h3')).toHaveText([
    'Agriculture & forestry',
    'Energy & environment',
    'Governance',
    'Health & nutrition',
    'Livelihood',
  ]);
  // Projects now live on the About us page, under Saurav's profile.
  await expect(page.locator('#work article')).toHaveCount(0);
});

test('About us lists Saurav’s projects in a dropdown that opens on click', async ({ page }) => {
  await page.goto('/about');
  const dropdown = page.locator('#team details.projects');
  const projects = dropdown.locator('li.project');
  await expect(projects).toHaveCount(6);
  await expect(projects.first()).toBeHidden();
  await dropdown.locator('summary').click();
  await expect(projects.first()).toBeVisible();
  for (const project of await projects.all()) {
    await expect(project.locator('.sector-tags li').first()).toBeVisible();
  }
});

test('home page no longer has the experience strip or the projects box', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Experience with')).toHaveCount(0);
  await expect(page.getByText('See the projects behind')).toHaveCount(0);
});

test('contact form marks the required fields', async ({ page }) => {
  await page.goto('/services#contact');
  for (const field of ['Name', 'Email', 'Message']) {
    await expect(page.getByRole('textbox', { name: field, exact: true })).toHaveAttribute('required', '');
    await expect(page.locator('#contactForm label').filter({ hasText: field }).first()).toContainText('*');
  }
  await expect(page.getByText('Fields marked * are required.')).toBeVisible();
});

test('unknown addresses show the not-found page', async ({ page }) => {
  const response = await page.goto('/no-such-page');
  expect(response?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('doesn’t exist');
  // The browser logs the expected 404 for the page itself; nothing else may fail.
  page.problems.splice(0, page.problems.length, ...page.problems.filter((p) => !p.includes('status of 404')));
  await page.getByRole('link', { name: /Go to the home page/ }).click();
  await expect(page).toHaveURL(/\/$/);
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
  const button = page.getByRole('button', { name: 'Show the list of capabilities' });
  // The panel inside #svcMenu is absolutely positioned, so check that.
  const menu = page.locator('#svcMenu .drop');
  await button.click();
  await expect(menu).toBeVisible();
  await expect(button).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button).toBeFocused();
  await button.click();
  await menu.getByRole('link', { name: 'Data & AI governance' }).click();
  await expect(page).toHaveURL(/\/services#data-ai-governance$/);
  await expect(page.locator('#svcMenu .drop')).toBeHidden();
});

test.describe('contact form', () => {
  test('flags missing fields', async ({ page }) => {
    await page.goto('/services#contact');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#formStatus')).toContainText('Please enter your name.');
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  test('explains when no form key is configured', async ({ page }) => {
    await page.goto('/services#contact');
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
    await page.goto('/services#contact');
    // Simulate a build that injected a real key.
    await page.locator('input[name="access_key"]').evaluate((el, key) => (el.value = key), KEY);
    await page.getByLabel('Name').fill('Ada');
    await page.getByLabel('Email').fill('ada@example.org');
    await page.getByLabel('Organization').fill('Analytical Engines');
    await page.getByLabel('I’m interested in').selectOption('Data & AI governance');
    await page.getByLabel('Message').fill('We would like a survey.');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.getByRole('heading', { name: 'Thanks, your message is on its way' })).toBeVisible();
    expect(sent).toMatchObject({
      access_key: KEY,
      name: 'Ada',
      email: 'ada@example.org',
      organization: 'Analytical Engines',
      interest: 'Data & AI governance',
      message: 'We would like a survey.',
    });
    await page.getByRole('button', { name: 'Send another message' }).click();
    await expect(page.getByLabel('Name')).toBeVisible();
  });
});

test('clicking What we do opens the page, and the list also opens on hover', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main' });
  const link = nav.getByRole('link', { name: 'What we do', exact: true });
  if (!test.info().project.name.includes('mobile')) {
    await link.hover();
    await expect(page.locator('#svcMenu .drop')).toBeVisible();
    await expect(page.locator('#svcMenu')).not.toContainText(/All capabilities|Popular/);
  }
  await link.click();
  await expect(page).toHaveURL(/\/services$/);
  await expect(page.locator('#heroArt')).toHaveAttribute('data-scene', 'network');
});

test('capability cards grow on hover and say Learn more, with no lines', async ({ page }) => {
  await page.goto('/services');
  const cards = page.locator('.cap-card');
  await expect(cards).toHaveCount(4);
  await expect(cards.locator('svg')).toHaveCount(0);
  for (const card of await cards.all()) await expect(card).toContainText('Learn more');
  await expect(page.getByText('Choose a capability')).toHaveCount(0);
  if (!test.info().project.name.includes('mobile')) {
    const width = (card) => card.evaluate((el) => el.getBoundingClientRect().width);
    const before = await width(cards.nth(1));
    await cards.nth(1).hover();
    await expect.poll(() => width(cards.nth(1))).toBeGreaterThan(before * 1.4);
    expect(await width(cards.nth(0))).toBeLessThan(before);
  }
  await cards.nth(1).click();
  await expect(page).toHaveURL(/#data-science-engineering$/);
});

test('capability cards start the same size, and the hovered one grows on the home page too', async ({
  page,
}) => {
  await page.goto('/');
  const cards = page.locator('.cap-card');
  const widths = () =>
    cards.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));
  const before = await widths();
  expect(new Set(before).size).toBe(1);
  if (!test.info().project.name.includes('mobile')) {
    await cards.nth(2).hover();
    await expect.poll(async () => (await widths())[2]).toBeGreaterThan(before[2] * 1.4);
    const after = await widths();
    expect(after[0]).toBeLessThan(before[0]);
  }
});

test('pages load versioned CSS and JavaScript so browsers pick up changes', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute(
    'href',
    /^\/css\/styles\.css\?v=[0-9a-f]{10}$/,
  );
  await expect(page.locator('script[type="module"]')).toHaveAttribute(
    'src',
    /^\/js\/main\.js\?v=[0-9a-f]{10}$/,
  );
  const css = await request.get('/css/styles.css');
  expect(css.headers()['cache-control']).toBe('no-cache');
});

test('About us shows the team names and Saurav Jha’s expertise', async ({ page }) => {
  await page.goto('/about');
  await expect(page.locator('#team h3')).toHaveText(['Saurav Jha', 'Neeraj Gautam']);
  await expect(page.locator('#team article').first().locator('.expertise li')).toHaveText([
    'Impact evaluation',
    'Data & AI engineering',
    'Governance',
  ]);
  const neeraj = page.locator('#team article').nth(1);
  await expect(neeraj).toContainText(
    'climate finance, agri-tech, economic assessments and landscape restoration',
  );
  const photo = neeraj.getByRole('img', { name: /Neeraj Gautam of Nouron AI/ });
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((img) => img.complete && img.naturalWidth > 0)).toBe(true);
});

test('has no detectable accessibility violations with the menu open', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Show the list of capabilities' }).click();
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

test('home hero has no breadcrumb line above the headline', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#top')).not.toContainText('Research, Data & AI Consultancy');
});
