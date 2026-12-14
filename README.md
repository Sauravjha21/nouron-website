# Nouron AI website

The website for Nouron AI: impact evaluation, market research and AI-powered products.

It is a small static site (plain HTML, CSS and JavaScript) with four pages (Home, Services,
About and My work) and no server or database.
It is hosted on Cloudflare Pages, and the contact form sends messages through
[Web3Forms](https://web3forms.com) to nouron1729.ai@gmail.com.

## Project layout

```
src/                    The site itself; the build turns it into dist/
  index.html            Home page            → /
  services.html         Services page        → /services
  about.html            About page           → /about
  work.html             My work page         → /work
  404.html              Page-not-found page
  partials/             Shared pieces included into every page:
                        head.html, header.html (navigation), contact.html, footer.html
  css/styles.css        Shared styles and the self-hosted Inter font
  js/main.js            Entry point that wires up the page
  js/lib/               Small, tested modules: menu, form validation, form sending
  _headers              Security and caching headers for Cloudflare Pages
  favicon.svg           Neuron logo
  images/               Photos (saurav.jpg plus a smaller saurav.webp)
scripts/build.mjs       Expands partials, marks the current page, injects the form key
scripts/serve.mjs       Local server that behaves like Cloudflare Pages (headers, /about → about.html)
tests/unit/             Vitest unit tests
tests/e2e/              Playwright smoke and accessibility tests
```

## Local development

You need Node.js 22 (see `.nvmrc`).

```bash
npm install
npm run dev            # build and serve at http://localhost:4173
```

To test the contact form locally, put your key in the environment first:

```bash
WEB3FORMS_ACCESS_KEY=your-key npm run dev
```

Without a key the site still works, and the form tells visitors to email instead.

### Checks

| Command                 | What it does                                                 |
| ----------------------- | ------------------------------------------------------------ |
| `npm run lint`          | ESLint, HTML validation and Prettier formatting check        |
| `npm run format`        | Fixes formatting                                             |
| `npm test`              | Unit tests (Vitest)                                          |
| `npm run test:coverage` | Unit tests with a coverage report (fails under 85–90%)       |
| `npm run test:e2e`      | Browser tests on desktop and mobile, incl. axe accessibility |
| `npm run check`         | All of the above, in order                                   |

The first time you run browser tests, install the browser with `npx playwright install chromium`.

GitHub Actions runs the same checks on every pull request, and Dependabot opens weekly
pull requests for dependency updates.

## Editing content

Each page's text is in its own file in `src/` (for example `src/about.html`). Text that
appears on every page (navigation, contact section, footer) is in `src/partials/`, so you
change it once. Lines like `<!-- @include header.html -->` mark where a shared piece goes.
Change the words and open a pull request.
Cloudflare posts a preview link on the pull request so you can check the change before
it goes live; merging into `main` publishes it.

Still to fill in on the page:

- Links for LinkedIn, GitHub and Google Scholar in the footer.
- Pages for "Privacy policy" and "Terms of use" in the footer.

## One-time setup (done by hand)

These steps need your own accounts, so they are not automated.

### 1. Protect the GitHub account and repository

1. Turn on two-factor authentication for GitHub.
2. In the repository settings, under **Branches**, add a rule for `main`:
   require a pull request and require the **CI** checks to pass.
3. Under **Code security**, turn on Dependabot alerts and security updates.

### 2. Get the contact form key (Web3Forms)

1. Go to https://web3forms.com, enter `nouron1729.ai@gmail.com`, and create an access key.
2. Confirm the email Web3Forms sends to that inbox.
3. Keep the key handy for step 3. Do not commit it to the repository.

### 3. Create the site on Cloudflare Pages

1. Create a free Cloudflare account at https://dash.cloudflare.com and turn on two-factor authentication.
2. Go to **Workers & Pages → Create → Pages → Connect to Git** and choose this repository.
3. Use these build settings:
   - Production branch: `main`
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Under **Environment variables**, add for Production (and Preview if you want the form to work on previews):
   - `WEB3FORMS_ACCESS_KEY` = the key from step 2
   - `SITE_URL` = your domain, for example `https://nouron.ai` (optional; adds a sitemap)
5. Save and deploy. The site appears at `https://<project>.pages.dev`.

A production build without `WEB3FORMS_ACCESS_KEY` fails on purpose, so a broken form never goes live.

### 4. Connect a domain

1. Buy the domain (Cloudflare Registrar sells at cost, or use Namecheap).
2. In the Pages project, go to **Custom domains → Set up a domain** and follow the steps.
   With Cloudflare Registrar the DNS records are added for you. HTTPS is automatic.
3. Set `SITE_URL` to the new domain and redeploy.

## Security notes

- No secrets are stored in the repository. The Web3Forms key is added at build time from an
  environment variable. It ends up in the page source, which is how Web3Forms is designed
  to work; it only lets someone send a message to your inbox.
- `src/_headers` sets a strict Content Security Policy (scripts only from this site), HSTS,
  and headers that block framing, MIME sniffing and unneeded browser features.
- Inline `style` attributes are allowed by the CSP because the layout comes from the mockup.
  Moving them into `styles.css` would let the policy drop `'unsafe-inline'` for styles.
- Spam protection: a hidden honeypot field that bots fill in and people do not.
- The font is self-hosted, so the site makes no requests to third-party servers except
  Web3Forms when a visitor sends a message.
