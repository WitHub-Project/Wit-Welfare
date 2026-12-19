import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { setupAdmin } from './fixtures';

/** 初めての画面まで進む。プライベートブラウズと推定された端末（WebKit など）では「このまま試す」を押す */
async function toSetup(page: Page, at?: string): Promise<void> {
  // 見出しの絵は開いたときの時刻で決まる（昼・夜）。時刻だけを決め、タイマーはそのまま動かす
  if (at) await page.clock.setFixedTime(new Date(at));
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
test('初めての画面のいちばん上に、写真入りの見出しを出す（P37-01。昼の絵）', async ({ page }, info) => {
  await toSetup(page, '2026-12-19T10:00:00+09:00');
  const h1 = page.getByRole('heading', { level: 1, name: /笑顔で寄り添う。/u });
  await expect(h1).toBeVisible();
  await expect(h1).toBeInViewport();
  await expect(page.locator('.yh-name')).toHaveText('寄り添いノート');
  await expect(page.locator('.yh-logo img')).toBeVisible();
  // ロゴは白い札に乗せない（P37-03）
  await expect(page.locator('.yh-logo')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect.poll(() => page.locator('.yh-logo img').evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(683);
  await expect(page.getByText(/デモ/u)).toHaveCount(0);
  // 絵はこのサイトの中から読む
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await img.evaluate((el) => new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/hero/day.webp');
  await expect(page.getByRole('link', { name: 'お役立ちナビを読む' })).toHaveAttribute('href', '/navi/');
  await shot(page, info, 'day');

  // 下へ進むと、見出しの文字が薄れる
  const room = await page.evaluate(() => document.querySelector('.yh')!.getBoundingClientRect().height - innerHeight);
  await page.evaluate((y) => scrollTo(0, y), Math.round(room * 0.45));
  await expect.poll(() => page.locator('.yh-text').evaluate((el) => Number(getComputedStyle(el).opacity))).toBeLessThan(0.7);

  // 「はじめる」で、使う方の登録へ移る
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'はじめる', exact: true }).click();
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeInViewport();
});

test('夜は、月の上で眠る絵にして、溶け込む色も夜に合わせる（P37-01）', async ({ page }, info) => {
  await toSetup(page, '2026-12-19T22:00:00+09:00');
  await expect(page.locator('section.yh')).toHaveAttribute('data-scene', 'night');
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  expect(await img.evaluate((el) => new URL((el as HTMLImageElement).currentSrc).pathname)).toBe('/hero/night.webp');
  await expect(page.locator('.yh-frame')).toHaveCSS('background-color', 'rgb(29, 34, 74)');
  await shot(page, info, 'night');
});

test('動きを減らす設定では、下へ進んでも文字を薄れさせない（P37-01）', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await toSetup(page);
  await page.evaluate(() => scrollTo(0, 300));
  await expect(page.locator('.yh-text')).toHaveCSS('opacity', '1');
});

test('登録済みの人のホームにも、写真入りの見出しを出す（P37-02。夜の絵）', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T22:00:00+09:00'));
  await setupAdmin(page);
  await expect(page.locator('html')).not.toHaveAttribute('data-hero', 'scrolled');
  const h2 = page.getByRole('heading', { level: 2, name: /笑顔で寄り添う。/u });
  await expect(h2).toBeVisible();
  await expect(h2).toBeInViewport();
  // サイト名とロゴは上部のヘッダーが受け持つ（見出しの中には出さない）。いちばん上では、ヘッダーの地を透かす
  await expect(page.locator('.yh-home .yh-bar')).toHaveCount(0);
  await expect(page.locator('[data-top-bar]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  // ヘッダーのロゴも白い札に乗せない（P37-03）
  await expect(page.locator('[data-top-bar] a:has(> img)')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await expect(page.locator('[data-top-bar] a:has(> img)')).toHaveCSS('box-shadow', 'none');
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await shot(page, info, 'home');

  // 下へ進むと、ヘッダーはふだんの地に戻る
  await page.evaluate(() => scrollTo(0, 200));
  await expect(page.locator('html')).toHaveAttribute('data-hero', 'scrolled');
  await expect(page.locator('[data-top-bar]')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');

  // 「はじめる」で、ホームの中身（聞き取り開始など）へ移る
  await page.evaluate(() => scrollTo(0, 0));
  await page.getByRole('button', { name: 'はじめる', exact: true }).click();
  await expect(page.getByRole('button', { name: /聞き取り開始/ })).toBeInViewport();
  // 中身の上端がヘッダーのすぐ下に来て、見出しの絵は少しも見えない（P37-04）
  const gap = () =>
    page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('[data-top-bar]')!.getBoundingClientRect().bottom;
      const hero = document.querySelector('.yh')!.getBoundingClientRect().bottom;
      return Math.round(hero - bar);
    });
  await expect.poll(gap).toBeLessThanOrEqual(1);
  await expect.poll(gap).toBeGreaterThanOrEqual(-1);
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await shot(page, info, 'home-start');

  // ほかの画面では、ヘッダーはふだんどおり
  await page.goto('./#/settings');
  await expect(page.getByRole('heading', { name: '設定', level: 1 })).toBeVisible();
  await expect(page.locator('.yh')).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveAttribute('data-hero', 'scrolled');
});

test('登録済みの人のホーム（昼の絵）（P37-02・P37-03）', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-12-19T10:00:00+09:00'));
  await setupAdmin(page);
  await expect(page.locator('section.yh')).toHaveAttribute('data-scene', 'day');
  const img = page.locator('.yh-img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
  // ヘッダーの地が透けきってから撮る（色の切り替えの途中を撮らない）
  await expect(page.locator('[data-top-bar]')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  await shot(page, info, 'home-day');
});
