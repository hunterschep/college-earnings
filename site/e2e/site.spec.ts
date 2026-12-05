import fs from 'node:fs';
import { expect, test } from '@playwright/test';

// Every test runs under the production content security policy from infra/site.yaml, and
// any violation fails it. Astro's inline island loaders are allowed by hash, so an Astro
// upgrade that changes them, or a new third-party resource, fails here rather than live.
const POLICIES = [...fs.readFileSync(new URL('../../infra/site.yaml', import.meta.url), 'utf8').matchAll(/ContentSecurityPolicy: "([^"]+)"/g)].map(
  (m) => m[1],
);
// Local runs serve plain http, where upgrading requests to https would break every load.
const CSP = process.env.E2E_BASE_URL?.startsWith('https') ? POLICIES[0] : POLICIES[0].replace(/;\s*upgrade-insecure-requests/, '');
let violations: string[] = [];

// These pages exist in sample builds (CE_SAMPLE=1) as well as full builds.
const SCHOOL = '/schools/boston-college-164924/';
const PROGRAM = '/schools/boston-college-164924/computer-science-11-07/';
const RANKING = '/rankings/computer-science-11-07/';

test.beforeEach(async ({ page }) => {
  page.on('pageerror', (err) => {
    throw err;
  });
  violations = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error' && msg.text().includes('Content Security Policy')) violations.push(msg.text());
  });
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({ response, headers: { ...response.headers(), 'content-security-policy': CSP } });
  });
});

test.afterEach(() => {
  expect(violations).toEqual([]);
});

test('the page and embed policies differ only in who may frame them', () => {
  expect(POLICIES).toHaveLength(2);
  const [page, embed] = POLICIES.map((p) => p.replace(/frame-ancestors [^;]+/, 'frame-ancestors X'));
  expect(embed).toBe(page);
});

test('home search finds a college and opens it', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('What every major');
  await page.getByLabel('Search for a college, major or state').fill('boston college');
  await page.getByRole('option').filter({ hasText: 'Boston College' }).first().click();
  await expect(page).toHaveURL(SCHOOL);
});

test('home tour switches between product views', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('tabpanel', { name: 'Rankings' })).toContainText('Carnegie Mellon');
  // every tab fills the same frame, so switching never moves the page
  const frame = async () => (await page.locator('[role=tabpanel]:not([inert]) .backdrop').boundingBox())?.height;
  const height = await frame();
  await page.getByRole('tab', { name: 'Compare' }).click();
  const compare = page.getByRole('tabpanel', { name: 'Compare' });
  await expect(compare).toBeVisible();
  expect(await frame()).toBe(height);
  await expect(compare.getByText('USC').first()).toBeVisible();
  await expect(page.getByRole('tabpanel', { name: 'Rankings' })).toBeHidden();
});

test('states page has the college map', async ({ page }) => {
  await page.goto('/states/');
  await expect(page.getByRole('heading', { name: 'Where graduates earn the most' })).toBeVisible();
});

test('header search opens with the keyboard', async ({ page, isMobile }) => {
  test.skip(isMobile, 'keyboard shortcut is desktop only');
  await page.goto('/majors/');
  // the search island hydrates when the browser is idle
  await page.locator('astro-island[component-url*="Search"]:not([ssr])').first().waitFor({ state: 'attached' });
  await page.keyboard.press('/');
  await page.getByRole('combobox', { name: 'Search' }).fill('nursing');
  await expect(page.getByRole('option').first()).toContainText(/Nursing/);
});

test('school page sorts majors and switches years', async ({ page }) => {
  await page.goto(SCHOOL);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Boston College');
  const table = page.getByRole('table');
  await table.scrollIntoViewIfNeeded();
  await page.locator('astro-island[component-url*="MajorsTable"]:not([ssr])').waitFor({ state: 'attached' });
  const first = table.locator('tbody tr').first();
  await expect(first).toContainText('Computer Science');
  await page.getByRole('button', { name: '1 year out' }).first().click();
  await expect(page.getByRole('button', { name: '1 year out' }).first()).toHaveAttribute('aria-pressed', 'true');
  await table.getByRole('button', { name: /Major/ }).click();
  await expect(table.locator('tbody tr').first()).not.toContainText('Computer Science');
});

test('program page shows the headline and the rank strip', async ({ page }) => {
  await page.goto(PROGRAM);
  await expect(page.getByText('$170,866').first()).toBeVisible();
  await expect(page.getByText(/Top \d+% of \d+ programs/)).toBeVisible();
  // the strip hydrates when scrolled into view
  await page.getByRole('group', { name: 'Years after graduating' }).first().scrollIntoViewIfNeeded();
  await expect(page.getByRole('img', { name: /Computer Science programs by median earnings/ })).toBeVisible();
  // clicking another college's dot opens its program
  await page.locator('.strip-dot').first().click({ force: true });
  await expect(page).toHaveURL(/\/schools\/[a-z0-9-]+-\d+\/computer-science-11-07\/$/);
  await expect(page).not.toHaveURL(PROGRAM);
});

test('ranking filters update the list and the URL', async ({ page }) => {
  await page.goto(RANKING);
  await expect(page.getByText(/of \d+ Computer Science programs/)).toBeVisible();
  await page.getByLabel('State', { exact: true }).selectOption('MA');
  await expect(page).toHaveURL(/state=MA/);
  const rows = page.locator('tbody tr');
  await expect(rows.first()).toContainText('MA');
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(page).not.toHaveURL(/state=/);
});

test('compare grid loads colleges from the URL and removes one', async ({ page }) => {
  await page.goto('/compare/?s=164924,166683');
  await expect(page.getByRole('link', { name: 'Boston College' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Massachusetts Institute of Technology' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).first().click();
  await expect(page).toHaveURL(/s=166683$/);
});

test('explore filters every program', async ({ page }) => {
  await page.goto('/explore/');
  await expect(page.getByText(/^[\d,]+ programs\./)).toBeVisible();
  await page.getByLabel('Filter by college or major').fill('petroleum');
  await expect(page.locator('tbody tr').first()).toContainText(/Petroleum/);
});

test('unknown pages return the not found page', async ({ page }) => {
  const res = await page.goto('/schools/not-a-real-college-1/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist");
});

test('my list saves a college and opens it in compare', async ({ page }) => {
  await page.goto(SCHOOL);
  await page.locator('astro-island[component-url*="SaveButton"]:not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /My list, 1 saved/ }).click();
  await page
    .getByRole('dialog', { name: 'My list' })
    .getByRole('link', { name: /Compare this college/ })
    .click();
  await expect(page).toHaveURL(/compare\/\?s=164924/);
});

test('product pages and brand assets are served', async ({ page, request }) => {
  for (const [path, heading] of [
    ['/docs/', 'Docs'],
    ['/security/', 'Security and privacy'],
    ['/changelog/', 'Changelog'],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
  for (const asset of ['/favicon.ico', '/favicon.svg', '/icons/apple-touch-icon.png', '/site.webmanifest', '/logos/164924.png']) {
    expect((await request.get(asset)).status(), asset).toBe(200);
  }
});

test('family income choice carries from a program page to compare', async ({ page }) => {
  await page.goto(PROGRAM);
  const picker = page.getByRole('group', { name: 'Your family income' });
  await picker.scrollIntoViewIfNeeded();
  await page.locator('astro-island[component-url*="IncomePicker"]:not([ssr])').first().waitFor({ state: 'attached' });
  await picker.getByRole('button', { name: '$48-75K' }).click();
  await expect(page.getByText('Your net price per year')).toBeVisible();
  await page.goto('/compare/?s=164924');
  await expect(page.getByLabel('Family income for net price')).toHaveValue('2');
  await expect(page.getByText('Net price, income $48-75K')).toBeVisible();
});

test('graduate programs have their own pages and degree tabs', async ({ page }) => {
  await page.goto('/schools/boston-college-164924/law-22-01-professional/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Law');
  await expect(page.getByText(/Professional degree\./)).toBeVisible();
  await page.goto(SCHOOL);
  await page.getByRole('table').scrollIntoViewIfNeeded();
  await page.locator('astro-island[component-url*="MajorsTable"]:not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: "Master's" }).click();
  await expect(page.getByRole('table').getByRole('button', { name: /Program/ })).toBeVisible();
});

test('head-to-head page and embed render', async ({ page }) => {
  await page.goto('/compare/boston-college-164924-vs-university-of-notre-dame-152080/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Boston College vs University of Notre Dame');
  await expect(page.getByText(/shared majors/).first()).toBeVisible();
  await page.goto('/embed/?p=164924:1107');
  await expect(page.getByText('$170,866')).toBeVisible();
  await expect(page.getByRole('link', { name: /Source:/ })).toHaveAttribute('href', /computer-science-11-07/);
  await page.goto('/embed/?p=164924:../../search-index');
  await expect(page.getByText('This embed link is missing a program.')).toBeVisible();
});

test('compare shows the average net price until an income is picked', async ({ page }) => {
  await page.goto('/compare/?s=164924,152080');
  await page.locator('astro-island[component-url*="CompareGrid"]:not([ssr])').waitFor({ state: 'attached' });
  await expect(page.getByLabel('Family income for net price')).toHaveValue('-1');
  await expect(page.getByText('Average net price').first()).toBeVisible();
});

test('no page scrolls sideways on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone widths only');
  for (const path of [
    '/',
    '/schools/',
    SCHOOL,
    PROGRAM,
    '/majors/',
    RANKING,
    '/compare/?s=164924,152080,131496',
    '/explore/',
    '/states/ma/',
    '/docs/',
  ]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const [scroll, viewport] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scroll, path).toBeLessThanOrEqual(viewport);
  }
});

test('typing before the search box loads is kept', async ({ page }) => {
  // Hold the island's script back so the visitor types into the server-rendered box first.
  await page.route('**/_astro/HeroSearch*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    await route.continue();
  });
  await page.goto('/', { waitUntil: 'commit' });
  await page.getByLabel('Search for a college, major or state').fill('boston college');
  await expect(page.getByRole('option').filter({ hasText: 'Boston College' }).first()).toBeVisible({ timeout: 10000 });
});

test('pages work when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await page.goto(PROGRAM);
  const picker = page.getByRole('group', { name: 'Your family income' });
  await picker.scrollIntoViewIfNeeded();
  await page.locator('astro-island[component-url*="IncomePicker"]:not([ssr])').first().waitFor({ state: 'attached' });
  await picker.getByRole('button', { name: '$48-75K' }).click();
  await expect(page.getByText('Your net price per year')).toBeVisible();
  await page.locator('astro-island[component-url*="SaveButton"]:not([ssr])').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Save', exact: true }).first().click();
});
