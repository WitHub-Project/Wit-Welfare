import { expect, type Page } from '@playwright/test';

/** E2E 専用のテスト用の値（実在の人・本番の PIN ではない） */
export const TEST_ADMIN = { name: 'テスト管理者', pin: '284619' };
export const TEST_PATIENT = '花子';

/**
 * 初回の準備（管理者の登録）から、患者を1人登録してホームに戻るまで。
 * アクセス解析の設定があるビルドでも外へ送らないよう、設定の「アクセス解析」をオフにした状態で始める
 * （初回の同意の確認はない。既定のオンのままを試すときは keepAnalyticsDefault。P19-02・P20-01）
 */
export async function setupWithPatient(page: Page, opts: { keepAnalyticsDefault?: boolean } = {}): Promise<void> {
  await setupAdmin(page, opts);
  await page.getByRole('button', { name: '寄り添う方を選ぶ' }).click();
  await page.getByRole('button', { name: '＋ 登録' }).click();
  await page.getByLabel('呼ばれたい名前（必須）').fill(TEST_PATIENT);
  await page.getByLabel(/同意を得ました/).check();
  await page.getByRole('button', { name: '登録する' }).click();
  await expect(page.getByText(`${TEST_PATIENT}さん`).first()).toBeVisible();
}

/** 初回の準備（管理者の登録）だけをして、患者を選んでいないホームで止める */
export async function setupAdmin(page: Page, opts: { keepAnalyticsDefault?: boolean } = {}): Promise<void> {
  if (!opts.keepAnalyticsDefault) {
    await page.addInitScript(() => {
      if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
    });
  }
  await page.goto('./');
  const tryAnyway = page.getByRole('button', { name: /このまま試す/ });
  const setupTitle = page.getByRole('heading', { name: '使う方の登録' });
  await expect(tryAnyway.or(setupTitle)).toBeVisible();
  if (await tryAnyway.isVisible()) await tryAnyway.click();
  // PIN は登録しない（ロックは任意：P32-01）
  await page.getByLabel('お名前（表示用）').fill(TEST_ADMIN.name);
  await page.getByRole('button', { name: '始める' }).click();
  await expect(page.getByRole('button', { name: /お話を聴く/ })).toBeVisible({ timeout: 60_000 });
}

/** メニューの「ロック」から PIN を登録して、ロックする（P32-01）。ロック画面で止める */
export async function registerPinAndLock(page: Page, pin = TEST_ADMIN.pin): Promise<void> {
  await page.getByRole('navigation', { name: 'メニュー' }).getByRole('link', { name: 'ロック' }).click();
  await expect(page.getByRole('heading', { name: 'ロック', level: 1 })).toBeVisible();
  await page.getByLabel('PIN（6桁以上の数字）').fill(pin);
  await page.getByLabel('PIN（もう一度）').fill(pin);
  await page.getByRole('button', { name: /PINを登録してロックする/ }).click();
  await expect(page.getByText('ロックされています')).toBeVisible();
}
