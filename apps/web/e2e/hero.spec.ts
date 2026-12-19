import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** 初めての画面まで進む。プライベートブラウズと推定された端末（WebKit など）では「このまま試す」を押す */
async function toSetup(page: Page): Promise<void> {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  await page.goto('./');
  const tryAnyway = page.getByRole('button', { name: /このまま試す/ });
  const setupTitle = page.getByRole('heading', { name: '使う方の登録' });
  await expect(tryAnyway.or(setupTitle)).toBeVisible({ timeout: 60_000 });
  if (await tryAnyway.isVisible()) await tryAnyway.click();
  await expect(setupTitle).toBeVisible({ timeout: 60_000 });
}

/** 画面のイメージ（確認用）。スマホ・パソコン・iPad の3つだけ、見えている範囲を撮る */
async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  if (!['mobile', 'chromium', 'webkit'].includes(info.project.name)) return;
  await page.screenshot({ path: `test-results/screens/hero-${info.project.name}-${name}.jpg`, type: 'jpeg', quality: 82, scale: 'css' });
}

/**
 * トップの写真入りの見出し（P37-01・ADR-0024）：大家さんになる前にと同じ作り。サイト名・ロゴ・見出し・説明・2つのボタン。
 * 下へ進むと文字が薄れ、「はじめる」で使う方の登録へ移る
 */
test('初めての画面のいちばん上に、写真入りの見出しを出す（P37-01）', async ({ page }, info) => {
  await toSetup(page);
  const h1 = page.getByRole('heading', { level: 1, name: /正すより、\s*気持ちに寄り添う。/u });
  await expect(h1).toBeVisible();
  await expect(h1).toBeInViewport();
  await expect(page.locator('.yh-name')).toHaveText('寄り添いノート');
  await expect(page.locator('.yh-logo img')).toBeVisible();
  await expect(page.getByText(/デモ/u)).toHaveCount(0);
  // 絵はこのサイトの中から読む
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await img.evaluate((el) => new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/hero/hero.webp');
  await expect(page.getByRole('link', { name: 'お役立ちナビを読む' })).toHaveAttribute('href', '/navi/');
  await shot(page, info, '1-top');

  // 下へ進むと、見出しの文字が薄れる
  const room = await page.evaluate(() => document.querySelector('.yh')!.getBoundingClientRect().height - innerHeight);
  await page.evaluate((y) => scrollTo(0, y), Math.round(room * 0.45));
  await expect.poll(() => page.locator('.yh-text').evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.7);
  await shot(page, info, '2-scroll');

  // 「はじめる」で、使う方の登録へ移る
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'はじめる', exact: true }).click();
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeInViewport();
});

test('動きを減らす設定では、動かない絵にして、文字も薄れさせない（P37-01）', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toSetup(page);
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toContain('/hero/hero-still.webp');
  await page.evaluate(() => scrollTo(0, 300));
  await expect(page.locator('.yh-text')).toHaveCSS('opacity', '1');
});
