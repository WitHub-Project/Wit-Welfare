import { expect, test } from '@playwright/test';
import { setupAdmin, setupWithPatient, TEST_PATIENT } from './fixtures';

test('クイック入力で共感・傾聴・転換の3枚（各6件）が出て、評価まで記録できる', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('link', { name: /言葉をえらぶ/ }).click();
  // クイック入力は「人を探している」（P15-01）
  await expect(page.getByRole('button', { name: '「人を探している」' })).toBeVisible();
  await expect(page.getByRole('button', { name: '「母を探している」' })).toHaveCount(0);
  await page.getByRole('button', { name: '「家に帰る」' }).click();
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(3);
  // 各カードに候補が6件。1件ずつスライドで出す（P15-02）
  for (let i = 0; i < 3; i++) {
    await expect(cards.nth(i).locator('[aria-roledescription="スライド"]')).toHaveCount(6);
    await expect(cards.nth(i).getByText('1 / 6', { exact: true })).toBeVisible();
  }
  await expect(page.getByRole('article', { name: '共感の声かけ' }).first()).toBeVisible();
  await expect(page.getByText('お家が気になる').first()).toBeVisible();
  await cards.first().getByRole('button', { name: 'この声かけを使う' }).click();
  await expect(cards.first().getByRole('button', { name: /使った/ })).toBeVisible();
  await page.getByRole('button', { name: 'おわる' }).click();
  await page.getByRole('button', { name: /落ち着いた/ }).click();
  await expect(page.getByRole('button', { name: /お話を聴く/ })).toBeVisible();

  await page.getByRole('link', { name: /記録/ }).first().click();
  await expect(page.getByText(`${TEST_PATIENT}さんの記録`)).toBeVisible();
  await expect(page.getByText('落ち着いた')).toBeVisible();
});

test('文字で入力すると、話の内容に合う声かけと対応のポイントが出る', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  const input = page.getByPlaceholder('ご本人の言葉を文字で入力');
  await input.fill('家に帰りたい、もう帰らないと');
  await page.getByRole('button', { name: '選ぶ' }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page.getByText(/対応のポイント：/)).toBeVisible();
  // 候補は1件ずつ。▶・◀ で送り、指でスライドしても替わる（P15-02）
  const first = page.getByRole('article').first();
  const slides = first.locator('[aria-roledescription="スライド"]');
  const current = first.locator('[data-current="true"] [data-slide-text]');
  const texts = await slides.locator('[data-slide-text]').allTextContents();
  await expect(current).toHaveText(texts[0]!);
  await first.getByRole('button', { name: '次の候補' }).click();
  await expect(current).toHaveText(texts[1]!);
  await expect(first.getByText('2 / 6', { exact: true })).toBeVisible();
  // 送っても、スライドの並びは変わらない
  expect(await slides.locator('[data-slide-text]').allTextContents()).toEqual(texts);
  await first.getByRole('button', { name: '前の候補' }).click();
  await first.getByRole('button', { name: '前の候補' }).click();
  await expect(current).toHaveText(texts[5]!);
  await expect(first.getByText('6 / 6', { exact: true })).toBeVisible();
  // 指でスライドした位置（3件目）が、使う声かけになる
  // （指で触れてから動かす。ボタンで送ったスクロールの途中でも、指の操作が優先される）
  await first.locator('.snap-x').evaluate((el) => {
    el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    el.scrollTo({ left: el.clientWidth * 2, behavior: 'auto' });
  });
  await expect(first.getByText('3 / 6', { exact: true })).toBeVisible();
  await expect(current).toHaveText(texts[2]!);
  await first.getByRole('button', { name: 'この声かけを使う' }).click();
  await expect(first.getByRole('button', { name: /使った/ })).toBeVisible();
  await expect(current).toHaveText(texts[2]!);
  // 表情・様子を足して判断し直しても、▶ は見えている並びの次へ送る（並びと先頭がずれない）
  await page.getByRole('button', { name: '直す', exact: true }).click();
  await page.getByRole('button', { name: /^表情・様子/ }).click();
  await page.getByRole('button', { name: '涙ぐんでいる' }).click();
  await expect(page.getByRole('region', { name: '声かけの候補' })).toHaveAttribute('aria-busy', 'false');
  await page.getByRole('button', { name: '穏やか', exact: true }).click();
  // 項目と声の強さを選んだら畳み、見出しに件数を出す（P16-05・P17-02）
  await expect(page.getByRole('button', { name: '涙ぐんでいる' })).toBeHidden();
  await expect(page.getByText(/表情・様子（1件）/)).toBeVisible();
  // 判断し直しが終わるまで待つ（押したときに busy になる）
  await expect(page.getByRole('region', { name: '声かけの候補' })).toHaveAttribute('aria-busy', 'false');
  const redo = page.getByRole('article').first();
  const redoSlides = redo.locator('[aria-roledescription="スライド"] [data-slide-text]');
  await expect(redoSlides).toHaveCount(6);
  const texts2 = await redoSlides.allTextContents();
  const cur2 = (await redo.locator('[data-current="true"] [data-slide-text]').textContent()) ?? '';
  const i2 = texts2.indexOf(cur2);
  expect(i2).toBeGreaterThanOrEqual(0);
  await redo.getByRole('button', { name: '次の候補' }).click();
  await expect(redo.locator('[data-current="true"] [data-slide-text]')).toHaveText(texts2[(i2 + 1) % 6]!);
  await expect(redo.getByText(`${((i2 + 1) % 6) + 1} / 6`, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'おわる' }).click();
  await page.getByRole('button', { name: '評価せずに終える' }).click();
});

test('聞き取りの画面：スマホの幅で、声かけの文と「この声かけを使う」が上下の帯に隠れず1画面に収まる（P44-01）', async ({ page }) => {
  // iPhone の Safari で、下の帯が出ているときの大きさ
  await page.setViewportSize({ width: 390, height: 645 });
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  await page.getByPlaceholder('ご本人の言葉を文字で入力').fill('家に帰りたい');
  await page.getByRole('button', { name: '選ぶ' }).click();
  const cards = page.getByRole('article');
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole('region', { name: '声かけの候補' })).toHaveAttribute('aria-busy', 'false');
  const nav = page.getByRole('navigation', { name: '話す人の切り替え' });
  const header = page.locator('header').filter({ has: page.getByRole('button', { name: 'おわる' }) });
  // いちばん上の候補を帯のすぐ下に出すと、2枚目まで、文も「この声かけを使う」も帯に隠れない
  await cards.first().evaluate((el) => {
    const h = [...document.querySelectorAll('header')].at(-1)!;
    window.scrollBy(0, el.getBoundingClientRect().top - h.getBoundingClientRect().bottom - 8);
  });
  const top = async () => (await header.boundingBox())!;
  const navBox = (await nav.boundingBox())!;
  for (const i of [0, 1]) {
    const box = (await cards.nth(i).boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual((await top()).y + (await top()).height - 1);
    expect(box.y + box.height).toBeLessThanOrEqual(navBox.y + 1);
  }
  // 横にはみ出さず、押す場所は 44px を切らない。下の段は 64px 以上
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  for (const b of await page.locator('main button:visible, header button:visible').all()) {
    const r = (await b.boundingBox())!;
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(44);
  }
  for (const b of await nav.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(64);
  // 幅 320px（拡大表示の iPhone など）でも、下の段のボタンが画面の外に出ない
  await page.setViewportSize({ width: 320, height: 568 });
  for (const b of await nav.getByRole('button').all()) {
    const r = (await b.boundingBox())!;
    expect(r.x + r.width).toBeLessThanOrEqual(320);
  }
});

test('会話の画面：下へ送らなくても、声かけの文が3つとも見える（P46-03）', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 739 });
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  await page.getByPlaceholder('ご本人の言葉を文字で入力').fill('家に帰りたい');
  await page.getByRole('button', { name: '選ぶ' }).click();
  await expect(page.getByRole('article')).toHaveCount(3);
  await expect(page.getByRole('region', { name: '声かけの候補' })).toHaveAttribute('aria-busy', 'false');
  await page.evaluate(() => document.fonts.ready);
  // 音声モデルのない端末の案内は、ここでは高さに数えない
  await page.locator('main > [role=status]').evaluateAll((xs) => xs.forEach((x) => x.setAttribute('hidden', '')));
  await page.evaluate(() => window.scrollTo(0, 0));
  const nav = (await page.getByRole('navigation', { name: '話す人の切り替え' }).boundingBox())!;
  const last = page.getByRole('article').nth(2).locator('[data-current="true"] [data-slide-text]');
  const box = (await last.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual(nav.y);
});

test('会話を終える画面：ねぎらいの言葉とご様子の選択を出し、✕ で会話に戻れる（P46-04）', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  await page.getByRole('button', { name: 'おわる' }).click();
  const sheet = page.getByRole('dialog', { name: 'おつかれさまでした' });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByText(/花子さんのそばにいてくださって/u)).toBeVisible();
  for (const n of ['落ち着いた', '変化なし', '悪化した', '評価せずに終える']) await expect(sheet.getByRole('button', { name: n })).toBeVisible();
  await sheet.getByRole('button', { name: '会話にもどる' }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/#\/support$/u);
  await page.getByRole('button', { name: 'おわる' }).click();
  await sheet.getByRole('button', { name: '評価せずに終える' }).click();
  await expect(page).toHaveURL(/#\/$/u);
});

test('場面がはっきりしないときは、当て推量の場面・気持ちを出さず、近いものを選んでもらう（P45-02）', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  await page.getByPlaceholder('ご本人の言葉を文字で入力').fill('次のニュースです');
  await page.getByRole('button', { name: '選ぶ' }).click();
  await expect(page.getByText('場面がはっきりしません。近いものを選んでください')).toBeVisible();
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByText(/気持ち：/)).toHaveCount(0);
  // あいさつは、困りごとの場面にしない（P45-01）
  await page.getByPlaceholder('ご本人の言葉を文字で入力').fill('ありがとう');
  await page.getByRole('button', { name: '選ぶ' }).click();
  await expect(page.getByText('あいさつ・ふだんの会話').first()).toBeVisible();
  await expect(page.getByText('こちらこそ、ありがとうございます')).toBeVisible();
});

test('痛みの言葉で緊急の通知が全画面に出る（12.1）', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('button', { name: /お話を聴く/ }).click();
  await page.getByPlaceholder('ご本人の言葉を文字で入力').fill('胸が痛い、苦しい');
  await page.getByRole('button', { name: '選ぶ' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText('身体の痛み');
  await dialog.getByRole('button', { name: '対応する' }).click();
  await expect(dialog).toBeHidden();
});

test('状況相談でケース別アドバイスが見つかる', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('link', { name: /こんな時は/ }).first().click();
  await page.getByPlaceholder(/夕方になると/).fill('お風呂に誘うと怒って手を払う');
  await page.getByRole('button', { name: '探す' }).click();
  await expect(page.locator('ol > li').first()).toBeVisible();
  await expect(page.getByText(/お風呂|入浴/).first()).toBeVisible();
});

test('ケース集で場面を選ぶと選択肢を畳み、「選び直す」で開ける（P12-03）', async ({ page }) => {
  await setupWithPatient(page);
  await page.goto('./#/cases');
  await page.getByRole('button', { name: '起床・朝' }).click();
  await expect(page.getByRole('button', { name: /場面：起床・朝/ })).toBeVisible();
  // ほかの場面は畳まれて見えない
  await expect(page.locator('button[aria-pressed]')).toHaveCount(0);
  await page.getByRole('button', { name: /選び直す/ }).click();
  await expect(page.getByRole('button', { name: /起床・朝/, pressed: true })).toBeVisible();
  await page.getByRole('button', { name: /起床・朝/ }).click();
  await expect(page.getByRole('button', { name: /起床・朝/, pressed: false })).toBeVisible();
});

test('ホーム画面に追加の手順は「端末での手順」で開き、閉じられる（P12-02）', async ({ page }) => {
  await setupWithPatient(page);
  await expect(page.getByText(/アイコンから全画面で開けて/)).toBeVisible();
  const toggle = page.getByRole('button', { name: '端末での手順' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByText('iPhone・iPad（Safari）')).toBeHidden();
  await toggle.click();
  await expect(page.getByText('iPhone・iPad（Safari）')).toBeVisible();
  await expect(page.locator('#install-steps svg').first()).toBeVisible();
  await page.getByRole('button', { name: '手順を閉じる' }).click();
  await expect(page.getByText('iPhone・iPad（Safari）')).toBeHidden();
});

test('聞き取りの画面：下の段は「話す」「アシスト」「開始⇆一時停止」。クイックを押すと一時停止する（P14-01）', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('link', { name: /言葉をえらぶ/ }).click();
  const nav = page.getByRole('navigation', { name: '話す人の切り替え' });
  await expect(nav.getByRole('button')).toHaveCount(3);
  await expect(nav.getByRole('button', { name: /相談/ })).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'お話を聴く' })).toBeVisible();
  // 聞き取りの「開始」はこの1つだけ
  await expect(page.getByRole('button', { name: 'お話を聴く' })).toHaveCount(1);
});

test('知って得する！お役立ちナビ：項目を選ぶと記事が出る（P14-06・P21-01）', async ({ page }) => {
  await setupWithPatient(page);
  await page.getByRole('link', { name: /お役立ちナビ/ }).click();
  await expect(page.getByRole('heading', { name: '知って得する！お役立ちナビ' })).toBeVisible();
  await expect(page.getByText('🚧 工事中')).toHaveCount(0);
  await page.getByRole('link', { name: /認知症の基礎知識/ }).click();
  await expect(page.getByRole('heading', { level: 3, name: '1. ふつうの「もの忘れ」と「認知症」の違い' })).toBeVisible();
  await expect(page.getByText('ヒントをもらっても思い出せない。')).toBeVisible();
  await expect(page.getByText('🚧 工事中')).toHaveCount(0);
  await page.getByRole('link', { name: '一覧へ戻る' }).click();
  await expect(page.getByRole('link', { name: /介護する人のこころとからだ/ })).toBeVisible();
});

test('相談できる窓口：国の検索ページへのリンクと、画面の中だけの相談メモ（P21-01）', async ({ page }) => {
  await setupWithPatient(page);
  await page.goto('./#/navi/consult');
  const link = page.getByRole('link', { name: /介護サービス情報公表システムを開く/ });
  await expect(link).toHaveAttribute('href', 'https://www.kaigokensaku.mhlw.go.jp/');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/u);
  const memo = page.getByTestId('consult-memo');
  await expect(memo).toContainText('・相談する人：（本人／家族など）');
  await expect(memo).not.toContainText('【相談したいこと】');
  await page.getByRole('radio', { name: '家族' }).check();
  await page.getByRole('checkbox', { name: '施設を探したい' }).check();
  await page.getByRole('textbox', { name: 'そのほか伝えたいこと' }).fill('夜に何度も起きる');
  await expect(memo).toContainText('・相談する人：家族');
  await expect(memo).toContainText('【相談したいこと】');
  await expect(memo).toContainText('・施設を探したい');
  await expect(memo).toContainText('【そのほか】');
  await expect(memo).toContainText('・夜に何度も起きる');
  await page.getByRole('button', { name: 'メモを消す' }).click();
  await expect(memo).not.toContainText('施設を探したい');
  await expect(page.getByRole('radio', { name: '家族' })).not.toBeChecked();
});

test('食事・入浴・排せつの工夫：記事の最後に広告の枠（画像・リンク・価格）がある（P29-01）', async ({ page }) => {
  await setupWithPatient(page);
  await page.goto('./#/navi/daily');
  const ad = page.getByRole('region', { name: '広告' });
  await expect(ad).toBeVisible();
  const link = ad.getByRole('link', { name: /ひまわり ニュープロパッドナイト/ });
  await expect(link).toHaveAttribute('href', /^https:\/\/rpx\.a8\.net\/svt\/ejp\?a8mat=4BIS2Q\+66O50Y\+2HOM\+BWGDT&rakuten=y&a8ejpredirect=/u);
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /sponsored/u);
  await expect(ad.getByText('価格:9834円 (2026/12/16 13:52時点) 感想(120件)')).toBeVisible();
  // 素材の商品画像と、計測用の 1px の画像（P29-01・ADR-0019）
  await expect(ad.locator('img')).toHaveCount(2);
  await expect(ad.locator('img').first()).toHaveAttribute('src', /^https:\/\/thumbnail\.image\.rakuten\.co\.jp\//u);
  await expect(ad.locator('img').nth(1)).toHaveAttribute('src', 'https://www14.a8.net/0.gif?a8mat=4BIS2Q+66O50Y+2HOM+BWGDT');
  // 文字のリンクは1つだけが読み上げ・キーボードの対象（画像のリンクは隠す）
  await expect(ad.getByRole('link')).toHaveCount(1);
});

test('患者を選ばずに「聞き取り開始」を押すと、クイック入力と同じく「患者を選んでください」と「患者を選ぶ」が出る（P30-01）', async ({ page }) => {
  await setupAdmin(page);
  const start = page.getByRole('button', { name: /お話を聴く/ });
  await expect(start).toBeEnabled();
  await start.click();
  await expect(page).toHaveURL(/#\/support$/u);
  await expect(page.getByText('寄り添う方を選んでください')).toBeVisible();
  await page.getByRole('button', { name: '寄り添う方を選ぶ' }).click();
  await expect(page).toHaveURL(/#\/patients$/u);
});
