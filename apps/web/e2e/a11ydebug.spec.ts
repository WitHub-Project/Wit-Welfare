import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

// 一時：Firefox で、ホームの見出しがあると axe の途中でページが落ちる件の避け方を試す（公開の前に消す）
type V = { pre?: (p: import('@playwright/test').Page) => Promise<void>; exclude?: string };
const variants: Record<string, V> = {
  base: {},
  excludeHero: { exclude: '.yh' },
  excludeBody: { exclude: '.yh-body' },
  scrolled: { pre: async (p) => { await p.getByRole('button', { name: 'はじめる', exact: true }).click(); await p.waitForTimeout(800); } },
  bottom: { pre: async (p) => { await p.evaluate(() => scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(500); } },
  noBottomNav: { pre: async (p) => { await p.evaluate(() => document.querySelector('nav[aria-label="メニュー"]')?.remove()); } },
  noTopBar: { pre: async (p) => { await p.evaluate(() => document.querySelector('[data-top-bar]')?.remove()); } },
};
for (const [name, v] of Object.entries(variants)) {
  test(`debug ${name}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await setupWithPatient(page);
    if (v.pre) await v.pre(page);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    let crashed = false;
    try {
      const b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
      if (v.exclude) b.exclude(v.exclude);
      await b.analyze();
    } catch {
      crashed = true;
    }
    console.info(`DEBUG ${name}: crashed=${crashed}`);
  });
}
