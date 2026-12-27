import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { registerPinAndLock, TEST_ADMIN } from './fixtures';

/** 画面のイメージ（確認用）。スマホとパソコンの2つだけ撮る */
async function shot(page: Page, info: TestInfo, name: string): Promise<void> {
  if (!['mobile', 'chromium'].includes(info.project.name)) return;
  await page.screenshot({ path: `test-results/screens/${info.project.name}-${name}.png`, fullPage: true });
}

/** プライベートブラウズのような環境と判定されたときは、このまま試す */
async function passPrivate(page: Page, ready: ReturnType<Page['getByRole']>): Promise<void> {
  const tryAnyway = page.getByRole('button', { name: /このまま試す/ });
  await expect(tryAnyway.or(ready)).toBeVisible({ timeout: 60_000 });
  if (await tryAnyway.isVisible()) await tryAnyway.click();
}

test('PINのロックは任意：初めての画面は名前だけで始め、読み直してもロックしない。ロックが必要になったら、ロックの画面でPINを登録する（P32-01）', async ({ page }, info) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  await page.goto('./');
  await passPrivate(page, page.getByRole('heading', { name: '使う方の登録' }));

  // 初めての画面：ホームページの「寄り添いノート」の詳細・免責を元にした説明。デモ版の表記はなく、PINの欄もない
  // いちばん上に写真入りの見出し（P37-01）
  await expect(page.getByRole('heading', { level: 1, name: /笑顔で寄り添う。/u })).toBeVisible();
  for (const h of ['使い方の流れ', 'データと料金', 'ご利用にあたって', '使う方の登録']) await expect(page.getByRole('heading', { name: h })).toBeVisible();
  for (const step of ['場面を書き留める', '声かけのヒントを得る', '専門家と相談する']) await expect(page.getByText(step, { exact: true })).toBeVisible();
  await expect(page.getByText(/本ツールは、医療行為・診断・専門的な介護の助言に代わるものではありません/u)).toBeVisible();
  await expect(page.getByText(/PINによるロックは任意です/u)).toBeVisible();
  await expect(page.getByText(/デモ/u)).toHaveCount(0);
  await expect(page.getByLabel('PIN（6桁以上の数字）')).toHaveCount(0);
  // 名前は任意なので、入れる前から押せる（P33-01）
  const start = page.getByRole('button', { name: '始める' });
  await expect(start).toBeEnabled();
  await shot(page, info, '01-first-visit');

  await page.getByLabel('お名前（表示用）').fill(TEST_ADMIN.name);
  await start.click();
  const home = page.getByRole('button', { name: /お話を聴く/ });
  await expect(home).toBeVisible({ timeout: 60_000 });
  await shot(page, info, '02-home');

  // 読み直しても、ロックせずにそのまま開く
  await page.reload();
  await passPrivate(page, home);
  await expect(home).toBeVisible();
  await expect(page.getByText('ロックされています')).toHaveCount(0);

  // 設定：自動ロックの代わりに、PINを登録する案内を出す
  const menu = page.getByRole('navigation', { name: 'メニュー' });
  await menu.getByRole('link', { name: '設定' }).click();
  await expect(page.getByText(/PINを登録していないため、ロックはかかりません/u)).toBeVisible();
  await expect(page.getByLabel('自動ロック（操作がないとき）')).toHaveCount(0);
  await page.getByRole('heading', { name: '安全' }).scrollIntoViewIfNeeded();
  if (['mobile', 'chromium'].includes(info.project.name)) {
    await page.getByRole('heading', { name: '安全' }).locator('..').screenshot({ path: `test-results/screens/${info.project.name}-03-settings.png` });
  }

  // メニューの「ロック」：PINがないときは、ロックの画面でPINを登録する。登録しなければロックしない
  await menu.getByRole('link', { name: 'ロック' }).click();
  await expect(page.getByRole('heading', { name: 'ロック', level: 1 })).toBeVisible();
  await expect(page.getByText('この端末はPINを登録していないため、ロックはかかりません。')).toBeVisible();
  await shot(page, info, '04-lock-register');
  await page.getByRole('button', { name: 'ロックせずに戻る' }).click();
  await expect(page.getByText(/PINを登録していないため、ロックはかかりません/u)).toBeVisible();

  // PINを登録すると、すぐにロックする
  await registerPinAndLock(page);
  await expect(page.getByLabel(`${TEST_ADMIN.name}さんのPINを入力`)).toBeVisible();
  await expect(page.getByRole('button', { name: /管理者がPINを忘れた時は/ })).toBeVisible();
  await shot(page, info, '05-locked');

  // PINで開く。これからはメニューの「ロック」ですぐにロックし、読み直してもロックされたまま
  await page.getByLabel(`${TEST_ADMIN.name}さんのPINを入力`).fill(TEST_ADMIN.pin);
  await page.getByRole('button', { name: '決定' }).click();
  await expect(home).toBeVisible();
  await menu.getByRole('button', { name: 'ロック' }).click();
  await expect(page.getByText('ロックされています')).toBeVisible();
  await page.reload();
  await passPrivate(page, page.getByText('ロックされています'));
  await expect(page.getByText('ロックされています')).toBeVisible();
});

test('名前の登録は任意：入れずに始めると「管理人」と表示し、あとから設定で名前を変えられる（P33-01）', async ({ page }) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('yorisoi:analytics-consent')) localStorage.setItem('yorisoi:analytics-consent', 'denied');
  });
  await page.goto('./');
  await passPrivate(page, page.getByRole('heading', { name: '使う方の登録' }));
  await expect(page.getByText(/入れなくても始められます/u)).toBeVisible();
  // 名前を入れなくても「始める」を押せる
  await page.getByRole('button', { name: '始める' }).click();
  const home = page.getByRole('button', { name: /お話を聴く/ });
  await expect(home).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('管理人さん', { exact: true })).toBeVisible();
  // ホームのあいさつにも名前が出る（P46-02）
  await expect(page.getByText(/(おはようございます|こんにちは|こんばんは)、管理人さん/u)).toBeVisible();

  // 設定で名前を変える
  await page.getByRole('navigation', { name: 'メニュー' }).getByRole('link', { name: '設定' }).click();
  await expect(page.getByRole('heading', { name: '使う方の名前' })).toBeVisible();
  const field = page.getByRole('textbox', { name: /お名前（表示用）/u });
  await expect(field).toHaveValue('管理人');
  const save = page.getByRole('button', { name: '名前を変える' });
  await expect(save).toBeDisabled();
  await field.fill('まこと');
  await save.click();
  await expect(page.getByText('名前を変えました')).toBeVisible();
  await expect(page.getByText('まことさん')).toBeVisible();

  // 読み直しても変えた名前のまま
  await page.reload();
  await passPrivate(page, page.getByText('まことさん'));
  await expect(page.getByText('まことさん')).toBeVisible();
});
