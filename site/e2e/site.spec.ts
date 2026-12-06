import fs from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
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
  await expect(page.getByRole('link', { name: 'MIT', exact: true }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Remove' }).first().click();
  await expect(page).toHaveURL(/s=166683$/);
});

test('explore filters every program', async ({ page }) => {
  await page.goto('/explore/');
  await expect(page.getByText(/^Explore \/ [\d,]+ programs$/)).toBeVisible();
  await expect(page.getByText('Most pay for each dollar of debt')).toBeVisible();
  await page.getByLabel('Filter by college or major').fill('petroleum');
  await expect(page.locator('tbody tr').first()).toContainText(/Petroleum/);
});

test('unknown pages return the not found page', async ({ page }) => {
  const res = await page.goto('/schools/not-a-real-college-1/');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText("This page doesn't exist");
});

test('my list saves a college and opens it on the board', async ({ page }) => {
  await page.goto(SCHOOL);
  await page.locator('astro-island[component-url*="SaveButton"]:not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /My list, 1 saved/ }).click();
  await page.getByRole('dialog', { name: 'My list' }).getByRole('link', { name: 'Open my colleges' }).click();
  await expect(page).toHaveURL(/\/list\/$/);
  await expect(page.locator('table.dt').getByRole('link', { name: 'Boston College' })).toBeVisible();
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
  // A saved list fills the header with its count badge, its widest state.
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify(LIST));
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
    '/rankings/',
    '/rankings/schools/',
    '/compare/',
    '/list/',
    '/account/',
  ]) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const [scroll, viewport] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
    expect(scroll, path).toBeLessThanOrEqual(viewport);
  }
});

test('the search index loads on the first keystroke, not with the page', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => r.url().includes('search-index') && requests.push(r.url()));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  expect(requests).toHaveLength(0);
  await page.locator('main').getByRole('combobox').fill('stanford');
  await expect(page.locator('main').getByRole('option').first()).toBeVisible();
  expect(requests).toHaveLength(1);
});

test('pages pass automated accessibility checks', async ({ page, isMobile }) => {
  test.skip(isMobile, 'desktop covers the same markup');
  // Ten pages, each loaded and scanned: longer than the default per-test limit on CI runners.
  test.setTimeout(120_000);
  // A filled board with its detail open, so the interactive states are checked too.
  const admitted = LIST.map((i) => ({ ...i, status: 'admitted', offer: 20000, loans: 5500 }));
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify(admitted));
  for (const path of ['/', '/list/', SCHOOL, PROGRAM, '/majors/', RANKING, '/rankings/', '/compare/?s=164924,166683', '/explore/', '/states/ma/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    if (path === '/list/')
      await page
        .getByRole('button', { name: /Show details for/ })
        .first()
        .click();
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(
      violations.map((v) => `${v.id}: ${v.nodes[0].target.join(' ')}`),
      path,
    ).toEqual([]);
  }
});

test('search finds a major at a college, nicknames, and majors before colleges', async ({ page }) => {
  await page.goto('/');
  const box = page.locator('main').getByRole('combobox');
  const first = page.locator('main').getByRole('option').first();
  await box.fill('boston college economics');
  await expect(first).toContainText('Economics at Boston College');
  await box.fill('umich');
  await expect(first).toContainText('University of Michigan');
  await box.fill('nursing');
  await expect(first).toContainText('Registered Nursing');
});

test('no names are cut off on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone widths only');
  test.setTimeout(90_000);
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify(LIST));
  for (const path of ['/', SCHOOL, PROGRAM, '/majors/', RANKING, '/rankings/', '/rankings/schools/', '/states/ma/', '/schools/', '/list/']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    // Visible text shortened with an ellipsis: wrap it, or use a short name, instead.
    const cut = await page.evaluate(() =>
      [...document.querySelectorAll('body *')]
        .filter(
          (el) =>
            getComputedStyle(el).textOverflow === 'ellipsis' && (el as HTMLElement).offsetParent !== null && el.scrollWidth > el.clientWidth + 1,
        )
        .map((el) => el.textContent?.trim().slice(0, 60)),
    );
    expect(cut, path).toEqual([]);
  }
});

test('the save confirmation stays on screen on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone widths only');
  await page.goto(SCHOOL);
  await page.locator('astro-island[component-url*="SaveButton"]:not([ssr])').first().waitFor({ state: 'attached' });
  await page.getByRole('button', { name: /^Save/ }).first().click();
  const box = await page.getByRole('status').filter({ hasText: 'Added to My colleges' }).boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(box && box.x >= 0 && box.x + box.width <= width).toBe(true);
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

// Accounts and analytics, against a build with PUBLIC_ACCOUNTS=1 and PUBLIC_ANALYTICS=1 (as
// production and CI build it). The API itself is tested in api/; here it is mocked.
const ME = {
  email: 'student@example.com',
  signInWith: ['email'],
  createdAt: '2026-12-01T00:00:00Z',
  saved: [
    {
      key: 'school:166683',
      kind: 'school',
      name: 'Massachusetts Institute of Technology',
      sub: 'Cambridge, MA',
      url: '/schools/massachusetts-institute-of-technology-166683/',
      schoolId: 166683,
    },
  ],
  prefs: { income: 2 },
  compares: [{ name: 'Finalists', ids: [164924, 166683] }],
  share: null,
};

const LIST = [
  { key: 'school:164924', kind: 'school', name: 'Boston College', sub: 'Chestnut Hill, MA', url: SCHOOL, schoolId: 164924, at: 1 },
  {
    key: 'program:166683:1107',
    kind: 'program',
    name: 'Computer Science at MIT',
    sub: "Bachelor's",
    url: '/majors/',
    schoolId: 166683,
    status: 'applied',
    at: 1,
  },
];

test('the college board tracks status and aid offers against cost and pay', async ({ page }) => {
  await page.addInitScript((v) => !localStorage.getItem('saved-items') && localStorage.setItem('saved-items', v), JSON.stringify(LIST));
  await page.goto('/list/');
  const board = page.locator('table.dt');
  await expect(board.getByRole('link', { name: 'Boston College' })).toBeVisible();
  await expect(board.getByRole('link', { name: 'MIT' })).toBeVisible();
  await page.getByLabel('Status for Boston College').locator('visible=true').selectOption('admitted');
  await page.getByRole('button', { name: 'Show details for MIT' }).click();
  await page.getByLabel('Yearly cost from your aid offer').fill('12000');
  await page.getByLabel('Yearly cost from your aid offer').press('Enter');
  await expect(board.getByText('Your offer')).toBeVisible();
  await page.getByLabel('Loans per year in the offer').fill('5500');
  await page.getByLabel('Loans per year in the offer').press('Enter');
  await expect(board.getByText(/\$250 a month/)).toBeVisible();
  await expect(board.getByText('$12,000').first()).toBeVisible();
  const soon = new Date(Date.now() + 10 * 86_400_000);
  const due = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, '0')}-${String(soon.getDate()).padStart(2, '0')}`;
  await page.getByRole('button', { name: 'Hide details for MIT' }).click();
  await page.getByRole('button', { name: 'Show details for Boston College' }).click();
  await page.getByLabel('Status for Boston College').locator('visible=true').selectOption('applying');
  await page.getByLabel('Application deadline').fill(due);
  await expect(page.getByText('Next deadline')).toBeVisible();
  await expect(page.locator('table.dt').getByText(/in 10 days/)).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('saved-items') ?? '[]'));
  expect(saved.find((i: { key: string }) => i.key === 'school:164924')).toMatchObject({ status: 'applying', due });
  expect(saved.find((i: { key: string }) => i.key === 'program:166683:1107').offer).toBe(12000);
  await expect(page.getByText('Best value')).toBeVisible();
});

test('the profile personalizes the board: major pay, out-of-state cost and fit', async ({ page }) => {
  const michigan = {
    key: 'school:170976',
    kind: 'school',
    name: 'University of Michigan',
    sub: 'Ann Arbor, MI',
    url: '/schools/',
    schoolId: 170976,
    at: 1,
  };
  await page.addInitScript(
    (v) => {
      localStorage.setItem('saved-items', v);
      localStorage.setItem('home-state', 'MA');
      localStorage.setItem('sat-score', '1300');
      localStorage.setItem('intended-major', JSON.stringify({ id: '1107', name: 'Computer Science' }));
    },
    JSON.stringify([michigan]),
  );
  await page.goto('/list/');
  const row = page.locator('table.dt tbody tr').first();
  await expect(row).toContainText('Computer and Information Sciences'); // Michigan files computer science under 1101
  await expect(row).toContainText('Out of state');
  await expect(page.locator('.fit').locator('visible=true').first()).toBeVisible();
  await page.getByRole('button', { name: 'Your profile' }).click();
  await page.getByLabel('Home state').selectOption('MI');
  await expect(row).not.toContainText('Out of state');
  expect(await page.evaluate(() => localStorage.getItem('home-state'))).toBe('MI');
});

test('compare uses the profile: out-of-state price, fit and the major pinned on top', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('home-state', 'MA');
    localStorage.setItem('sat-score', '1450');
    localStorage.setItem('intended-major', JSON.stringify({ id: '1107', name: 'Computer Science' }));
  });
  await page.goto('/compare/?s=164924,170976');
  await expect(page.getByText(/with out-of-state tuition/).first()).toBeVisible();
  await expect(page.getByText('Your fit, SAT 1450')).toBeVisible();
  await expect(page.getByRole('button', { name: /Your major/ })).toBeVisible();
});

test('college pages show the price, fit and major pay for the reader', async ({ page }) => {
  await page.goto(SCHOOL);
  await expect(page.getByRole('button', { name: 'Add your profile' })).toBeVisible();
  await page.evaluate(() => {
    localStorage.setItem('income-bracket', '3');
    localStorage.setItem('sat-score', '1420');
    localStorage.setItem('intended-major', JSON.stringify({ id: '2701', name: 'Mathematics' }));
  });
  await page.reload();
  await expect(page.getByText('Your price, $75-110K income')).toBeVisible();
  await expect(page.getByText('Your fit')).toBeVisible();
  await expect(page.getByRole('link', { name: /Your major: Mathematics/ })).toBeVisible();
});

test('program pages show the same major at the other colleges on the list', async ({ page }) => {
  const michigan = { key: 'school:170976', kind: 'school', name: 'University of Michigan', sub: '', url: '/schools/', schoolId: 170976, at: 1 };
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify([michigan]));
  await page.goto('/schools/boston-college-164924/computer-science-11-07/');
  await expect(page.getByRole('link', { name: /Same major, Michigan/ })).toBeVisible();
});

test('each college on the board can show a different major', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify([LIST[0]]));
  await page.goto('/list/');
  await page.getByRole('button', { name: 'Show details for Boston College' }).click();
  await page.getByLabel('Major to compare here').selectOption({ label: 'Economics' });
  await expect(page.locator('table.dt tbody tr').first()).toContainText('Economics');
});

test('an empty board can start from examples', async ({ page }) => {
  await page.goto('/list/');
  await page.getByRole('button', { name: 'Try it with four examples' }).click();
  await expect(page.locator('table.dt tbody tr')).toHaveCount(4);
  expect(JSON.parse((await page.evaluate(() => localStorage.getItem('saved-items'))) ?? '[]')).toHaveLength(4);
});

test('the board suggests similar colleges to add', async ({ page }) => {
  await page.addInitScript((v) => !localStorage.getItem('saved-items') && localStorage.setItem('saved-items', v), JSON.stringify([LIST[0]]));
  await page.goto('/list/');
  await expect(page.getByRole('heading', { name: 'You might also compare' })).toBeVisible();
  await page.getByRole('button', { name: 'Add to my colleges' }).first().click();
  await expect(page.locator('table.dt tbody tr')).toHaveCount(2);
});

test('two admitted colleges line up side by side, and one can be committed', async ({ page }) => {
  const admitted = LIST.map((i) => ({ ...i, status: 'admitted' }));
  await page.addInitScript((v) => !localStorage.getItem('saved-items') && localStorage.setItem('saved-items', v), JSON.stringify(admitted));
  await page.goto('/list/');
  await expect(page.getByRole('heading', { name: 'Your admitted colleges, side by side' })).toBeVisible();
  await page.getByRole('button', { name: 'Commit here' }).first().click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('saved-items') ?? '[]'));
  expect(saved.filter((i: { status: string }) => i.status === 'committed')).toHaveLength(1);
});

test('upcoming deadlines download as a calendar file', async ({ page }) => {
  const due = { ...LIST[0], due: '2099-01-05', status: 'applying' };
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify([due]));
  await page.goto('/list/');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Add deadlines to calendar' }).click()]);
  expect(download.suggestedFilename()).toBe('college-deadlines.ics');
});

test('compare starts from the colleges on the list', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify(LIST));
  await page.goto('/compare/');
  await page.getByRole('button', { name: 'Compare my colleges' }).click();
  await expect(page).toHaveURL(/\?s=\d+,\d+/);
});

test('the application checklist saves each step and shows progress', async ({ page }) => {
  await page.addInitScript((v) => !localStorage.getItem('saved-items') && localStorage.setItem('saved-items', v), JSON.stringify([LIST[0]]));
  await page.goto('/list/');
  await page.getByRole('button', { name: 'Show details for Boston College' }).click();
  await page.getByLabel('Essays').check();
  await page.getByLabel('FAFSA').check();
  await expect(page.getByText('2 of 6 done').locator('visible=true').first()).toBeVisible();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('saved-items') ?? '[]'));
  expect(saved[0].done).toEqual(['essays', 'fafsa']);
});

test('the board counts colleges and programs', async ({ page }) => {
  await page.addInitScript((v) => localStorage.setItem('saved-items', v), JSON.stringify(LIST));
  await page.goto('/list/');
  await expect(page.getByText('1 college, 1 program')).toBeVisible();
});

test('a shared list opens read-only', async ({ page }) => {
  await page.route('**/api/share**', (route) => route.fulfill({ json: { items: LIST, income: 1 } }));
  await page.goto('/list/?shared=abcdefghijklmnopqrstuvwx');
  await expect(page.getByText('Shared list')).toBeVisible();
  await expect(page.locator('table.dt').getByRole('link', { name: 'Boston College' })).toBeVisible();
  await expect(page.locator('select.status')).toHaveCount(0);
});

test('analytics sends an anonymous page view', async ({ page }) => {
  await page.route('**/api/events', (route) => route.fulfill({ status: 204 }));
  const sent = page.waitForRequest((r) => r.url().endsWith('/api/events') && r.method() === 'POST', { timeout: 10000 });
  await page.goto('/majors/');
  const body = (await sent).postDataJSON() as { sid: string; consent: string; events: { n: string; p: string }[] };
  expect(body.sid).toMatch(/^[\w-]{8,40}$/);
  expect(body.events[0]).toMatchObject({ n: 'page_view', p: '/majors/' });
});

test('privacy choices turn analytics off', async ({ page }) => {
  await page.goto('/docs/');
  await page.locator('astro-island[component-url*="PrivacyChoices"]:not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Privacy choices' }).click();
  await page.getByRole('button', { name: 'Turn all off' }).click();
  expect(await page.evaluate(() => localStorage.getItem('privacy-choices'))).toBe('{"analytics":false,"ads":false}');
  let sent = false;
  await page.route('**/api/events', (route) => ((sent = true), route.fulfill({ status: 204 })));
  await page.goto('/majors/');
  await page.waitForTimeout(4500);
  expect(sent).toBe(false);
});

test('sign in sends an email code, then signs in with it', async ({ page }) => {
  await page.route('**/api/auth/config', (route) => route.fulfill({ json: { providers: ['google'] } }));
  const posts: { url: string; body: unknown }[] = [];
  await page.route(
    '**/api/auth/email',
    (route) => (posts.push({ url: 'email', body: route.request().postDataJSON() }), route.fulfill({ json: { pending: 'p1' } })),
  );
  await page.route('**/api/auth/code', (route) => {
    const body = route.request().postDataJSON() as { code: string };
    posts.push({ url: 'code', body });
    return body.code === '123456'
      ? route.fulfill({ json: {}, headers: { 'set-cookie': 'ce_user=1; Path=/' } })
      : route.fulfill({ status: 400, json: { error: "That code isn't right. Check the email and try again.", pending: 'p2' } });
  });
  await page.goto(SCHOOL);
  await page.locator('astro-island[component-url*="AccountButton"]:not([ssr])').waitFor({ state: 'attached' });
  await page.getByRole('button', { name: 'Sign in' }).click();
  const dialog = page.getByRole('dialog', { name: 'Sign in' });
  await expect(dialog.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
  await dialog.getByLabel('Email address').fill('student@example.com');
  await expect(dialog.getByRole('button', { name: 'Email me a code' })).toBeDisabled();
  await dialog.getByLabel(/I'm 13 or older/).check();
  await dialog.getByRole('button', { name: 'Email me a code' }).click();
  await expect(dialog.getByText('We sent a code to')).toBeVisible();
  await expect(dialog.locator('input[type=password]')).toHaveCount(0);
  await dialog.getByLabel('Code from the email').fill('000000');
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await expect(dialog.getByRole('alert')).toHaveText(/isn't right/);
  await dialog.getByLabel('Code from the email').fill('123456');
  await dialog.getByRole('button', { name: 'Sign in' }).click();
  await page.waitForLoadState('load');
  expect(posts).toEqual([
    { url: 'email', body: { email: 'student@example.com' } },
    { url: 'code', body: { pending: 'p1', code: '000000' } },
    { url: 'code', body: { pending: 'p2', code: '123456' } },
  ]);
});

test('a signed-in account merges My list and shows the account page', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'ce_user', value: '1', url: baseURL! }]);
  const writes: { method: string; url: string; body: unknown }[] = [];
  await page.route('**/api/me', (route) =>
    route.request().method() === 'GET'
      ? route.fulfill({ json: ME })
      : (writes.push({ method: 'DELETE', url: '/api/me', body: null }), route.fulfill({ status: 204 })),
  );
  await page.route('**/api/me/**', (route) => {
    writes.push({ method: route.request().method(), url: route.request().url(), body: route.request().postDataJSON() });
    return route.fulfill({ status: 204 });
  });
  await page.goto('/account/');
  await expect(page.getByText('student@example.com').first()).toBeVisible();
  await expect(page.getByRole('link', { name: /^MIT / })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Finalists' })).toHaveAttribute('href', '/compare/?s=164924,166683');
  await expect(page.getByLabel('Family income').first()).toHaveValue('2');
  expect(await page.evaluate(() => localStorage.getItem('income-bracket'))).toBe('2');
  await page.getByLabel('Home state').selectOption('MA');
  await expect.poll(() => writes.find((w) => w.url.endsWith('/api/me/prefs'))?.body).toEqual({ state: 'MA' });
  await page.getByRole('button', { name: 'Delete account' }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect.poll(() => writes.some((w) => w.method === 'DELETE')).toBe(true);
});
