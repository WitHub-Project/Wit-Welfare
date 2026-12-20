import { expect, test, type Page } from '@playwright/test';
import { setupWithPatient } from './fixtures';

/**
 * 印刷のページの「印刷する」（F-08・P39-01）。
 * 本物の印刷の画面は自動テストでは開けないので、window.print を差し替えて、
 * 押したその場で print() が呼ばれること、開かなかったときに案内が出ることを確かめる
 */
async function openPrint(page: Page, mode: 'opens' | 'stuck'): Promise<void> {
  await setupWithPatient(page);
  await page.goto('./#/print');
  await expect(page.getByRole('heading', { name: '花子さん 関わりのメモ' })).toBeVisible();
  await page.evaluate((m) => {
    const w = window as unknown as { __prints: number; print: () => void };
    w.__prints = 0;
    w.print = () => {
      w.__prints += 1;
      if (m === 'opens') {
        window.dispatchEvent(new Event('beforeprint'));
        window.dispatchEvent(new Event('afterprint'));
      }
    };
  }, mode);
}

const prints = (page: Page) => page.evaluate(() => (window as unknown as { __prints: number }).__prints);
const hint = (page: Page) => page.getByText(/印刷の画面が開かないときは/u);

test('「印刷する」を押すと、その場で印刷を呼び、開いたときは案内を出さない（P39-01）', async ({ page }) => {
  await openPrint(page, 'opens');
  await page.getByRole('button', { name: /印刷する/u }).click();
  expect(await prints(page)).toBe(1);
  await page.waitForTimeout(3500);
  await expect(hint(page)).toHaveCount(0);
});

test('印刷の画面が開かなければ案内を出し、あとで開いたら消す（P39-01）', async ({ page }, info) => {
  await openPrint(page, 'stuck');
  await page.getByRole('button', { name: /印刷する/u }).click();
  expect(await prints(page)).toBe(1);
  await expect(hint(page)).toBeVisible({ timeout: 10_000 });
  // iPad（webkit）では Safari の共有ボタンを、ほかではブラウザのメニューを案内する
  await expect(page.getByText(info.project.name === 'webkit' ? /共有ボタン.*「プリント」/u : /ブラウザのメニューから「印刷」/u)).toBeVisible();
  // 読み込みが終わって Safari があとから印刷の画面を出したとき
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await expect(hint(page)).toHaveCount(0);
  // もう一度押しても、印刷を呼ぶ
  await page.getByRole('button', { name: /印刷する/u }).click();
  expect(await prints(page)).toBe(2);
});
