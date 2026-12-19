import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

// 一時：Firefox で、ホームの見出しがあると axe（target-size）の途中でページが落ちる原因を切り分ける（公開の前に消す）
const variants: Record<string, string> = {
  base: '',
  noTitle: "document.querySelector('.yh-h1 .yh-nw')?.remove();",
  noKicker: "document.querySelector('.yh-kicker')?.remove();",
  noLead: "document.querySelector('.yh-lead')?.remove();",
  sansH: "document.querySelector('.yh-h1').style.fontFamily = 'sans-serif';",
  wrapTitle: "document.querySelector('.yh-nw').style.whiteSpace = 'normal';",
  smallH: "document.querySelector('.yh-h1').style.fontSize = '20px';",
};
for (const [name, js] of Object.entries(variants)) {
  test(`debug ${name}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await setupWithPatient(page);
    if (js) await page.evaluate(js);
    let crashed = false;
    try {
      await new AxeBuilder({ page }).withRules(['target-size']).analyze();
    } catch {
      crashed = true;
    }
    console.info(`DEBUG ${name}: crashed=${crashed}`);
  });
}
