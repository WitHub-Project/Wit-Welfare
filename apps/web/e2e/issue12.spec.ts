import { expect, test, type Page, type TestInfo } from '@playwright/test';

/** iPhone の Googleアプリの中のブラウザの名乗り（P34-01） */
const GSA_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.756128529 Mobile/15E148 Safari/604.1';

/** 画面のイメージ（確認用）。スマホだけ撮る */
async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  if (info.project.name !== 'mobile') return;
  await page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png`, fullPage: true });
}

test.use({ userAgent: GSA_UA });

test('Googleアプリの中で開くと、プライベートブラウズと誤らずに Safari で開くよう案内し、このまま使うこともできる（P34-01）', async ({ page }, info) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
    // Googleアプリの中のブラウザ（WKWebView）に近づける：Service Worker がなく、容量は十分にある
    delete (Navigator.prototype as unknown as Record<string, unknown>).serviceWorker;
    if (navigator.storage) navigator.storage.estimate = () => Promise.resolve({ quota: 10 * 1024 ** 3, usage: 0 });
  });
  await page.goto('./');

  await expect(page.getByRole('heading', { name: 'Googleアプリの中で開いています' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Safari やホーム画面に追加したアプリとは別の場所に保存されます/u)).toBeVisible();
  await expect(page.getByRole('button', { name: 'アドレスをコピー' })).toBeVisible();
  await expect(page.getByText(/プライベートブラウズ/u)).toHaveCount(0);
  await shot(page, info, '01-inapp');

  // このまま使う：プライベートブラウズの警告は出ず、初めての画面へ進む
  await page.getByRole('button', { name: 'このまま使う' }).click();
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/プライベートブラウズ/u)).toHaveCount(0);

  // 次に開いたときは、もう案内しない
  await page.reload();
  await expect(page.getByRole('heading', { name: '使う方の登録' })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('heading', { name: 'Googleアプリの中で開いています' })).toHaveCount(0);
});
