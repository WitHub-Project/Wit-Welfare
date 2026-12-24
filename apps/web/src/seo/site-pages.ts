/**
 * 「このサイトについて」（/about/）と「使い方とよくある質問」（/help/）の静的なページ（P42-01・ADR-0028）。
 *
 * どちらもアプリの中（#/about・#/help）にだけあり、検索エンジンや AI（ChatGPT の検索など）からは読めなかった。
 * 記事のページ（static-pages.ts）と同じ枠で、アプリと同じ文（messages）をスクリプトなしで読める HTML にする。
 * 文はここでは作らない。外へ送る通信・スクリプトは足さない（CLAUDE.md）
 */
import { APP_NAME } from '../messages/ja';
import { helpText as H } from '../messages/screens/help';
import { SITE_URL, type InfoLink, type InfoSection } from '../messages/screens/siteInfo';
import { staticPagesText as M } from '../messages/screens/staticPages';
import {
  ABOUT_PAGE,
  ABOUT_PATH,
  abs,
  breadcrumb,
  breadcrumbLd,
  esc,
  head,
  HELP_PATH,
  openApp,
  organizationLd,
  siteFooter,
  siteHeader,
  type PageContext,
} from './static-pages';

/** ページの構造化データ：ページ・運営者・パンくず。よくある質問の印（FAQPage）は、Google が表示をやめたので付けない（ADR-0028） */
function sitePageJsonLd(type: 'AboutPage' | 'WebPage', o: { name: string; description: string; path: string }) {
  const url = abs(o.path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': type,
        '@id': `${url}#webpage`,
        name: o.name,
        description: o.description,
        inLanguage: 'ja',
        url,
        isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}#website`, name: APP_NAME, url: SITE_URL },
        publisher: { '@id': `${SITE_URL}#organization` },
      },
      organizationLd(),
      breadcrumbLd([
        { name: M.home, path: '' },
        { name: o.name, path: o.path },
      ]),
    ],
  };
}

const paras = (items: readonly string[] | undefined) => (items ?? []).map((t) => `<p>${esc(t)}</p>`).join('');
const steps = (items: readonly string[]) => `<ol class="sp-steps">${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>`;

function table(headRow: readonly string[], rows: readonly (readonly string[])[]): string {
  const ths = headRow.map((h) => `<th scope="col">${esc(h)}</th>`).join('');
  const trs = rows.map(([first = '', ...rest]) => `<tr><th scope="row">${esc(first)}</th>${rest.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('');
  return `<div class="sp-table"><table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table></div>`;
}

/** リンク：外部のページ（https）はそのまま、アプリの中の画面（/external など）は # を付けてアプリで開く */
function linkHtml(ctx: PageContext, l: InfoLink): string {
  const href = l.href.startsWith('https://') ? l.href : `${ctx.base}#${l.href}`;
  return `<li><a href="${esc(href)}">${esc(l.label)}</a></li>`;
}

/** 「このサイトについて」の節（SiteInfo.tsx と同じ順：段落・表・箇条書き・リンク・後ろの段落） */
function infoSectionHtml(ctx: PageContext, s: InfoSection): string {
  const tag = s.sub ? 'h3' : 'h2';
  return [
    '<section class="sp-section">',
    `<${tag}>${esc(s.heading)}</${tag}>`,
    paras(s.paras),
    s.table ? table(s.table.head, s.table.rows) : '',
    s.list?.length ? `<ul class="sp-steps">${s.list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '',
    s.links?.length ? `<ul class="sp-steps">${s.links.map((l) => linkHtml(ctx, l)).join('')}</ul>` : '',
    paras(s.after),
    '</section>',
  ].join('');
}

function section(title: string, body: string): string {
  return `<section class="sp-section"><h2>${esc(title)}</h2>${body}</section>`;
}

function page(o: { type: 'AboutPage' | 'WebPage'; title: string; h1: string; description: string; path: string; body: string; ctx: PageContext }): string {
  const { ctx } = o;
  return [
    head({
      title: o.title,
      description: o.description,
      path: o.path,
      ld: sitePageJsonLd(o.type, { name: o.h1, description: o.description, path: o.path }),
      ctx,
      ogType: 'website',
    }),
    '<body class="sp">',
    siteHeader(ctx),
    '<main class="sp-main">',
    breadcrumb(ctx, [{ name: M.home, path: '' }, { name: o.h1 }]),
    `<article class="sp-article"><h1>${esc(o.h1)}</h1>${o.body}</article>`,
    openApp(ctx),
    '</main>',
    siteFooter(ctx),
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

/** このサイトについて（/about/）。アプリの #/about と同じ文 */
export function renderAboutPage(ctx: PageContext): string {
  const body = [...ABOUT_PAGE.sections.map((s) => infoSectionHtml(ctx, s)), `<p class="sp-disclaimer">${esc(ABOUT_PAGE.updated)}</p>`].join('');
  return page({ type: 'AboutPage', title: M.aboutTitle, h1: ABOUT_PAGE.title, description: M.aboutDescription, path: ABOUT_PATH, body, ctx });
}

/** 使い方とよくある質問（/help/）。アプリの #/help と同じ文。よくある質問は開いたまま出す */
export function renderHelpPage(ctx: PageContext): string {
  const faq = H.faq.map(([q, a]) => `<h3>${esc(q)}</h3><p>${esc(a)}</p>`).join('');
  const body = [
    section(H.faqTitle, faq),
    section(H.basicTitle, steps(H.basic)),
    section(H.assistTitle, `<p>${esc(H.assistLead)}</p>${steps(H.assist)}`),
    section(H.troubleTitle, `${table(H.troubleHead, H.trouble)}<p>${esc(H.troubleNote)}</p>`),
    section(H.consultTitle, steps(H.consult)),
    section(H.emergencyTitle, `<p>${esc(H.emergencyLead)}</p>${steps(H.emergency)}<p><strong>${esc(H.emergencyNote)}</strong></p>`),
    section(H.keyboardTitle, `<p>${esc(H.keyboard)}</p>`),
  ].join('');
  return page({ type: 'WebPage', title: M.helpTitle, h1: H.title, description: M.helpDescription, path: HELP_PATH, body, ctx });
}
