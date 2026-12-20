// Browser tests against the built site (dist/), served with the same headers
// Cloudflare Pages sends. Grouped as: every page, navigation, then one block
// per page, then the contact form and the hosting setup.
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const FORM_KEY = '3f2b1c4d-0000-4000-8000-123456789abc';

const CAPABILITIES = [
  'AI applications & intelligent systems',
  'Data science & engineering',
  'Impact evaluation',
  'Data & AI governance',
];

const SECTORS = [
  'Agriculture & forestry',
  'Energy & environment',
  'Governance',
  'Health & nutrition',
  'Livelihood',
];

const PAGES = [
  { path: '/', title: /Research, Data/, h1: 'Better insights. Smarter solutions.', scene: null },
  { path: '/services', title: /^What we do/, h1: 'Our capabilities', scene: 'network' },
  { path: '/about', title: /^About us/, h1: 'Research, data and engineering', scene: 'constellation' },
  { path: '/work', title: /^Our work/, h1: 'Our work across sectors', scene: 'clusters' },
];

/** True on the phone-sized project, where there is no hover. */
const isMobile = () => test.info().project.name.includes('mobile');

/** Resolves once an image has loaded with real pixels. */
const expectLoaded = (img) =>
  expect.poll(() => img.evaluate((el) => el.complete && el.naturalWidth > 0)).toBe(true);

/** Rounded widths of every element the locator matches. */
const widths = (locator) =>
  locator.evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().width)));

/** Accessibility violations (WCAG 2.1 AA) on the page, or inside one selector. */
async function axeViolations(page, include) {
  const builder = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']);
  if (include) builder.include(include);
  const { violations } = await builder.analyze();
  return violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`);
}

// Every test fails if the page logs a script error or a CSP violation.
test.beforeEach(async ({ page }) => {
  page.problems = [];
  page.on('console', (msg) => msg.type() === 'error' && page.problems.push(msg.text()));
  page.on('pageerror', (error) => page.problems.push(error.message));
});

test.afterEach(async ({ page }) => {
  expect(page.problems, 'console errors').toEqual([]);
});

test.describe('every page', () => {
  for (const { path, title, h1, scene } of PAGES) {
    test(`${path} has its title, one h1, the header and the footer`, async ({ page }) => {
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);
      await expect(page).toHaveTitle(title);
      await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(h1);
      await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
      // The contact form lives only on What we do.
      await expect(page.locator('#contactForm')).toHaveCount(path === '/services' ? 1 : 0);
      if (scene) await expect(page.locator('#heroArt')).toHaveAttribute('data-scene', scene);
    });

    test(`${path} has no accessibility violations`, async ({ page }) => {
      await page.goto(path);
      expect(await axeViolations(page)).toEqual([]);
    });
  }

  test('the footer has the tagline and nothing that was removed', async ({ page }) => {
    await page.goto('/');
    const footer = page.locator('footer');
    await expect(footer).toContainText('Intelligent solutions, measurable impact.');
    await expect(footer).not.toContainText(/India & Europe|GitHub|Google Scholar|Socials|LinkedIn/);
  });

  test('the logo is the uploaded image and loads', async ({ page }) => {
    await page.goto('/');
    const logo = page.getByRole('link', { name: 'Nouron AI home' }).locator('img');
    await expect(logo).toHaveAttribute('src', '/images/logo.png');
    await expectLoaded(logo);
  });
});

test.describe('navigation', () => {
  test('moves between pages and marks the current one', async ({ page }) => {
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Main' });
    const home = nav.getByRole('link', { name: 'Home', exact: true });
    const whatWeDo = nav.getByRole('link', { name: 'What we do', exact: true });
    // Home comes first and is marked on the home page.
    await expect(home).toHaveAttribute('aria-current', 'page');
    expect((await home.boundingBox()).x).toBeLessThan((await whatWeDo.boundingBox()).x);

    await nav.getByRole('link', { name: 'About us' }).click();
    await expect(page).toHaveURL(/\/about$/);
    await expect(nav.getByRole('link', { name: 'About us' })).toHaveAttribute('aria-current', 'page');
    await nav.getByRole('link', { name: 'Our work' }).click();
    await expect(page).toHaveURL(/\/work$/);
    await page.getByRole('link', { name: 'Nouron AI home' }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test('What we do is a link, and its list also opens on hover', async ({ page }) => {
    await page.goto('/');
    const link = page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'What we do', exact: true });
    if (!isMobile()) {
      await link.hover();
      await expect(page.locator('#svcMenu .drop')).toBeVisible();
    }
    await link.click();
    await expect(page).toHaveURL(/\/services$/);
  });

  test('the capabilities list opens from its button and closes on Escape or a choice', async ({ page }) => {
    await page.goto('/');
    const button = page.getByRole('button', { name: 'Show the list of capabilities' });
    const menu = page.locator('#svcMenu .drop');
    await button.click();
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await expect(menu.getByRole('link')).toHaveText(CAPABILITIES);
    expect(await axeViolations(page, '#svcMenu')).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await menu.getByRole('link', { name: 'Data & AI governance' }).click();
    await expect(page).toHaveURL(/\/services#data-ai-governance$/);
    await expect(menu).toBeHidden();
  });

  test('Contact us leads to the form on What we do', async ({ page }) => {
    await page.goto('/about');
    await page.getByRole('link', { name: /Contact us/ }).click();
    await expect(page).toHaveURL(/\/services#contact$/);
    await expect(page.locator('#contactForm')).toBeInViewport();
  });
});

test.describe('capability cards', () => {
  for (const path of ['/', '/services']) {
    test(`${path} shows the four cards in order, equal in width`, async ({ page }) => {
      await page.goto(path);
      const cards = page.locator('.cap-card');
      await expect(cards.locator('.cap-title')).toHaveText(CAPABILITIES);
      for (const card of await cards.all()) {
        await expect(card.locator('.cap-text')).not.toBeEmpty();
        await expect(card.locator('.cap-more')).toHaveText('Learn more ›');
      }
      expect(new Set(await widths(cards)).size).toBe(1);
    });

    test(`${path}: the hovered card grows, the others shrink, and it shows more detail`, async ({ page }) => {
      test.skip(isMobile(), 'Phones have no hover; the cards stack and always show the detail.');
      await page.goto(path);
      const cards = page.locator('.cap-card');
      const extraHeight = () =>
        cards
          .nth(1)
          .locator('.cap-extra')
          .evaluate((el) => el.offsetHeight);
      const before = await widths(cards);
      expect(await extraHeight()).toBeLessThan(2);

      await cards.nth(1).hover();
      await expect.poll(async () => (await widths(cards))[1]).toBeGreaterThan(before[1] * 1.4);
      expect((await widths(cards))[0]).toBeLessThan(before[0]);
      await expect.poll(extraHeight).toBeGreaterThan(80);
    });
  }

  test('a card leads to its section on What we do', async ({ page }) => {
    await page.goto('/');
    await page.locator('.cap-card').first().click();
    await expect(page).toHaveURL(/\/services#ai-applications$/);
    await expect(page.locator('#ai-applications')).toBeInViewport();
  });
});

test.describe('home page', () => {
  test('keeps the hero compact, with no breadcrumb or removed sections', async ({ page }) => {
    await page.goto('/');
    const fontSize = await page
      .getByRole('heading', { level: 1 })
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(fontSize).toBeLessThanOrEqual(64);
    if (!isMobile()) {
      const heroHeight = await page.locator('#top').evaluate((el) => el.getBoundingClientRect().height);
      expect(heroHeight).toBeLessThan(720);
    }
    for (const removed of ['Research, Data & AI Consultancy', 'Experience with', 'See the projects behind']) {
      await expect(page.getByText(removed)).toHaveCount(0);
    }
  });

  test('draws the moving wavy lines', async ({ page }) => {
    await page.goto('/');
    const canvas = page.locator('#heroWaves');
    await expect(canvas).toBeVisible();
    // At least one pixel has been painted.
    await expect
      .poll(() =>
        canvas.evaluate((c) => {
          const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
          return data.some((value, i) => i % 4 === 3 && value > 0);
        }),
      )
      .toBe(true);
  });
});

test.describe('About us', () => {
  test('the artwork plays on its own, with no hint or closing line', async ({ page }) => {
    await page.goto('/about');
    await expect(page.getByText('Click anywhere')).toHaveCount(0);
    await expect(page.getByText('Let’s build solutions that make a difference.')).toHaveCount(0);
    await expect(page.getByText('The people behind Nouron AI')).toHaveCount(0);
  });

  test('shows Saurav Jha, Neeraj Gautam and Sandeep Machani with photos', async ({ page }) => {
    await page.goto('/about');
    await expect(page.locator('#team article')).toHaveCount(3);
    await expect(page.locator('#team h3')).toHaveText(['Saurav Jha', 'Neeraj Gautam', 'Sandeep Machani']);
    for (const name of ['Saurav Jha', 'Neeraj Gautam', 'Sandeep Machani']) {
      const photo = page.getByRole('img', { name: new RegExp(`${name} of Nouron AI`) });
      await photo.scrollIntoViewIfNeeded();
      await expectLoaded(photo);
    }
    await expect(page.locator('#team article').nth(1)).toContainText(
      'climate finance, agri-tech, economic assessments and landscape restoration',
    );
    await expect(page.locator('#team article').nth(2)).toContainText(
      'data-driven methods for battery prognostics',
    );
  });

  const PROFILES = [
    { name: 'Saurav Jha', linkedin: 'https://www.linkedin.com/in/saurav-jha-5b7420136/' },
    { name: 'Neeraj Gautam', linkedin: 'https://www.linkedin.com/in/neeraj-gautamzeer/' },
  ];

  for (const [index, { name, linkedin }] of PROFILES.entries()) {
    test(`${name}’s LinkedIn sits right where the bio ends`, async ({ page }) => {
      await page.goto('/about');
      const card = page.locator('#team article').nth(index);
      const link = card.getByRole('link', { name: `${name} on LinkedIn (opens in a new tab)` });
      await expect(link).toHaveAttribute('href', linkedin);
      await expect(link).toHaveText('LinkedIn');
      const bioBottom = await card
        .locator('p')
        .evaluateAll((ps) =>
          Math.max(
            ...ps
              .filter((p) => !p.closest('.expertise, details'))
              .map((p) => p.getBoundingClientRect().bottom),
          ),
        );
      const linkTop = (await link.boundingBox()).y;
      expect(linkTop - bioBottom).toBeGreaterThan(0);
      expect(linkTop - bioBottom).toBeLessThan(24);
    });
  }

  test('Saurav’s expertise is listed', async ({ page }) => {
    await page.goto('/about');
    await expect(page.locator('#team article').first().locator('.expertise li')).toHaveText([
      'Impact evaluation',
      'Data & AI engineering',
      'Governance',
    ]);
  });

  test('Saurav’s projects open in a dropdown, each tagged with a sector', async ({ page }) => {
    await page.goto('/about');
    const dropdown = page.locator('#team details.projects');
    const projects = dropdown.locator('li.project');
    await expect(projects).toHaveCount(6);
    await expect(projects.first()).toBeHidden();
    await dropdown.locator('summary').click();
    for (const project of await projects.all()) {
      await expect(project.locator('.sector-tags li').first()).toBeVisible();
    }
  });
});

test.describe('Our work', () => {
  test('lists the five sectors alphabetically, with no projects', async ({ page }) => {
    await page.goto('/work');
    await expect(page.locator('#sectors h3')).toHaveText(SECTORS);
    await expect(page.locator('#work article')).toHaveCount(0);
  });

  test('slides the sectors from right to left', async ({ page }) => {
    await page.goto('/work');
    await expect(page.locator('.marquee ul[aria-label="Sectors"] li')).toHaveText(SECTORS);
    const x = () => page.locator('.marquee-track').evaluate((el) => el.getBoundingClientRect().x);
    const start = await x();
    await expect.poll(x).toBeLessThan(start);
  });
});

test.describe('contact form', () => {
  /** Opens the form and fills the required fields. */
  async function fillRequired(page) {
    await page.goto('/services#contact');
    await page.getByLabel('Name').fill('Ada');
    await page.getByLabel('Email').fill('ada@example.org');
    await page.getByLabel('Message').fill('We would like a survey.');
  }

  test('marks the required fields with a star', async ({ page }) => {
    await page.goto('/services#contact');
    for (const field of ['Name', 'Email', 'Message']) {
      await expect(page.getByRole('textbox', { name: field, exact: true })).toHaveAttribute('required', '');
      await expect(page.locator('#contactForm label').filter({ hasText: field }).first()).toContainText('*');
    }
    await expect(page.getByText('Fields marked * are required.')).toBeVisible();
  });

  test('flags missing fields', async ({ page }) => {
    await page.goto('/services#contact');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#formStatus')).toContainText('Please enter your name.');
    await expect(page.getByLabel('Name')).toHaveAttribute('aria-invalid', 'true');
  });

  test('explains when no form key is configured', async ({ page }) => {
    await fillRequired(page);
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.locator('#formStatus')).toContainText('not set up yet');
  });

  test('sends to Web3Forms and shows the thank-you panel', async ({ page }) => {
    let sent;
    await page.route('https://api.web3forms.com/submit', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({ json: { success: true }, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await fillRequired(page);
    // Stand in for a build that injected a real key.
    await page.locator('input[name="access_key"]').evaluate((el, key) => (el.value = key), FORM_KEY);
    await page.getByLabel('Organization').fill('Analytical Engines');
    await page.getByLabel('I’m interested in').selectOption('Data & AI governance');
    await page.getByRole('button', { name: /Send message/ }).click();
    await expect(page.getByRole('heading', { name: 'Thanks, your message is on its way' })).toBeVisible();
    expect(sent).toMatchObject({
      access_key: FORM_KEY,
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

test.describe('hosting', () => {
  test('sends the security headers', async ({ request }) => {
    const headers = (await request.get('/')).headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  });

  test('versions CSS and JavaScript so browsers pick up changes', async ({ page, request }) => {
    await page.goto('/');
    await expect(page.locator('link[rel="stylesheet"]')).toHaveAttribute(
      'href',
      /^\/css\/styles\.css\?v=[0-9a-f]{10}$/,
    );
    await expect(page.locator('script[type="module"]')).toHaveAttribute(
      'src',
      /^\/js\/main\.js\?v=[0-9a-f]{10}$/,
    );
    expect((await request.get('/css/styles.css')).headers()['cache-control']).toBe('no-cache');
  });

  test('loads the self-hosted font and the favicon', async ({ page, request }) => {
    await page.goto('/');
    await expect.poll(() => page.evaluate(() => document.fonts.check('700 16px Inter'))).toBe(true);
    const icon = await request.get('/favicon.svg');
    expect(icon.status()).toBe(200);
    expect(await icon.text()).toContain('<svg');
  });

  test('shows the not-found page for unknown addresses', async ({ page }) => {
    const response = await page.goto('/no-such-page');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('doesn’t exist');
    // The browser logs the expected 404 for the page itself; nothing else may fail.
    page.problems = page.problems.filter((p) => !p.includes('status of 404'));
    await page.getByRole('link', { name: /Go to the home page/ }).click();
    await expect(page).toHaveURL(/\/$/);
  });
});
