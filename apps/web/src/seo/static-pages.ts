/**
 * 検索エンジン向けの静的なページ（P35-01〜P35-03・ADR-0022）。
 *
 * アプリは HashRouter で、初めて開いた人には登録の画面が出るので、お役立ちナビの記事は検索に載らない（ADR-0018）。
 * そこで、ビルドのときに次のものを HTML の文字列として作る（vite.config.ts の seoPages が使う）。
 * - 記事ごとのページ `/navi/<id>/` と一覧 `/navi/`（スクリプトなしで読める。アプリへのリンク付き）
 * - トップ（index.html）に最初から入れておく紹介と記事へのリンク（アプリが起動したら App が取り除く）
 * - 構造化データ（JSON-LD）とサイトマップ
 *
 * 文はすべて messages の文言を使い、ここでは作らない。外へ送る通信・スクリプトは足さない（CLAUDE.md）
 */
import { APP_NAME, APP_SUBTITLE, BRAND_NAME } from '../messages/ja';
import { heroText } from '../messages/screens/hero';
import { naviText, type AffiliateLink, type NaviItem, type NaviLink, type NaviSection } from '../messages/screens/navi';
import { setupText } from '../messages/screens/setup';
import { helpText } from '../messages/screens/help';
import { OPERATOR, SITE_URL, siteInfoText, type InfoPage } from '../messages/screens/siteInfo';
import { staticPagesText as M } from '../messages/screens/staticPages';
import { dateJa } from '../messages/date';
import { HERO_IMAGES } from '../ui/hero-images';
import { INTRO_ID } from './intro';

/** 静的なページにする記事（本文のあるものだけ。介護施設ナビは広告の枠だけなので除く） */
export function articleItems(items: readonly NaviItem[] = naviText.items): NaviItem[] {
  return items.filter((x) => !x.affiliate && x.body.length > 0);
}

export const articlePath = (id: string) => `navi/${id}/`;
export const NAVI_INDEX_PATH = 'navi/';
/** 「このサイトについて」「使い方とよくある質問」の静的なページ（P42-01。中身は site-pages.ts） */
export const ABOUT_PATH = 'about/';
export const HELP_PATH = 'help/';

const aboutPage: InfoPage | undefined = siteInfoText.pages.find((p) => p.path === '/about');
if (!aboutPage) throw new Error('siteInfo.ts: /about is missing');
/** このサイトについて（アプリの #/about と同じもの） */
export const ABOUT_PAGE: InfoPage = aboutPage;
/** 「寄り添いノートとは」の節。トップの紹介と構造化データでも使う（P42-02） */
const WHAT_IS = ABOUT_PAGE.sections[0]!;

/** HTML の本文・属性に入れる文字を逃がす */
export function esc(s: string): string {
  return s.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;').replace(/"/gu, '&quot;').replace(/'/gu, '&#39;');
}

/**
 * JSON-LD を <script> に入れる形にする。`</script>` などで閉じられないよう、< > & を \u で書く
 */
export function jsonLdScript(data: unknown): string {
  const json = JSON.stringify(data).replace(/</gu, '\\u003c').replace(/>/gu, '\\u003e').replace(/&/gu, '\\u0026');
  return `<script type="application/ld+json">${json}</script>`;
}

/** 説明文（meta description）：本文の最初の段落か要点から、およそ120文字まで */
export function describe(item: NaviItem, max = 120): string {
  const first = item.body.flatMap((s) => [...(s.paras ?? []), ...(s.points ?? []).map((p) => p.text ?? p.title ?? '')]).find((t) => t.trim());
  const text = `${item.title}（${item.sub}）。${first ?? ''}`.trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** 検索に出す題名と説明（P42-03）。決めていない記事は、記事の題名と本文の最初の段落から作る */
export function articleMeta(item: NaviItem): { title: string; description: string; h1: string } {
  const metas: Readonly<Record<string, { title: string; description: string; h1?: string }>> = M.articleMeta;
  const meta = metas[item.id] ?? { title: item.title, description: describe(item) };
  // 見出し（h1）は、決めたもの（P47-01）がなければ記事の題名
  return { ...meta, h1: meta.h1 ?? item.title };
}

export const abs = (path: string) => new URL(path, SITE_URL).href;

/**
 * SNS・検索で共有されたときの画像（P38-01・ADR-0025）。昼の見出しの絵とロゴから作った横長（1.91:1）の絵。
 * index.html の og:image も同じもの（static-pages.test.ts で確かめる）
 */
export const SHARE_IMAGE = { path: 'brand/share.jpg', width: 1200, height: 630, alt: M.shareImageAlt } as const;
export const shareImageUrl = () => abs(SHARE_IMAGE.path);

/** 検索結果に大きな画像を出してよいことを伝える（P38-01） */
export const ROBOTS_META = 'max-image-preview:large';

/** 運営者（構造化データの publisher・author） */
export function organizationLd() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_URL}#organization`,
    name: OPERATOR,
    url: SITE_URL,
    logo: { '@type': 'ImageObject', url: abs('brand/wit-welfare.png') },
  };
}

/** トップの構造化データ：サイト・運営者・アプリ */
export function topJsonLd() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: APP_NAME, url: SITE_URL, inLanguage: 'ja', publisher: { '@id': `${SITE_URL}#organization` } },
      organizationLd(),
      {
        '@type': 'WebApplication',
        name: APP_NAME,
        alternateName: `${APP_NAME} ${APP_SUBTITLE}`,
        url: SITE_URL,
        // 「AIが文を作る」と読まれないよう、定型文から候補を出すことがわかる「寄り添いノートとは」の文を使う（P42-02）
        description: WHAT_IS.paras?.[0] ?? setupText.intro.overview,
        applicationCategory: 'HealthApplication',
        operatingSystem: 'Any',
        browserRequirements: M.browserRequirements,
        inLanguage: 'ja',
        isAccessibleForFree: true,
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY' },
        publisher: { '@id': `${SITE_URL}#organization` },
      },
    ],
  };
}

export function breadcrumbLd(trail: readonly { name: string; path: string }[]) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, item: abs(t.path) })),
  };
}

/** 記事のページの構造化データ：記事とパンくず */
export function articleJsonLd(item: NaviItem) {
  const url = abs(articlePath(item.id));
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Article',
        '@id': `${url}#article`,
        headline: articleMeta(item).h1,
        description: articleMeta(item).description,
        // 資料で確かめて直した日（P47-03）。日付のない記事には付けない
        ...(item.checkedOn ? { dateModified: item.checkedOn } : {}),
        inLanguage: 'ja',
        url,
        mainEntityOfPage: url,
        image: { '@type': 'ImageObject', url: shareImageUrl(), width: SHARE_IMAGE.width, height: SHARE_IMAGE.height },
        isAccessibleForFree: true,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: APP_NAME, url: SITE_URL },
        author: { '@id': `${SITE_URL}#organization` },
        publisher: { '@id': `${SITE_URL}#organization` },
      },
      organizationLd(),
      breadcrumbLd([
        { name: M.home, path: '' },
        { name: naviText.title, path: NAVI_INDEX_PATH },
        { name: item.title, path: articlePath(item.id) },
      ]),
    ],
  };
}

/** 記事の一覧のページの構造化データ：一覧とパンくず */
export function naviIndexJsonLd(items: readonly NaviItem[]) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        name: naviText.title,
        description: M.naviDescription,
        inLanguage: 'ja',
        url: abs(NAVI_INDEX_PATH),
        isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: APP_NAME, url: SITE_URL },
        mainEntity: {
          '@type': 'ItemList',
          itemListElement: items.map((x, i) => ({ '@type': 'ListItem', position: i + 1, name: x.title, url: abs(articlePath(x.id)) })),
        },
      },
      breadcrumbLd([
        { name: M.home, path: '' },
        { name: naviText.title, path: NAVI_INDEX_PATH },
      ]),
    ],
  };
}

// ---- 本文 ----

/** 節の終わりのリンク（P47-02）。https:// は外部のページ、それ以外はほかの記事の ID */
function linksHtml(ctx: PageContext, links: readonly NaviLink[]): string {
  const lis = links.map((l) =>
    l.href.startsWith('https://')
      ? `<li><a href="${esc(l.href)}" target="_blank" rel="noopener noreferrer">${esc(l.label)}<small>${esc(naviText.newTab)}</small></a></li>`
      : `<li><a href="${ctx.base}${articlePath(l.href)}">${esc(l.label)}</a></li>`,
  );
  return `<ul class="sp-links">${lis.join('')}</ul>`;
}

/** 節の見出しの番地。目次と、検索の結果から節へ直接とぶために使う（P47-02） */
const sectionId = (index: number) => `s${index + 1}`;

/** 見出しがこの数以上の記事に、目次を出す（P47-02） */
const TOC_MIN = 7;

function tocHtml(sections: readonly NaviSection[]): string {
  const lis = sections.flatMap((s, i) => (s.heading ? [`<li><a href="#${sectionId(i)}">${esc(s.heading)}</a></li>`] : []));
  return lis.length < TOC_MIN ? '' : `<nav class="sp-toc" aria-label="${esc(M.tocLabel)}"><p>${esc(M.tocLabel)}</p><ul>${lis.join('')}</ul></nav>`;
}

/** 参考にした資料と、内容を確かめた日（P47-03） */
function sourcesHtml(item: NaviItem): string {
  if (!item.sources?.length) return '';
  const lis = item.sources.map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.label)}</a></li>`).join('');
  const checked = item.checkedOn ? `<p><time datetime="${esc(item.checkedOn)}">${esc(naviText.checkedLabel + dateJa(item.checkedOn))}</time></p>` : '';
  return `<section class="sp-section sp-sources"><h2>${esc(naviText.sourcesHeading)}</h2><ul>${lis}</ul>${checked}</section>`;
}

function sectionHtml(ctx: PageContext, s: NaviSection, index: number): string {
  const parts: string[] = [];
  if (s.heading) parts.push(`<h2 id="${sectionId(index)}">${esc(s.heading)}</h2>`);
  for (const t of s.paras ?? []) parts.push(`<p>${esc(t)}</p>`);
  if (s.points?.length) {
    const lis = s.points.map((p) => {
      const sub = p.sub?.length ? `<ul class="sp-sub">${p.sub.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '';
      return `<li>${p.title ? `<strong>${esc(p.title)}</strong>` : ''}${p.text ? `<span>${esc(p.text)}</span>` : ''}${sub}</li>`;
    });
    parts.push(`<ul class="sp-points">${lis.join('')}</ul>`);
  }
  for (const t of s.after ?? []) parts.push(`<p>${esc(t)}</p>`);
  if (s.links?.length) parts.push(linksHtml(ctx, s.links));
  return `<section class="${s.tip ? 'sp-section sp-tip' : 'sp-section'}">${parts.join('')}</section>`;
}

/** 外から読み込んでよい画像か（CSP の img-src に足したオリジンだけ。Navi.tsx と同じ。P29-01・ADR-0019） */
const AD_IMAGE_ORIGINS = ['https://thumbnail.image.rakuten.co.jp/', 'https://www14.a8.net/'];
const adImage = (u?: string) => (u && AD_IMAGE_ORIGINS.some((o) => u.startsWith(o)) ? u : undefined);

/** 記事の最後の広告（アプリの記事と同じ素材・同じ説明。P29-01） */
function adsHtml(ads: readonly AffiliateLink[]): string {
  const links = ads.filter((l) => l.url.startsWith('https://'));
  if (!links.length) return '';
  const rel = 'sponsored noopener noreferrer';
  const lis = links.map((l) => {
    const img = adImage(l.image);
    const pixel = adImage(l.pixel);
    return [
      '<li>',
      img ? `<a href="${esc(l.url)}" target="_blank" rel="${rel}" tabindex="-1" aria-hidden="true"><img src="${esc(img)}" alt="" width="64" height="64"></a>` : '',
      `<div><a href="${esc(l.url)}" target="_blank" rel="${rel}">${esc(l.label)}<small>${esc(naviText.facility.newTab)}</small></a>`,
      l.note ? `<p>${esc(l.note)}</p>` : '',
      '</div>',
      pixel ? `<img class="sp-pixel" src="${esc(pixel)}" alt="" width="1" height="1">` : '',
      '</li>',
    ].join('');
  });
  const notes = naviText.articleAds.notes.map((n) => `<li>${esc(n)}</li>`).join('');
  return `<section class="sp-ad" aria-label="${esc(naviText.articleAds.region)}"><p><span class="sp-badge">${esc(naviText.facility.pr)}</span></p><ul class="sp-ad-list">${lis.join('')}</ul><ul class="sp-notes">${notes}</ul></section>`;
}

/** 相談できる窓口の記事：国の検索ページへのリンク（アプリと同じ）。相談メモはアプリの中だけ */
function consultHtml(): string {
  const C = naviText.consult;
  return [
    '<section class="sp-section sp-box">',
    `<h2>${esc(C.searchHeading)}</h2>`,
    `<p>${esc(C.searchBody)}</p>`,
    `<p><a href="${esc(C.searchUrl)}" target="_blank" rel="noopener noreferrer">${esc(C.searchLabel)}<small>${esc(C.newTab)}</small></a></p>`,
    '</section>',
    `<p class="sp-muted">${esc(M.consultMemoNote)}</p>`,
  ].join('');
}

// ---- ページの枠 ----

export interface PageContext {
  /** <meta> の CSP（本番ビルドと同じもの） */
  csp: string;
  /** サイトのルートからの相対で書いたベース（例：'/'） */
  base: string;
}

export function head(o: { title: string; description: string; path: string; ld: unknown; ctx: PageContext; ogType: string }): string {
  const url = abs(o.path);
  return [
    '<!doctype html>',
    '<html lang="ja">',
    '<head>',
    '<meta charset="UTF-8">',
    `<meta http-equiv="Content-Security-Policy" content="${esc(o.ctx.csp)}">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
    '<meta name="theme-color" content="#2f5d50">',
    `<title>${esc(o.title)}</title>`,
    `<meta name="description" content="${esc(o.description)}">`,
    `<link rel="canonical" href="${esc(url)}">`,
    `<meta property="og:type" content="${esc(o.ogType)}">`,
    `<meta property="og:site_name" content="${esc(APP_NAME)}">`,
    `<meta property="og:title" content="${esc(o.title)}">`,
    `<meta property="og:description" content="${esc(o.description)}">`,
    `<meta property="og:url" content="${esc(url)}">`,
    `<meta property="og:image" content="${esc(shareImageUrl())}">`,
    `<meta property="og:image:width" content="${SHARE_IMAGE.width}">`,
    `<meta property="og:image:height" content="${SHARE_IMAGE.height}">`,
    `<meta property="og:image:alt" content="${esc(SHARE_IMAGE.alt)}">`,
    '<meta property="og:locale" content="ja_JP">',
    '<meta name="twitter:card" content="summary_large_image">',
    `<meta name="robots" content="${ROBOTS_META}">`,
    '<meta name="referrer" content="no-referrer">',
    `<link rel="icon" type="image/png" href="${o.ctx.base}icons/icon-192.png">`,
    `<link rel="apple-touch-icon" href="${o.ctx.base}icons/icon-180.png">`,
    `<link rel="stylesheet" href="${o.ctx.base}pages.css">`,
    jsonLdScript(o.ld),
    '</head>',
  ].join('\n');
}

export function siteHeader(ctx: PageContext): string {
  return `<header class="sp-header"><a class="sp-brand" href="${ctx.base}"><img src="${ctx.base}brand/wit-welfare.png" alt="" width="683" height="120"><span><span class="sp-name">${esc(APP_NAME)}</span><span class="sp-subtitle">${esc(APP_SUBTITLE)}</span></span></a></header>`;
}

export function breadcrumb(ctx: PageContext, trail: readonly { name: string; path?: string }[]): string {
  const lis = trail.map((t) => (t.path === undefined ? `<li aria-current="page">${esc(t.name)}</li>` : `<li><a href="${ctx.base}${t.path}">${esc(t.name)}</a></li>`));
  return `<nav class="sp-crumbs" aria-label="${esc(M.breadcrumbLabel)}"><ol>${lis.join('')}</ol></nav>`;
}

/** アプリを開く案内 */
export function openApp(ctx: PageContext): string {
  return `<aside class="sp-cta"><p>${esc(M.openAppNote)}</p><p><a class="sp-button" href="${ctx.base}">${esc(M.openApp)}</a></p></aside>`;
}

/** 記事へのリンクの一覧 */
function articleList(ctx: PageContext, items: readonly NaviItem[]): string {
  const lis = items.map(
    (x) => `<li><a href="${ctx.base}${articlePath(x.id)}"><span class="sp-icon" aria-hidden="true">${esc(x.icon)}</span><span><strong>${esc(x.title)}</strong><small>${esc(x.sub)}</small></span></a></li>`,
  );
  return `<ul class="sp-list">${lis.join('')}</ul>`;
}

/** フッター：サイトの情報（静的なページのあるものはそこへ、ほかはアプリの中のページ）・同じ運営のほかのサイト（P36-01）・運営者 */
export function siteFooter(ctx: PageContext): string {
  const pages: { href: string; title: string }[] = siteInfoText.pages.map((p) => ({
    href: p.path === ABOUT_PAGE.path ? `${ctx.base}${ABOUT_PATH}` : `${ctx.base}#${p.path}`,
    title: p.title,
  }));
  pages.splice(1, 0, { href: `${ctx.base}${HELP_PATH}`, title: helpText.title });
  const links = pages.map((p) => `<li><a href="${esc(p.href)}">${esc(p.title)}</a></li>`).join('');
  const sites = M.relatedSites.map((x) => `<li><a href="${esc(x.href)}">${esc(x.label)}</a></li>`).join('');
  return `<footer class="sp-footer"><nav aria-label="${esc(M.siteInfoLabel)}"><ul>${links}</ul></nav><nav class="sp-sites" aria-label="${esc(M.relatedSitesLabel)}"><ul>${sites}</ul></nav><p>${esc(M.operatorLabel)}：${esc(OPERATOR)}</p></footer>`;
}

/** 記事のページ（/navi/<id>/） */
export function renderArticlePage(item: NaviItem, ctx: PageContext, all: readonly NaviItem[] = articleItems()): string {
  const others = all.filter((x) => x.id !== item.id);
  const meta = articleMeta(item);
  // 相談窓口の記事は、検索ページへのリンクを最初の段落のすぐ下に出す（「次の国の検索ページ」と続くため。P47-01）
  const sections = item.body.map((s, i) => sectionHtml(ctx, s, i));
  if (item.consult) sections.splice(1, 0, consultHtml());
  const body = [
    tocHtml(item.body),
    ...sections,
    item.ads ? adsHtml(item.ads) : '',
    sourcesHtml(item),
    `<p class="sp-disclaimer">${esc(M.disclaimer)}</p>`,
  ].join('');
  return [
    head({ title: `${meta.title}｜${APP_NAME}`, description: meta.description, path: articlePath(item.id), ld: articleJsonLd(item), ctx, ogType: 'article' }),
    '<body class="sp">',
    siteHeader(ctx),
    '<main class="sp-main">',
    breadcrumb(ctx, [{ name: M.home, path: '' }, { name: naviText.title, path: NAVI_INDEX_PATH }, { name: item.title }]),
    `<article class="sp-article"><h1><span aria-hidden="true">${esc(item.icon)} </span>${esc(meta.h1)}</h1><p class="sp-lead">${esc(item.sub)}</p>${body}</article>`,
    openApp(ctx),
    `<section class="sp-more"><h2>${esc(M.otherArticles)}</h2>${articleList(ctx, others)}</section>`,
    '</main>',
    siteFooter(ctx),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** 記事の一覧のページ（/navi/） */
export function renderNaviIndexPage(ctx: PageContext, items: readonly NaviItem[] = articleItems()): string {
  return [
    head({ title: `${naviText.title}｜${APP_NAME}`, description: M.naviDescription, path: NAVI_INDEX_PATH, ld: naviIndexJsonLd(items), ctx, ogType: 'website' }),
    '<body class="sp">',
    siteHeader(ctx),
    '<main class="sp-main">',
    breadcrumb(ctx, [{ name: M.home, path: '' }, { name: naviText.title }]),
    `<h1>${esc(naviText.title)}</h1>`,
    `<p class="sp-lead">${esc(M.naviDescription)}</p>`,
    articleList(ctx, items),
    openApp(ctx),
    '</main>',
    siteFooter(ctx),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/**
 * トップ（index.html）に最初から入れておく紹介。初めての画面（Setup）と同じ文言と、記事へのリンク。
 * アプリが起動するまでの間と、起動できなかったときに見える（検索エンジンの描画で起動できなかったときも）
 */
/**
 * トップの写真入りの見出し（P37-01）。初めての画面の見出し（ui/Hero.tsx）と同じクラスで、同じ見た目にする（動きはない）。
 * スクリプトは使わないので、「はじめる」は下の説明へのページ内リンクにする
 */
export function renderHero(ctx: PageContext, startHref: string): string {
  const H = heroText;
  // スクリプトなしで時刻はわからないので、昼の絵にする
  const pic = HERO_IMAGES.day;
  return [
    '<section class="yh yh-day" aria-labelledby="yh-heading" data-scene="day"><div class="yh-stage"><div class="yh-frame">',
    `<div class="yh-pic"><img class="yh-img" src="${ctx.base}${pic.src}" width="${pic.width}" height="${pic.height}" alt="" fetchpriority="high" decoding="async" /></div>`,
    '<div class="yh-shade" aria-hidden="true"></div>',
    `<div class="yh-bar"><p class="yh-name">${esc(APP_NAME)}</p><span class="yh-logo"><img class="yh-logo-img" src="${ctx.base}brand/wit-welfare.png" alt="${esc(BRAND_NAME)}" width="683" height="120" /></span></div>`,
    '<div class="yh-body"><div class="yh-text">',
    `<h1 id="yh-heading" class="yh-h1"><span class="yh-kicker">${esc(H.kicker)}</span><span class="yh-nw">${esc(H.title)}</span></h1>`,
    `<div class="yh-side"><p class="yh-lead">${esc(H.lead)}</p><div class="yh-go">`,
    `<a class="yh-btn yh-btn-main" href="${esc(startHref)}">${esc(H.start)}<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2v11M3 8l5 5 5-5" /></svg></a>`,
    `<a class="yh-btn yh-btn-sub" href="${ctx.base}${NAVI_INDEX_PATH}">${esc(H.navi)}</a>`,
    '</div></div></div></div></div></div></section>',
  ].join('');
}

export function renderTopIntro(ctx: PageContext, items: readonly NaviItem[] = articleItems()): string {
  const I = setupText.intro;
  const flow = I.flow.map((f) => `<li><strong>${esc(f.title)}</strong><span>${esc(f.text)}</span></li>`).join('');
  const notes = I.notes.map((n) => `<div><dt>${esc(n.label)}</dt><dd>${esc(n.value)}</dd></div>`).join('');
  return [
    `<section id="${INTRO_ID}" class="sp sp-intro" aria-label="${esc(M.introRegion)}">`,
    renderHero(ctx, `#${INTRO_ID}-main`),
    // アプリの画面に <main> があるので、ここでは <main> にしない
    `<div class="sp-main" id="${INTRO_ID}-main">`,
    `<p>${esc(I.overview)}</p>`,
    `<section class="sp-section"><h2>${esc(WHAT_IS.heading)}</h2>${(WHAT_IS.paras ?? []).map((t) => `<p>${esc(t)}</p>`).join('')}</section>`,
    `<section class="sp-section"><h2>${esc(I.flowTitle)}</h2><ol class="sp-points">${flow}</ol></section>`,
    `<section class="sp-section"><h2>${esc(I.notesTitle)}</h2><dl class="sp-notes-dl">${notes}</dl></section>`,
    `<section class="sp-section sp-box"><h2>${esc(I.disclaimerTitle)}</h2><p>${esc(I.disclaimer)}</p></section>`,
    `<section class="sp-more"><h2>${esc(M.articlesHeading)}</h2>${articleList(ctx, items)}<p><a href="${ctx.base}${NAVI_INDEX_PATH}">${esc(naviText.title)}</a></p></section>`,
    '</div>',
    siteFooter(ctx),
    '</section>',
  ].join('');
}

/** サイトマップ。lastmod はビルドのたびに変わる日付を入れない（ADR-0018） */
export function renderSitemap(items: readonly NaviItem[] = articleItems()): string {
  const urls = ['', ABOUT_PATH, HELP_PATH, NAVI_INDEX_PATH, ...items.map((x) => articlePath(x.id))].map((p) => `  <url>\n    <loc>${esc(abs(p))}</loc>\n  </url>`);
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls, '</urlset>', ''].join('\n');
}
