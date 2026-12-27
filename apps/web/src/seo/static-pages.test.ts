// @vitest-environment jsdom
import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { heroText } from '../messages/screens/hero';
import { naviText } from '../messages/screens/navi';
import { setupText } from '../messages/screens/setup';
import { staticPagesText } from '../messages/screens/staticPages';
import { INTRO_ID, keepIntro, removeIntro } from './intro';
import {
  articleItems,
  articleJsonLd,
  describe as describeItem,
  esc,
  jsonLdScript,
  renderArticlePage,
  renderNaviIndexPage,
  renderSitemap,
  renderTopIntro,
  ROBOTS_META,
  SHARE_IMAGE,
  shareImageUrl,
  topJsonLd,
} from './static-pages';

const ctx = { csp: "default-src 'self'", base: '/' };

/** JSON-LD を取り出して読む */
function ldOf(html: string): { '@graph': { '@type': string }[] } {
  const m = /<script type="application\/ld\+json">(.*?)<\/script>/su.exec(html);
  expect(m).not.toBeNull();
  return JSON.parse(m![1]!) as { '@graph': { '@type': string }[] };
}

describe('検索エンジン向けのページ（P35）', () => {
  it('本文のある記事だけをページにする（介護施設ナビは除く）', () => {
    const ids = articleItems().map((x) => x.id);
    expect(ids).toContain('daily');
    expect(ids).not.toContain('facility');
    expect(ids.length).toBe(naviText.items.filter((x) => !x.affiliate && x.body.length).length);
  });

  it('HTML と JSON-LD の中の文字を逃がす', () => {
    expect(esc('<a href="x">&\'')).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
    const s = jsonLdScript({ t: '</script><b>&' });
    expect(s).not.toContain('</script><b>');
    expect(JSON.parse(s.replace(/^<script[^>]*>/u, '').replace(/<\/script>$/u, ''))).toEqual({ t: '</script><b>&' });
  });

  it('記事のページ：題名・説明・canonical・見出し・本文・アプリへのリンク・構造化データ', () => {
    const items = articleItems();
    const daily = items.find((x) => x.id === 'daily')!;
    const html = renderArticlePage(daily, ctx, items);
    // 検索に出る題名・説明は articleMeta（P42-03）。見出し（h1）は記事の題名のまま
    expect(html).toContain('<title>認知症の方の食事・入浴・排せつの介護の工夫｜寄り添いノート</title>');
    expect(html).toContain('</span>食事・入浴・排せつの工夫</h1>');
    expect(html).toContain('<link rel="canonical" href="https://welfare.withub.jp/navi/daily/">');
    expect(html).toContain(`content="${esc(staticPagesText.articleMeta.daily.description)}"`);
    expect(html).toContain('食卓をシンプルにする');
    expect(html).toContain('<h1>');
    expect(html).toContain('href="/"');
    // スクリプトは JSON-LD だけ
    expect(html.match(/<script/gu)).toHaveLength(1);
    // 広告はアプリと同じく「広告」のラベルと sponsored を付ける
    expect(html).toContain('rel="sponsored noopener noreferrer"');
    expect(html).toContain(esc(naviText.articleAds.notes[0]!));
    // ほかの記事へのリンク（自分は除く）
    expect(html).toContain('href="/navi/sleep/"');
    expect(html).not.toContain('href="/navi/daily/"');
    const graph = ldOf(html)['@graph'];
    expect(graph.map((g) => g['@type'])).toEqual(['Article', 'Organization', 'BreadcrumbList']);
  });

  it('記事の構造化データ：見出し・URL・パンくずの3段', () => {
    const daily = articleItems().find((x) => x.id === 'daily')!;
    const ld = articleJsonLd(daily)['@graph'];
    const article = ld[0] as { headline: string; url: string };
    expect(article.headline).toBe('食事・入浴・排せつの工夫');
    expect(article.url).toBe('https://welfare.withub.jp/navi/daily/');
    const crumbs = ld[2] as { itemListElement: { position: number; item: string }[] };
    expect(crumbs.itemListElement.map((c) => c.item)).toEqual([
      'https://welfare.withub.jp/',
      'https://welfare.withub.jp/navi/',
      'https://welfare.withub.jp/navi/daily/',
    ]);
  });

  it('説明文は120文字まで', () => {
    for (const item of articleItems()) expect(describeItem(item).length).toBeLessThanOrEqual(120);
  });

  it('相談できる窓口のページには、国の検索ページへのリンクを出す', () => {
    const consult = articleItems().find((x) => x.consult)!;
    expect(renderArticlePage(consult, ctx)).toContain(`href="${naviText.consult.searchUrl}"`);
  });

  it('一覧のページ：すべての記事へのリンク', () => {
    const items = articleItems();
    const html = renderNaviIndexPage(ctx, items);
    for (const x of items) expect(html).toContain(`href="/navi/${x.id}/"`);
    expect(ldOf(html)['@graph'][0]!['@type']).toBe('CollectionPage');
  });

  it('トップの紹介：初めての画面と同じ説明・免責と、記事へのリンク', () => {
    const html = renderTopIntro(ctx);
    expect(html).toContain(`id="${INTRO_ID}"`);
    expect(html).toContain(esc(setupText.intro.overview));
    expect(html).toContain(esc(setupText.intro.disclaimer));
    expect(html).toContain('href="/navi/basics/"');
    // 写真入りの見出し（P37-01）：見出し（h1）と絵。「はじめる」は下の説明へ移る
    expect(html).toContain('<h1 id="yh-heading" class="yh-h1">');
    expect(html).toContain(esc(heroText.title));
    expect(html).toContain('src="/hero/day.webp"');
    expect(html).toContain(`href="#${INTRO_ID}-main"`);
    expect(html).toContain(`id="${INTRO_ID}-main"`);
    expect(html).not.toContain('<main');
    expect(html).not.toContain('<script');
  });

  it('トップの構造化データ：サイト・運営者・アプリ（無料）', () => {
    const graph = topJsonLd()['@graph'];
    expect(graph.map((g) => g['@type'])).toEqual(['WebSite', 'Organization', 'WebApplication']);
    expect((graph[2] as { offers: { price: string } }).offers.price).toBe('0');
  });

  it('サイトマップ：トップ・一覧・記事', () => {
    const xml = renderSitemap();
    expect(xml).toContain('<loc>https://welfare.withub.jp/</loc>');
    expect(xml).toContain('<loc>https://welfare.withub.jp/navi/</loc>');
    for (const x of articleItems()) expect(xml).toContain(`<loc>https://welfare.withub.jp/navi/${x.id}/</loc>`);
    expect(xml).not.toContain('lastmod');
  });
});

describe('検索された言葉に答える記事（P47）', () => {
  const page = (id: string) => renderArticlePage(articleItems().find((x) => x.id === id)!, ctx);

  it('介護保険：検索用の見出し・題名と、入り方・若いうち・ポイントの節がある', () => {
    const html = page('insurance');
    expect(html).toContain('<title>介護保険とは？入り方・保険料・使い方をわかりやすく｜寄り添いノート</title>');
    expect(html).toContain('</span>介護保険とは？しくみ・入り方・使い方をわかりやすく</h1>');
    for (const h of ['介護保険とは？わかりやすく言うと', '介護保険のポイント5つ', '介護保険の入り方：手続きはいりません', '40歳になる前の、若いうちは？']) {
      expect(html).toContain(`>${h}</h2>`);
    }
    // もとの原稿の節も残っている
    expect(html).toContain('>2. サービスを使うまでの5つの流れ</h2>');
  });

  it('相談窓口：地域包括支援センターの説明と、困りごと別の相談先。検索ページへのリンクは最初の段落のすぐ下', () => {
    const html = page('consult');
    expect(html).toContain('>困りごと別の相談先</h2>');
    expect(html.indexOf(naviText.consult.searchUrl)).toBeLessThan(html.indexOf('介護の相談は、まず地域包括支援センターへ</h2>'));
  });

  it('バリデーション療法：説明とテクニックの節がある。効果の節は置かない（P47-05）', () => {
    const html = page('validation');
    expect(html).toContain('>バリデーション療法とは？</h2>');
    expect(html).toContain('>バリデーション療法の主なテクニック</h2>');
    expect(html).not.toContain('効果はある？');
  });

  it('介護保険とバリデーションの記事だけに目次を出し、目次のリンク先がすべてある', () => {
    for (const x of articleItems()) {
      const html = renderArticlePage(x, ctx);
      const toc = /<nav class="sp-toc".*?<\/nav>/su.exec(html)?.[0];
      expect(Boolean(toc), x.id).toBe(['insurance', 'validation'].includes(x.id));
      for (const [, id] of (toc ?? '').matchAll(/href="#(s\d+)"/gu)) expect(html, x.id).toContain(`<h2 id="${id}">`);
    }
  });

  it('節のリンクは、ある記事か https のページだけ。資料は https で、確かめた日がある', () => {
    const items = articleItems();
    const ids = items.map((x) => x.id);
    for (const x of items) {
      for (const l of x.body.flatMap((s) => s.links ?? [])) expect(l.href.startsWith('https://') || (ids.includes(l.href) && l.href !== x.id), `${x.id} → ${l.href}`).toBe(true);
      for (const s of x.sources ?? []) expect(new URL(s.url).protocol).toBe('https:');
      if (x.sources) expect(x.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/u);
    }
  });

  it('資料と確かめた日を出し、構造化データの dateModified にも入れる（日付のない記事には付けない）', () => {
    const insurance = articleItems().find((x) => x.id === 'insurance')!;
    const html = page('insurance');
    expect(html).toContain('参考にした資料');
    expect(html).toContain('<time datetime="2026-12-28">内容を資料で確かめた日：2026年12月28日</time>');
    expect(articleJsonLd(insurance)['@graph'][0]).toMatchObject({ dateModified: '2026-12-28', headline: '介護保険とは？しくみ・入り方・使い方をわかりやすく' });
    expect(articleJsonLd(articleItems().find((x) => x.id === 'daily')!)['@graph'][0]).not.toHaveProperty('dateModified');
  });

  it('記事の題名・説明は、検索結果で切れにくい長さ', () => {
    for (const [id, m] of Object.entries(staticPagesText.articleMeta)) {
      expect(m.title.length, id).toBeLessThanOrEqual(32);
      expect(m.description.length, id).toBeLessThanOrEqual(120);
    }
  });
});

describe('トップの紹介を取り除く（P35-02）', () => {
  it('起動中・起動できない・プライベートの警告では残し、ほかの画面では取り除く', () => {
    expect(keepIntro('loading')).toBe(true);
    expect(keepIntro('error')).toBe(true);
    expect(keepIntro('private')).toBe(true);
    for (const p of ['setup', 'locked', 'ready', 'inapp'] as const) expect(keepIntro(p)).toBe(false);
  });

  it('紹介の要素を取り除く（なくても失敗しない）', () => {
    document.body.innerHTML = `<div id="root"></div>${renderTopIntro(ctx)}`;
    expect(document.getElementById(INTRO_ID)).not.toBeNull();
    removeIntro();
    expect(document.getElementById(INTRO_ID)).toBeNull();
    expect(() => removeIntro()).not.toThrow();
  });
});

describe('ほかのサイトへのリンク（P36-01）', () => {
  it('記事・一覧・トップの紹介のフッターに、Wit-Hub と大家さんになる前にへのリンクがある', () => {
    const items = articleItems();
    for (const html of [renderArticlePage(items[0]!, ctx, items), renderNaviIndexPage(ctx, items), renderTopIntro(ctx, items)]) {
      expect(html).toContain('aria-label="Wit-Hub のサイト"');
      expect(html).toContain('<a href="https://withub.jp/">');
      expect(html).toContain('<a href="https://landlord.withub.jp/">');
    }
  });
});

describe('共有したときの画像（P38-01）', () => {
  // テストは apps/web で動く（jsdom の環境では import.meta.url を file: の URL として使えない）
  const webFile = (p: string) => resolve(process.cwd(), p);
  const publicFile = (p: string) => webFile(`public/${p}`);

  /** JPEG の大きさ（SOF の幅・高さ）を読む */
  function jpegSize(buf: Buffer): { width: number; height: number } {
    let i = 2;
    while (i < buf.length) {
      const marker = buf[i + 1]!;
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 0xc0 && marker <= 0xc3) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
      i += 2 + len;
    }
    throw new Error('JPEG の大きさを読めませんでした');
  }

  it('画像は横長の 1200×630 で、軽い（200 KB 未満）', () => {
    const file = publicFile(SHARE_IMAGE.path);
    expect(jpegSize(readFileSync(file))).toEqual({ width: SHARE_IMAGE.width, height: SHARE_IMAGE.height });
    expect(statSync(file).size).toBeLessThan(200 * 1024);
  });

  it('記事と一覧のページ：大きな画像のカード・画像の大きさと説明・大きな画像の許可', () => {
    const items = articleItems();
    for (const html of [renderArticlePage(items[0]!, ctx, items), renderNaviIndexPage(ctx, items)]) {
      expect(html).toContain(`<meta property="og:image" content="${shareImageUrl()}">`);
      expect(html).toContain('<meta property="og:image:width" content="1200">');
      expect(html).toContain('<meta property="og:image:height" content="630">');
      expect(html).toContain(`<meta property="og:image:alt" content="${esc(SHARE_IMAGE.alt)}">`);
      expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(html).toContain(`<meta name="robots" content="${ROBOTS_META}">`);
      expect(html).not.toContain('icon-512');
    }
    const article = articleJsonLd(items[0]!)['@graph'][0] as { image: { url: string; width: number } };
    expect(article.image.url).toBe(shareImageUrl());
    expect(article.image.width).toBe(1200);
  });

  it('トップ（index.html）も同じ画像・カード・許可', () => {
    const html = readFileSync(webFile('index.html'), 'utf8');
    expect(html).toContain(`<meta property="og:image" content="${shareImageUrl()}" />`);
    expect(html).toContain(`<meta property="og:image:width" content="${SHARE_IMAGE.width}" />`);
    expect(html).toContain(`<meta property="og:image:height" content="${SHARE_IMAGE.height}" />`);
    expect(html).toContain(`<meta property="og:image:alt" content="${esc(SHARE_IMAGE.alt)}" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain(`<meta name="robots" content="${ROBOTS_META}" />`);
  });
});

describe('トップの題名（P38-02）', () => {
  it('index.html の title と og:title は「認知症」「声かけ」を入れた題名', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    const t = staticPagesText.topTitle;
    expect(t).toContain('認知症');
    expect(t).toContain('声かけ');
    expect(html).toContain(`<title>${t}</title>`);
    expect(html).toContain(`<meta property="og:title" content="${t}" />`);
  });
});
