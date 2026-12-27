import { expect, test, type Page } from '@playwright/test';

/** 初めての画面まで進む。プライベートブラウズと推定された端末（WebKit など）では「このまま試す」を押す */
async function toSetup(page: Page): Promise<void> {
  const tryAnyway = page.getByRole('button', { name: /このまま試す/ });
  const setupTitle = page.getByRole('heading', { name: '使う方の登録' });
  await expect(tryAnyway.or(setupTitle)).toBeVisible({ timeout: 60_000 });
  if (await tryAnyway.isVisible()) {
    // プライベートブラウズの案内のあいだは、紹介文を残す
    await expect(page.locator('#seo-intro')).toHaveCount(1);
    await tryAnyway.click();
  }
  await expect(setupTitle).toBeVisible({ timeout: 60_000 });
}

/**
 * 検索向けのページ（P35-01〜03、ADR-0022）：記事ごとの静的なページ、トップの紹介文、構造化データ、サイトマップ
 */
test('記事ごとのページが、アプリを読み込まずに本文と構造化データを出す（P35-01・P35-03）', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  const requests: string[] = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  await page.goto('./navi/daily/');

  await expect(page).toHaveTitle(/｜寄り添いノート$/u);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', /\/navi\/daily\/$/u);
  const ld = await page.locator('script[type="application/ld+json"]').textContent();
  const types = (JSON.parse(ld ?? '{}') as { '@graph': { '@type': string }[] })['@graph'].map((n) => n['@type']);
  expect(types).toEqual(['Article', 'Organization', 'BreadcrumbList']);
  // アプリ本体（content.json・スクリプト）は読み込まない
  expect(requests.filter((p) => p.endsWith('.js') || p.endsWith('content.json'))).toEqual([]);

  // ほかの記事・一覧・アプリへ移れる
  await page.getByRole('link', { name: '寄り添いノートを開く' }).first().click();
  await toSetup(page);
});

test('記事の一覧とサイトマップがある（P35-01・P35-03）', async ({ page, request }) => {
  await page.goto('./navi/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('main a[href*="/navi/"]').first()).toBeVisible();

  const res = await request.get('./sitemap.xml');
  expect(res.ok()).toBe(true);
  const xml = await res.text();
  expect(xml).toContain('https://welfare.withub.jp/navi/daily/');
});

test('「このサイトについて」「使い方とよくある質問」を、アプリを読み込まずに読める（P42-01）', async ({ page }) => {
  const requests: string[] = [];
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  await page.goto('./about/');
  await expect(page.getByRole('heading', { level: 1, name: 'このサイトについて' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: '寄り添いノートとは' })).toBeVisible();

  await page.getByRole('link', { name: '使い方とよくある質問' }).click();
  await expect(page).toHaveURL(/\/help\/$/u);
  await expect(page.getByRole('heading', { level: 3, name: '声かけの文はAIが作っていますか？' })).toBeVisible();
  // スマホの幅でも、ページが横にはみ出さない（表は枠の中で横に送れる）
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(requests.filter((p) => p.endsWith('.js') || p.endsWith('content.json'))).toEqual([]);
});

test('介護保険の記事：目次から節へ移れて、相談先の記事へ進める。スマホの幅ではみ出さない（P47）', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('./navi/insurance/');
  await expect(page.getByRole('heading', { level: 1, name: /介護保険とは/ })).toBeVisible();
  await page.getByRole('navigation', { name: 'この記事の内容' }).getByRole('link', { name: '介護保険の入り方：手続きはいりません' }).click();
  await expect(page.getByRole('heading', { level: 2, name: '介護保険の入り方：手続きはいりません' })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole('link', { name: '困りごと別の相談先を見る' }).click();
  await expect(page).toHaveURL(/\/navi\/consult\/$/u);
  await expect(page.getByRole('heading', { level: 2, name: '困りごと別の相談先' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('トップの紹介文は、初めての画面が出ると消える（P35-02）', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  const res = await page.request.get('./');
  const html = await res.text();
  expect(html).toContain('id="seo-intro"');
  expect(html).toContain('"@type":"WebApplication"');

  await page.goto('./');
  await toSetup(page);
  await expect(page.locator('#seo-intro')).toHaveCount(0);
});
