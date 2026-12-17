import { expect, test } from '@playwright/test';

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
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeVisible({ timeout: 60_000 });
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

test('トップの紹介文は、初めての画面が出ると消える（P35-02）', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  const res = await page.request.get('./');
  const html = await res.text();
  expect(html).toContain('id="seo-intro"');
  expect(html).toContain('"@type":"WebApplication"');

  await page.goto('./');
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#seo-intro')).toHaveCount(0);
});
