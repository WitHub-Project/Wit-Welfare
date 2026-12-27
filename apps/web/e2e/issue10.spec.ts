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
  // 色の切り替えの途中（transition）を測らないよう、動きが止まるのを待つ（a11y.spec.ts と同じ）
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(r.violations).toEqual([]);
}

test('お問い合わせフォーム：ホームページと同じ項目で、「送信する」を押したときだけ受付先へ送る（P31-01）', async ({ page, baseURL, browserName }) => {
  const origin = new URL(baseURL!).origin;
  const external: string[] = [];
  page.on('request', (r) => {
    const u = r.url();
    if (!u.startsWith(origin) && !u.startsWith('data:') && !u.startsWith('blob:')) external.push(u);
  });
  // 本物の受付先には送らない。CSP で止められていれば、ここまで届かず送信に失敗する
  const posted: string[] = [];
  let reply: { ok: boolean } = { ok: true };
  await page.route('https://script.google.com/macros/s/**', async (route) => {
    posted.push(route.request().postData() ?? '');
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(reply) });
  });
  await setupWithPatient(page);
  await openInfo(page, 'お問い合わせ');
  const form = page.getByRole('region', { name: 'お問い合わせフォーム' });
  await expect(form).toBeVisible();

  // 「お問い合わせの前に」の2つの文と、「個別のご相談」の注意書き（投資判断・税務は入れない）
  await expect(page.getByRole('heading', { name: 'お問い合わせの前に' })).toBeVisible();
  await expect(page.getByText('お問い合わせには、患者さんの呼び名・発言・記録など、個人の情報を書かないでください。', { exact: true })).toBeVisible();
  await expect(page.getByText('緊急のときや体調の変化は、医師・看護師・救急（119）に連絡してください。', { exact: true })).toBeVisible();
  await expect(form.getByText('医療・介護に関する個別のご相談にはお答えできません。', { exact: true })).toBeVisible();
  await expect(page.getByText(/投資判断|税務/u)).toHaveCount(0);

  const name = form.getByRole('textbox', { name: /お名前/u });
  const email = form.getByRole('textbox', { name: /メールアドレス/u });
  const topic = form.getByRole('combobox', { name: 'お問い合わせ種別' });
  const message = form.getByRole('textbox', { name: /^内容/u });
  await expect(topic.getByRole('option')).toHaveText(['プロダクトの不具合・機能要望', '記事について', 'その他のお問い合わせ']);
  await expect(topic).toHaveValue('プロダクトの不具合・機能要望');

  // 空のまま押すと、必須の3項目のエラーを一覧に出し、送らない
  await form.getByRole('button', { name: '送信する' }).click();
  const summary = form.getByRole('alert');
  await expect(summary).toBeFocused();
  await expect(summary.getByRole('link')).toHaveText(['お名前を入力してください', 'メールアドレスを入力してください', '内容を入力してください']);
  await expect(message).toHaveAttribute('aria-invalid', 'true');
  await axe(page, browserName);
  await summary.getByRole('link', { name: /内容/u }).click();
  await expect(message).toBeFocused();

  // メールアドレスは形式を確かめる
  await email.fill('name.example.com');
  await form.getByRole('button', { name: '送信する' }).click();
  await expect(summary.getByRole('link').nth(1)).toHaveText('メールアドレスに @ が含まれていません');
  // 一覧へのフォーカスの移動（1フレーム後）を待ってから次の入力をする（P23-01 の CI で起きた取りこぼしを防ぐ）
  await expect(summary).toBeFocused();
  expect(posted).toEqual([]);
  expect(external).toEqual([]);

  const text = '設定の画面で文字が小さく、読みにくいです。';
  await name.fill('テスト');
  await email.fill('test@example.com');
  await topic.selectOption('記事について');
  await message.fill(text);
  await expect(form.getByText(`残り ${(4000 - text.length).toLocaleString('ja-JP')} 文字`)).toBeVisible();

  // 受付先が失敗を返したら、入力を残して知らせる
  reply = { ok: false };
  await form.getByRole('button', { name: '送信する' }).click();
  await expect(form.getByRole('status').filter({ hasText: '送信に失敗しました。時間をおいて再度お試しください。' })).toBeFocused();
  await expect(message).toHaveValue(text);

  // 受け付けたら、知らせて入力を空にする
  reply = { ok: true };
  await form.getByRole('button', { name: '送信する' }).click();
  await expect(form.getByRole('status').filter({ hasText: 'お問い合わせを受け付けました。内容を確認のうえ、必要に応じてご連絡いたします。' })).toBeFocused();
  await expect(message).toHaveValue('');
  await expect(name).toHaveValue('');
  await axe(page, browserName);

  // 送った内容は、ホームページのフォームと同じ項目名。種別の頭に「寄り添いノート：」を付ける
  expect(posted).toHaveLength(2);
  const params = new URLSearchParams(posted[1]);
  expect([...params.keys()]).toEqual(['name', 'email', 'topic', 'message', '_gotcha']);
  expect(params.get('name')).toBe('テスト');
  expect(params.get('email')).toBe('test@example.com');
  expect(params.get('topic')).toBe('寄り添いノート：記事について');
  expect(params.get('message')).toBe(text);
  expect(params.get('_gotcha')).toBe('');
  // 外への通信は受付先だけ。入力は端末に保存しない
  expect(new Set(external.map((u) => new URL(u).origin))).toEqual(new Set(['https://script.google.com']));
  const stored = await page.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }]));
  expect(stored).not.toContain(text);
});

test('「法務の確認を受ける前の原案です」を出さず、外部送信の「送信される情報」に画面の例を載せない（P23-02）', async ({ page }) => {
  await setupWithPatient(page);
  for (const name of ['このサイトについて', 'プライバシーポリシー', 'サイト利用規約', 'お問い合わせ', '外部送信について']) {
    await openInfo(page, name);
    await expect(page.getByText(/法務の確認を受ける前の原案/u)).toHaveCount(0);
  }
  // 表は3つ（アクセス解析、広告の画像：P29-01、お問い合わせフォーム：P31-01）。どれにも画面の例は載せない
  const cells = page.getByRole('row', { name: /送信される情報/u }).getByRole('cell');
  await expect(cells).toHaveCount(3);
  await expect(cells.first()).toHaveText(/^開いた画面の種類、開いた日時、/u);
  await expect(cells.nth(1)).toHaveText(/^画像の URL に含まれる広告の番号、/u);
  await expect(cells.nth(2)).toHaveText(/^フォームに入力したお名前（ニックネーム可）・メールアドレス・/u);
  await expect(page.getByText(/患者のプロフィール/u)).toHaveCount(0);
  await expect(page.getByText(/お問い合わせのフォームの入力も、本アプリからは送りません/u)).toHaveCount(0);
  await expect(page.getByText(/お問い合わせフォームの入力は、「送信する」を押したときだけ、上の「お問い合わせフォーム」のとおり送ります/u)).toBeVisible();

  // プライバシーポリシーの窓口に、お問い合わせのフォームとアドレスを載せる
  await openInfo(page, 'プライバシーポリシー');
  await expect(page.getByRole('row', { name: /お問い合わせ先/u })).toContainText('withub.pro@gmail.com');
  await expect(page.getByText(/連絡先：「お問い合わせ」のページのフォーム、またはメール（withub\.pro@gmail\.com）/u)).toBeVisible();
  await expect(page.getByText(/お問い合わせの窓口は準備中/u)).toHaveCount(0);
});
