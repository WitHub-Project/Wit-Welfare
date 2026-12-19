import AxeBuilder from '@axe-core/playwright';
import { test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

// 一時：Firefox で、ホームの見出しがあると axe（target-size）の途中でページが落ちる原因を切り分ける（公開の前に消す）
const variants: Record<string, string> = {
  base: '',
  noWillChange: "document.querySelectorAll('.yh *').forEach((e) => { e.style.willChange = 'auto'; }); document.querySelector('.yh-frame').style.willChange = 'auto';",
  noTextShadow: "document.querySelectorAll('.yh *').forEach((e) => { e.style.textShadow = 'none'; e.style.boxShadow = 'none'; });",
  noGo: "document.querySelector('.yh-go')?.remove();",
  noH: "document.querySelector('.yh-h1')?.remove(); document.querySelector('.yh-lead')?.remove();",
  staticBody: "document.querySelector('.yh-body').style.position = 'static';",
  noFrameOverflow: "document.querySelector('.yh-frame').style.overflow = 'visible'; document.querySelector('.yh-stage').style.overflow = 'visible';",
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
