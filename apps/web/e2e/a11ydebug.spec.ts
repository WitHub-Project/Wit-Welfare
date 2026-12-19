import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

// 一時：Firefox で、ホームの見出しがあると axe の途中でページが落ちる原因を切り分ける（公開の前に消す）
const variants: Record<string, string> = {
  base: '',
  noHero: "document.querySelector('.yh')?.remove();",
  noImg: "document.querySelector('.yh-pic')?.remove();",
  noShade: "document.querySelector('.yh-shade')?.remove();",
  noText: "document.querySelector('.yh-body')?.remove();",
  noHomeAttr: "delete document.documentElement.dataset.heroHome;",
  flat: "const y = document.querySelector('.yh'); y.style.height = 'auto'; y.style.marginTop = '0'; document.querySelector('.yh-stage').style.position = 'relative';",
  noSvg: "document.querySelector('.yh-btn svg')?.remove();",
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
    } catch {
      crashed = true;
    }
    console.info(`DEBUG ${name}: crashed=${crashed}`);
  });
}

test('debug rules', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await setupWithPatient(page);
  const rules = ['color-contrast', 'region', 'scrollable-region-focusable', 'target-size', 'image-alt', 'heading-order'];
  for (const r of rules) {
    let crashed = false;
    try {
      await new AxeBuilder({ page }).withRules([r]).analyze();
    } catch {
      crashed = true;
    }
    console.info(`DEBUG rule ${r}: crashed=${crashed}`);
    if (crashed) break;
  }
});
