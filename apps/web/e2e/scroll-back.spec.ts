import { expect, test } from '@playwright/test';
import { setupWithPatient } from './fixtures';

test('下へスクロールすると左下に戻るボタンが出て、押すと前の画面に戻る（P26-01）', async ({ page }) => {
  await setupWithPatient(page);
  const back = page.getByRole('button', { name: '前の画面に戻る' });
  // ホームでは出さない
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(back).toHaveCount(0);

  await page.getByRole('link', { name: /使い方とよくある質問/ }).click();
  await expect(page).toHaveURL(/#\/help$/);
  // 上にいるときは出さない
  await page.evaluate(() => window.scrollTo(0, 0));
  await expect(back).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(back).toBeVisible();
  await back.click();
  await expect(page).toHaveURL(/#\/$/);
});
