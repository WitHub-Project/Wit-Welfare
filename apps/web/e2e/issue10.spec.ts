import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { setupWithPatient } from './fixtures';

async function openInfo(page: Page, name: string): Promise<void> {
  await page.getByRole('navigation', { name: 'このサイトの情報' }).first().getByRole('link', { name, exact: true }).click();
  await expect(page.getByRole('heading', { name, level: 1 })).toBeVisible();
}

/**
 * 入力したあとのフォームの WCAG 検査。Playwright の Firefox は、autocomplete（email・name）の欄に入力したあとで
 * axe を流すとページごと落ちる（2026-12-15 に確認。autocomplete を外すと落ちない）。WCAG 1.3.5 のため autocomplete は残し、
 * Firefox では入力後の検査だけを飛ばす（入力前の検査は a11y.spec.ts で Firefox でも行う）
 */
async function axe(page: Page, browserName: string): Promise<void> {
  if (browserName === 'firefox') return;
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations).toEqual([]);
}

test('お問い合わせフォーム：メールアドレスは任意、種別は3つ。入力をメールアプリに渡し、アプリからは送らない（P23-01）', async ({ page, baseURL, browserName }) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
  });
  await setupWithPatient(page);
  await openInfo(page, 'お問い合わせ');
  const form = page.getByRole('region', { name: 'お問い合わせフォーム' });
  await expect(form).toBeVisible();
  await expect(page.getByText('宛先：withub.pro@gmail.com')).toBeVisible();

  const email = form.getByRole('textbox', { name: /メールアドレス/u });
  const message = form.getByRole('textbox', { name: /お問い合わせ内容/u });
  const name = form.getByRole('textbox', { name: /お名前/u });
  await expect(form.locator('label', { has: page.locator('text=任意') })).toHaveCount(2);
  await expect(form.getByRole('radio')).toHaveCount(3);
  for (const c of ['製品・サービスについて', '不具合の報告', 'その他']) await expect(form.getByRole('radio', { name: c })).toBeVisible();
  await expect(form.getByText(/アカウント|ご契約/u)).toHaveCount(0);

  // 空のまま押すと、必須の2項目のエラーを一覧に出す（メールアドレスは任意なので出さない）
  await form.getByRole('button', { name: 'メールの文面を作る' }).click();
  const summary = form.getByRole('alert');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText(['お問い合わせ種別を選んでください', 'お問い合わせ内容を10文字以上で入力してください']);
  await expect(message).toHaveAttribute('aria-invalid', 'true');
  await expect(email).not.toHaveAttribute('aria-invalid', 'true');
  await axe(page, browserName);
  // 一覧のリンクで、その項目へ移れる
  await summary.getByRole('link', { name: /お問い合わせ内容/u }).click();
  await expect(message).toBeFocused();

  // 入れたメールアドレスは形式を確かめる
  await email.fill('name.example.com');
  await form.getByRole('button', { name: 'メールの文面を作る' }).click();
  await expect(summary.getByRole('link').first()).toHaveText('メールアドレスに @ が含まれていません');
  // 一覧へのフォーカスの移動（1フレーム後）を待ってから次の入力をする。待たずに入れると、Playwright が欄を選んでから Delete を押すまでの間に
  // フォーカスが一覧へ移り、欄が空にならないことがある（CI の chromium・mobile で 2026-12-16 に起きた）
  await expect(summary).toBeFocused();

  const text = '設定の画面で文字が小さく、読みにくいです。';
  await email.fill('');
  await form.getByRole('radio', { name: '不具合の報告' }).check();
  await message.fill(text);
  await name.fill('テスト');
  await expect(form.getByText(`残り ${(2000 - text.length).toLocaleString('ja-JP')} 文字`)).toBeVisible();
  await form.getByRole('button', { name: 'メールの文面を作る' }).click();
  await expect(form.getByRole('alert')).toHaveCount(0);
  await expect(form.getByRole('heading', { name: 'メールアプリで送信してください' })).toBeFocused();

  const open = form.getByRole('link', { name: 'メールアプリで送る' });
  const href = (await open.getAttribute('href'))!;
  expect(href.startsWith('mailto:withub.pro@gmail.com?subject=')).toBe(true);
  const params = new URL(href).searchParams;
  expect(params.get('subject')).toBe('【寄り添いノート】お問い合わせ（不具合の報告）');
  expect(params.get('body')).toContain(text);
  expect(params.get('body')).toContain('【お名前】テスト');
  expect(params.get('body')).toContain('【ご返信先】（未入力：送信に使ったメールアドレス）');
  await expect(page.getByTestId('contact-mail-body')).toContainText(text);
  await axe(page, browserName);

  // 入力は端末に保存しない（ローカル／セッションのストレージに入らない）。アプリからの外部への通信もない
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(stored).not.toContain(text);
  expect(external).toEqual([]);

  // 入力を直すと、作った文面は消える
  await form.getByRole('button', { name: '入力を直す' }).click();
  await expect(open).toHaveCount(0);
  await expect(message).toBeFocused();
});

test('「法務の確認を受ける前の原案です」を出さず、外部送信の「送信される情報」に画面の例を載せない（P23-02）', async ({ page }) => {
  await setupWithPatient(page);
  for (const name of ['このサイトについて', 'プライバシーポリシー', 'サイト利用規約', 'お問い合わせ', '外部送信について']) {
    await openInfo(page, name);
    await expect(page.getByText(/法務の確認を受ける前の原案/u)).toHaveCount(0);
  }
  // 表は2つ（アクセス解析と、広告の画像：P29-01）。どちらにも画面の例は載せない
  const cells = page.getByRole('row', { name: /送信される情報/u }).getByRole('cell');
  await expect(cells).toHaveCount(2);
  await expect(cells.first()).toHaveText(/^開いた画面の種類、開いた日時、/u);
  await expect(cells.nth(1)).toHaveText(/^画像の URL に含まれる広告の番号、/u);
  await expect(page.getByText(/患者のプロフィール/u)).toHaveCount(0);
  await expect(page.getByText(/お問い合わせのフォームの入力も、本アプリからは送りません/u)).toBeVisible();

  // プライバシーポリシーの窓口に、お問い合わせのフォームとアドレスを載せる
  await openInfo(page, 'プライバシーポリシー');
  await expect(page.getByRole('row', { name: /お問い合わせ先/u })).toContainText('withub.pro@gmail.com');
  await expect(page.getByText(/連絡先：「お問い合わせ」のページのフォーム、またはメール（withub\.pro@gmail\.com）/u)).toBeVisible();
  await expect(page.getByText(/お問い合わせの窓口は準備中/u)).toHaveCount(0);
});
