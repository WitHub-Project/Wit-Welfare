import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

// 一時：Firefox で、ホームの見出しがあると axe の途中でページが落ちる原因を切り分ける（公開の前に消す）
const variants: Record<string, string> = {
  base: '',
  noWillChange: "document.querySelectorAll('.yh, .yh *').forEach((e) => { e.style.willChange = 'auto'; });",
  scrolledBar: "document.documentElement.dataset.hero = 'scrolled';",
  noTransform: "document.querySelectorAll('.yh-frame, .yh-img, .yh-text').forEach((e) => { e.style.transform = 'none'; });",
  noImg: "document.querySelector('.yh-img')?.remove();",
  noSticky: "document.querySelector('.yh-stage').style.position = 'relative';",
  noShadow: "document.querySelector('.yh-frame').style.boxShadow = 'none';",
  noHero: "document.querySelector('.yh')?.remove();",
};
for (const [name, js] of Object.entries(variants)) {
  test(`debug ${name}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await setupWithPatient(page);
    if (js) await page.evaluate(js);
    await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
    let crashed = false;
    try {
      await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    } catch (e) {
      crashed = true;
      console.info(`DEBUG ${name}: ${String(e).slice(0, 120)}`);
    }
    console.info(`DEBUG ${name}: crashed=${crashed}`);
    expect(true).toBe(true);
  });
}
