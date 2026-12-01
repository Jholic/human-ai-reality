import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs';

const R01 = 'research/01-learning-paradox/';

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** Islands use client:visible; wait until Astro has hydrated the one containing `scope`. */
async function ready(page: Page, scope: string) {
  const island = page.locator(`astro-island:has(${scope})`).first();
  await island.scrollIntoViewIfNeeded();
  await expect(island).not.toHaveAttribute('ssr', /.*/, { timeout: 15_000 });
}

async function setNumber(page: Page, scope: string, label: RegExp, value: string) {
  await ready(page, scope);
  const input = page.locator(scope).getByLabel(label).first();
  await input.fill(value);
  await input.press('Enter');
}

test.describe('home', () => {
  test('renders, atlas selects topics by click and keyboard, no console errors', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('./');
    await expect(page.locator('h1')).toContainText('HUMAN');
    await expect(page.locator('[data-panel="HAR-01"]')).toBeVisible();
    await page.locator('.node[data-select="HAR-05"]').click();
    await expect(page.locator('[data-panel="HAR-05"]')).toBeVisible();
    await expect(page.locator('[data-panel="HAR-01"]')).toBeHidden();
    await page.locator('.node[data-select="HAR-05"]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('.node[aria-pressed="true"]')).toHaveCount(1);
    await expect(page.locator('.topic-list li')).toHaveCount(10);
    expect(errors).toEqual([]);
  });

  test('featured graph can be switched without motion', async ({ page }) => {
    await page.goto('./');
    await page.locator('[data-morph] [data-state="new"]').click();
    await expect(page.locator('[data-morph] svg')).toHaveClass(/state-new/);
  });
});

test.describe('research list', () => {
  test('search, status filter, empty state and reset', async ({ page }) => {
    await page.goto('research/');
    await expect(page.locator('[data-results] > li:visible')).toHaveCount(10);
    await page.locator('#q').fill('transfer');
    await expect(page.locator('[data-results] > li:visible')).toHaveCount(2);
    await page.locator('#q').fill('zzzz-not-a-topic');
    await expect(page.locator('[data-empty]')).toBeVisible();
    await page.locator('[data-reset]').click();
    await expect(page.locator('[data-results] > li:visible')).toHaveCount(10);
    await page.getByLabel('계획됨').check();
    await expect(page.locator('[data-results] > li:visible')).toHaveCount(9);
  });
});

test.describe('research 01 labs', () => {
  test('default values, slider keyboard, numeric input, reset', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto(R01);
    const lab = '[data-lab="learning"]';
    await page.locator(lab).scrollIntoViewIfNeeded();
    await expect(page.getByTestId('info-ratio')).toHaveText('0.04');
    await expect(page.getByTestId('se-ratio')).toHaveText('5×');
    await setNumber(page, lab, /입력 산포 s_new 직접 입력/, '0.1');
    await expect(page.getByTestId('info-ratio')).toHaveText('0.01');
    await expect(page.getByTestId('se-ratio')).toHaveText('10×');
    // The same shared value drives Scene 04 once that island is on screen and hydrated.
    await ready(page, '[data-lab="cost"]');
    await expect(page.getByTestId('cost-ratio')).toHaveText('×100');
    await page.locator(lab).scrollIntoViewIfNeeded();
    const nSlider = page.locator(lab).locator('input[type="range"]').first();
    await nSlider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.locator(lab).getByLabel(/표본 수 n 직접 입력/)).toHaveValue('121');
    await page.locator(lab).getByRole('button', { name: /Reset/ }).click();
    await expect(page.getByTestId('info-ratio')).toHaveText('0.04');
    await expect(page.locator(lab).getByLabel(/표본 수 n 직접 입력/)).toHaveValue('120');
    expect(errors).toEqual([]);
  });

  test('rejects invalid input without changing results', async ({ page }) => {
    await page.goto(R01);
    const lab = '[data-lab="learning"]';
    await setNumber(page, lab, /관측 잡음 σ 직접 입력/, '0');
    await expect(page.locator(lab).getByRole('alert').first()).toBeVisible();
    await expect(page.getByTestId('info-ratio')).toHaveText('0.04');
  });

  test('downloaded CSV reproduces the slope shown in the table', async ({ page }) => {
    await page.goto(R01);
    const lab = page.locator('[data-lab="learning"]');
    await setNumber(page, '[data-lab="learning"]', /표본 수 n 직접 입력/, '200');
    await expect(page.getByTestId('lab-table')).toContainText('구세대');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByTestId('dl-csv').click()]);
    const csv = fs
      .readFileSync((await dl.path()) as string, 'utf8')
      .trim()
      .split('\n');
    expect(csv.length).toBe(201);
    const head = csv[0]!.split(',');
    const xi = head.indexOf('x_new');
    const yi = head.indexOf('y_new');
    const rows = csv.slice(1).map((l) => l.split(','));
    const x = rows.map((r) => Number(r[xi]));
    const y = rows.map((r) => Number(r[yi]));
    const mx = x.reduce((a, b) => a + b) / x.length;
    const my = y.reduce((a, b) => a + b) / y.length;
    let sxx = 0;
    let sxy = 0;
    x.forEach((v, i) => {
      sxx += (v - mx) ** 2;
      sxy += (v - mx) * (y[i]! - my);
    });
    const slope = (sxy / sxx).toFixed(4);
    const shown = await lab.getByTestId('lab-table').locator('tbody tr').first().locator('td').nth(1).textContent();
    expect(shown?.trim()).toBe(slope);
    expect(rows[0]![head.indexOf('seed')]).toBe('42');
    const [dj] = await Promise.all([page.waitForEvent('download'), page.getByTestId('dl-json').click()]);
    const json = JSON.parse(fs.readFileSync((await dj.path()) as string, 'utf8'));
    expect(json.params.n).toBe(200);
    expect(json.model.generatorVersion).toBe('1.0.0');
  });

  test('Monte Carlo panel shows coverage', async ({ page }) => {
    await page.goto(R01);
    await ready(page, '[data-lab="learning"]');
    await page.getByRole('button', { name: /Monte Carlo 400회 실행/ }).click();
    await expect(page.locator('#mc-panel')).toContainText('coverage');
  });

  test('transfer lab shows failure when the invariance assumption is violated', async ({ page }) => {
    await page.goto(R01);
    const t = '[data-lab="transfer"]';
    await page.locator(t).scrollIntoViewIfNeeded();
    await expect(page.getByTestId('transfer-verdict')).toContainText('도움이 되는');
    await setNumber(page, t, /세대 간 기울기 변화 δ 직접 입력/, '0.5');
    await expect(page.getByTestId('transfer-verdict')).toContainText('전이 실패');
    await expect(page.getByTestId('method-C')).toHaveClass(/is-fail/);
  });

  test('claim deep link lands on the claim', async ({ page }) => {
    await page.goto(`${R01}#claim-har-01-c003`);
    await expect(page.locator('#claim-har-01-c003')).toBeInViewport();
  });
});

test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('research 01 core content, formulas, default results and downloads are present', async ({ page }) => {
    await page.goto(R01);
    await expect(page.locator('h1')).toContainText('역설');
    await expect(page.locator('math').first()).toBeAttached();
    await expect(page.locator('.static-results').first()).toContainText('0.04');
    await expect(page.getByTestId('info-ratio')).toHaveText('0.04');
    await expect(page.locator('a[href$="default-data.csv"]').first()).toBeAttached();
    await expect(page.locator('#claim-har-01-c001')).toBeVisible();
  });
  test('home atlas list and manifesto are visible', async ({ page }) => {
    await page.goto('./');
    await expect(page.locator('.topic-list a')).toHaveCount(10);
    await expect(page.locator('.manifesto .step').first()).toBeVisible();
  });
});

test.describe('settings and motion', () => {
  test('motion toggle and light theme persist', async ({ page }) => {
    await page.goto('./');
    await page.locator('[data-setting="motion"]').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await page.locator('[data-setting="theme"]').first().click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });
  test('reduced motion shows reveal content immediately', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await ctx.newPage();
    await page.goto('./');
    await expect(page.locator('html')).toHaveAttribute('data-motion', 'off');
    const op = await page
      .locator('.manifesto .step')
      .last()
      .evaluate((el) => getComputedStyle(el).opacity);
    expect(op).toBe('1');
    await ctx.close();
  });
});

test.describe('machine-readable files and errors', () => {
  test('static endpoints respond with content', async ({ request }) => {
    const idx = await request.get('knowledge/index.json');
    expect(idx.status()).toBe(200);
    const j = await idx.json();
    expect(j.topics).toHaveLength(10);
    const llms = await request.get('llms.txt');
    expect(await llms.text()).toMatch(/^# Human × AI × Reality\n/);
    const csv = await request.get('knowledge/experiments/01/default-data.csv');
    expect((await csv.text()).split('\n')[0]).toContain('x_old');
    expect((await request.get('knowledge/topics/01-learning-paradox.md')).status()).toBe(200);
    expect((await request.get('sitemap.xml')).status()).toBe(200);
    expect((await request.get('rss.xml')).status()).toBe(200);
  });
  test('unknown page returns the 404 page', async ({ page }) => {
    const res = await page.goto('research/99-does-not-exist/');
    expect(res?.status()).toBe(404);
    await expect(page.locator('h1')).toContainText('찾을 수 없습니다');
  });
});

const AXE_PAGES = ['./', 'research/', R01, 'research/05-ambition/', 'timeline/', 'method/', 'about/', 'for-ai/', 'knowledge/experiments/01/'];
for (const theme of ['dark', 'light'] as const) {
  test.describe(`accessibility (${theme})`, () => {
    for (const p of AXE_PAGES) {
      test(`axe: ${p}`, async ({ page }) => {
        await page.addInitScript((t) => {
          localStorage.setItem('har-theme', t);
          localStorage.setItem('har-motion', 'off');
        }, theme);
        await page.goto(p);
        await page.waitForTimeout(300);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
        const summary = r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} — ${v.nodes[0]?.target.join(' ')}`);
        expect(summary).toEqual([]);
      });
    }
  });
}

test.describe('mobile @mobile', () => {
  for (const p of ['./', 'research/', R01, 'timeline/', 'for-ai/', 'method/', 'about/']) {
    test(`no horizontal overflow at 360px: ${p} @mobile`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await page.goto(p);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow).toBeLessThanOrEqual(0);
      await ctx.close();
    });
  }
  test('menu opens and closes with state @mobile', async ({ page }) => {
    await page.goto('./');
    const btn = page.locator('[data-menu-toggle]');
    await expect(btn).toBeVisible();
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
    await btn.click();
    await expect(btn).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#site-menu').getByRole('link', { name: /Research/ })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(btn).toHaveAttribute('aria-expanded', 'false');
  });
  for (const p of ['./', R01, 'for-ai/', 'about/']) {
    test(`axe on mobile: ${p} @mobile`, async ({ page }) => {
      await page.goto(p);
      await page.waitForTimeout(300);
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect(r.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.length} — ${v.nodes[0]?.target.join(' ')}`)).toEqual([]);
    });
  }
  test('lab works with touch-sized viewport @mobile', async ({ page }) => {
    await page.goto(R01);
    await setNumber(page, '[data-lab="learning"]', /입력 산포 s_new 직접 입력/, '0.5');
    await expect(page.getByTestId('info-ratio')).toHaveText('0.25');
  });
});

test.describe('about page', () => {
  test('constellation, principles, values, loop and domain filter work by mouse and keyboard', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('about/');
    await expect(page.locator('h1')).toContainText('I explore possibilities');
    await expect(page.locator('#concept-science')).toBeVisible();
    await page.locator('.concept[data-select="systems"]').click();
    await expect(page.locator('#concept-systems')).toBeVisible();
    await expect(page.locator('#concept-science')).toBeHidden();
    await page.locator('.concept[data-select="systems"]').press('ArrowRight');
    await expect(page.locator('#concept-intelligence')).toBeVisible();
    await expect(page.locator('#concept-creation')).toContainText('계획 — 결과 없음');

    await page.locator('.pnode[data-select="P03"]').click();
    await expect(page.locator('#p03')).toBeVisible();
    await expect(page.locator('#p01')).toBeHidden();
    await expect(page.locator('#p03')).toContainText('가상 예시');
    await page.locator('[data-expand="principle"]').click();
    await expect(page.locator('.principle:visible')).toHaveCount(6);

    const card = page.locator('.value-card').first();
    await card.locator('[data-flip]').click();
    await expect(card).toHaveClass(/is-flipped/);

    await page.locator('.lnode[data-select="reality"]').click();
    await expect(page.locator('#step-reality')).toContainText('아직 실제 기록 없음');
    await page.locator('.lnode[data-select="decision"]').click();
    await expect(page.locator('#step-decision a').first()).toHaveText('DEC-0001');
    await expect(page.locator('#step-learning')).toContainText('EVT-0015');

    await page.locator('.domain[data-filter="economics-value"]').click();
    await expect(page.locator('.work:visible')).toHaveCount(5);
    await expect(page.locator('.work:visible .rel').first()).toContainText('계획');
    await page.locator('.domain[data-filter=""]').click();
    await expect(page.locator('.work:visible')).toHaveCount(11);
    expect(errors).toEqual([]);
  });

  test('profile files are served and keep the name unpublished', async ({ request }) => {
    const md = await request.get('knowledge/profile.md');
    expect(md.status()).toBe(200);
    expect(await md.text()).toContain('Self-described profile');
    const j = await (await request.get('knowledge/profile.json')).json();
    expect(j.display_name).toBeUndefined();
    expect(j.disclosure.employer).toBe('not-published');
    expect((await (await request.get('knowledge/index.json')).json()).profile.markdown).toBe('knowledge/profile.md');
  });
});

test.describe('about without JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('every panel and both value meanings are readable', async ({ page }) => {
    await page.goto('about/');
    await expect(page.locator('.concept-panel')).toHaveCount(5);
    for (const id of ['science', 'systems', 'intelligence', 'creation', 'reality']) await expect(page.locator(`#concept-${id}`)).toBeVisible();
    for (const id of ['p01', 'p02', 'p03', 'p04', 'p05', 'p06']) await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator('.vc-now').first()).toBeVisible();
    await expect(page.locator('.vc-then').first()).toBeVisible();
    await expect(page.locator('.work')).toHaveCount(11);
  });
});
