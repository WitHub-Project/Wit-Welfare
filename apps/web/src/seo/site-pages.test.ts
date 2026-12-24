import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { helpText } from '../messages/screens/help';
import { staticPagesText as M } from '../messages/screens/staticPages';
import { renderAboutPage, renderHelpPage } from './site-pages';
import { ABOUT_PAGE as about, articleItems, articleMeta, esc, renderArticlePage, renderNaviIndexPage, renderSitemap, renderTopIntro, topJsonLd } from './static-pages';

const ctx = { csp: "default-src 'self'", base: '/' };

function graphOf(html: string): { '@type': string }[] {
  const m = /<script type="application\/ld\+json">(.*?)<\/script>/su.exec(html);
  expect(m).not.toBeNull();
  return (JSON.parse(m![1]!) as { '@graph': { '@type': string }[] })['@graph'];
}

describe('「このサイトについて」と「使い方とよくある質問」の静的なページ（P42-01）', () => {
  it('このサイトについて：アプリと同じ文・canonical・構造化データ。スクリプトは JSON-LD だけ', () => {
    const html = renderAboutPage(ctx);
    expect(html).toContain(`<title>${esc(M.aboutTitle)}</title>`);
    expect(html).toContain('<link rel="canonical" href="https://welfare.withub.jp/about/">');
    for (const s of about.sections) {
      expect(html).toContain(`<h2>${esc(s.heading)}</h2>`);
      for (const t of s.paras ?? []) expect(html).toContain(esc(t));
    }
    // アプリの中の画面へのリンクは # を付け、外部のページはそのまま
    expect(html).toContain('href="/#/external"');
    expect(html).toContain('href="https://withub.jp/"');
    expect(html.match(/<script/gu)).toHaveLength(1);
    expect(graphOf(html).map((g) => g['@type'])).toEqual(['AboutPage', 'Organization', 'BreadcrumbList']);
  });

  it('使い方とよくある質問：すべての質問と答え・困ったときの表を、開いたまま出す', () => {
    const html = renderHelpPage(ctx);
    expect(html).toContain('<link rel="canonical" href="https://welfare.withub.jp/help/">');
    for (const [q, a] of helpText.faq) expect(html).toContain(`<h3>${esc(q)}</h3><p>${esc(a)}</p>`);
    for (const row of helpText.trouble) for (const cell of row) expect(html).toContain(esc(cell));
    expect(html).not.toContain('<details');
    expect(graphOf(html).map((g) => g['@type'])).toEqual(['WebPage', 'Organization', 'BreadcrumbList']);
  });

  it('記事・一覧・トップのフッターから、2つのページへ移れる。サイトマップにも載る', () => {
    const items = articleItems();
    for (const html of [renderArticlePage(items[0]!, ctx, items), renderNaviIndexPage(ctx, items), renderTopIntro(ctx, items), renderAboutPage(ctx), renderHelpPage(ctx)]) {
      expect(html).toContain('<a href="/about/">');
      expect(html).toContain('<a href="/help/">');
      expect(html).not.toContain('href="/#/about"');
      expect(html).toContain('href="/#/privacy"');
    }
    const xml = renderSitemap();
    expect(xml).toContain('<loc>https://welfare.withub.jp/about/</loc>');
    expect(xml).toContain('<loc>https://welfare.withub.jp/help/</loc>');
  });
});

describe('「寄り添いノートとは」と、検索に出る題名・説明（P42-02・P42-03）', () => {
  it('トップの紹介と構造化データに、「このサイトについて」と同じ「寄り添いノートとは」が入る', () => {
    const what = about.sections[0]!;
    const html = renderTopIntro(ctx);
    expect(html).toContain(`<h2>${esc(what.heading)}</h2>`);
    for (const t of what.paras ?? []) expect(html).toContain(esc(t));
    expect((topJsonLd()['@graph'][2] as { description: string }).description).toBe(what.paras![0]);
  });

  it('すべての記事に題名と説明があり、長すぎない。題名はどれも違う', () => {
    const metas = articleItems().map((x) => {
      expect(Object.keys(M.articleMeta)).toContain(x.id);
      return articleMeta(x);
    });
    for (const m of metas) {
      expect(m.title.length).toBeLessThanOrEqual(30);
      expect(m.description.length).toBeLessThanOrEqual(120);
    }
    expect(new Set(metas.map((m) => m.title)).size).toBe(metas.length);
  });

  it('index.html の説明は topDescription と同じ（description・og:description）', () => {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    expect(html).toContain(`<meta name="description" content="${M.topDescription}" />`);
    expect(html).toContain(`<meta property="og:description" content="${M.topDescription}" />`);
    expect(M.topDescription.length).toBeLessThanOrEqual(120);
  });
});
