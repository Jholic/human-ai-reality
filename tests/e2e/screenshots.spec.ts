/**
 * Report screenshots (run explicitly): npx playwright test --project=screenshots
 * Saves PNGs to docs/screenshots/. Not part of the regular test run.
 */
import { test, expect, type Page } from '@playwright/test';

const OUT = 'docs/screenshots';
const R01 = 'research/01-learning-paradox/';

async function settle(page: Page) {
  await page.addStyleTag({ content: '[data-reveal]{opacity:1!important;transform:none!important}' });
  await page.waitForTimeout(600);
}

async function hydrate(page: Page, scope: string) {
  const island = page.locator(`astro-island:has(${scope})`).first();
  await island.scrollIntoViewIfNeeded();
  await expect(island).not.toHaveAttribute('ssr', /.*/, { timeout: 15_000 });
}

const views = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, isMobile: false },
  { name: 'mobile', viewport: { width: 390, height: 844 }, isMobile: true },
];

for (const v of views) {
  test(`screenshots ${v.name} @screenshots`, async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: v.viewport, deviceScaleFactor: 1, isMobile: v.isMobile, hasTouch: v.isMobile });
    await ctx.addInitScript(() => localStorage.setItem('har-motion', 'off'));
    const page = await ctx.newPage();

    await page.goto('./');
    await settle(page);
    await page.screenshot({ path: `${OUT}/home-${v.name}.png` });
    await page.locator('#atlas-title').scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${OUT}/atlas-${v.name}.png` });

    await page.goto(R01);
    await settle(page);
    await page.screenshot({ path: `${OUT}/research01-top-${v.name}.png` });
    await hydrate(page, '[data-lab="learning"]');
    await page.locator('[data-lab="learning"] .hero-stats').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -120));
    await settle(page);
    await page.screenshot({ path: `${OUT}/research01-lab-${v.name}.png` });
    await hydrate(page, '[data-lab="transfer"]');
    const d = page.locator('[data-lab="transfer"]').getByLabel(/세대 간 기울기 변화 δ 직접 입력/);
    await d.fill('0.4');
    await d.press('Enter');
    await page.getByTestId('transfer-verdict').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, -80));
    await settle(page);
    await page.screenshot({ path: `${OUT}/research01-transfer-${v.name}.png` });

    await page.goto('about/');
    await settle(page);
    await page.screenshot({ path: `${OUT}/about-top-${v.name}.png` });
    await page.locator('#how-i-think').scrollIntoViewIfNeeded();
    await page.locator('.pnode[data-select="P05"]').click();
    await page.locator('#think-title').scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${OUT}/about-principles-${v.name}.png` });
    const flip = page.locator('.value-card [data-flip]').nth(1);
    if (await flip.isVisible()) await flip.click();
    await page.locator('#values-title').scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: `${OUT}/about-values-${v.name}.png` });

    await page.goto('for-ai/');
    await settle(page);
    await page.screenshot({ path: `${OUT}/for-ai-${v.name}.png` });
    await ctx.close();
  });
}
