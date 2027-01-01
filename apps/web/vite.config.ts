import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { endpointOrigin, parseConfig } from './src/lib/analytics/hit.ts';
import {
  articleItems,
  articlePath,
  jsonLdScript,
  NAVI_INDEX_PATH,
  renderArticlePage,
  renderNaviIndexPage,
  renderSitemap,
  renderTopIntro,
  topJsonLd,
  ABOUT_PATH,
  HELP_PATH,
} from './src/seo/static-pages.ts';
import { renderAboutPage, renderHelpPage } from './src/seo/site-pages.ts';

const base = process.env.BASE_PATH ?? '/';

/** コンテンツの署名を確かめる公開鍵（pnpm content:build が作る。P2-14・ADR-0006） */
const keyPath = resolve(import.meta.dirname, '../../content/build/content-public-key.json');
const contentPublicKey = existsSync(keyPath) ? readFileSync(keyPath, 'utf8') : 'null';

/**
 * アクセス解析の設定（P19-02・ADR-0013）。GitHub の Actions の変数から渡す。測定 ID がなければ解析はしない
 */
const env = loadEnv(process.env.NODE_ENV === 'production' ? 'production' : 'development', import.meta.dirname, 'VITE_');
const analytics = parseConfig({
  measurementId: env.VITE_ANALYTICS_ID,
  mode: env.VITE_ANALYTICS_MODE,
  endpoint: env.VITE_ANALYTICS_ENDPOINT,
  siteUrl: env.VITE_ANALYTICS_SITE_URL || 'https://example.invalid/',
});

/**
 * 本番ビルドだけに CSP を <meta> で入れる（GitHub Pages はヘッダーを設定できない：ADR-0006）。
 * 開発サーバーは React の HMR がインラインスクリプトを使うため付けない。
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self'",
  // 広告の画像（P29-01・ADR-0019）：楽天の商品画像と、A8.net の表示回数の計測の画像だけを外から読み込む
  "img-src 'self' data: blob: https://thumbnail.image.rakuten.co.jp https://www14.a8.net",
  "font-src 'self'",
  // お問い合わせの受付先（P31-01・ADR-0020）：Google Apps Script のウェブアプリと、POST のあとの転送先の2つ。
  // messages/screens/contact.ts の CONTACT_ORIGINS と同じ。解析を使うときは、収集先のオリジンも1つ足す
  // （送るのは Service Worker だが、念のため画面の側も合わせる）
  ["connect-src 'self' https://script.google.com https://script.googleusercontent.com", analytics ? endpointOrigin(analytics) : '']
    .filter(Boolean)
    .join(' '),
  "worker-src 'self' blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join('; ');

function cspMeta(): Plugin {
  return {
    name: 'yorisoi-csp-meta',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<!--CSP-->',
        `<meta http-equiv="Content-Security-Policy" content="${CSP}" />`,
      );
    },
  };
}

/**
 * 検索エンジン向けのページ（P35-01〜P35-03・ADR-0022）。本番ビルドだけで行う。
 * - index.html：紹介と記事へのリンクを #root の後ろに最初から入れ、構造化データ（JSON-LD）と pages.css を足す
 * - /navi/ と /navi/<id>/：記事を、スクリプトなしで読める HTML として出す（CSP は index.html と同じ）
 * - /about/ と /help/：「このサイトについて」「使い方とよくある質問」を、同じように HTML として出す（P42-01・ADR-0028）
 * - sitemap.xml：トップ・サイトの情報・一覧・記事の URL
 * Service Worker の precache にも入る（vite-plugin-pwa はこのあとで dist を見る）
 */
function seoPages(): Plugin {
  const ctx = { csp: CSP, base };
  const ROOT = '<div id="root"></div>';
  return {
    name: 'yorisoi-seo-pages',
    apply: 'build',
    transformIndexHtml(html) {
      if (!html.includes(ROOT) || !html.includes('</head>')) throw new Error('index.html に #root か </head> がありません。seoPages を直してください');
      return html
        .replace('</head>', `  <link rel="stylesheet" href="${base}pages.css" />\n    ${jsonLdScript(topJsonLd())}\n  </head>`)
        .replace(ROOT, `${ROOT}\n    ${renderTopIntro(ctx)}`);
    },
    generateBundle() {
      const items = articleItems();
      const emit = (fileName: string, source: string) => this.emitFile({ type: 'asset', fileName, source });
      emit(`${NAVI_INDEX_PATH}index.html`, renderNaviIndexPage(ctx, items));
      for (const item of items) emit(`${articlePath(item.id)}index.html`, renderArticlePage(item, ctx, items));
      emit(`${ABOUT_PATH}index.html`, renderAboutPage(ctx));
      emit(`${HELP_PATH}index.html`, renderHelpPage(ctx));
      emit('sitemap.xml', renderSitemap(items));
    },
  };
}

/**
 * onnxruntime-web の WASM が確保するメモリの上限を下げる（P11-10）。
 * 同梱版は共有メモリの上限を 4GB（65536 ページ）にしている。iPhone・iPad の Safari は共有メモリの上限分を
 * 先に確保しようとして「RangeError: Out of memory」で失敗するため、上限を ORT_MAX_PAGES にする
 */
const ORT_MAX_PAGES = 16384; // 1GB（Chromium で 512MB でも動くことを確かめた。長い発話のために余裕を持たせる）
const ORT_MEMORY = 'new WebAssembly.Memory({initial:256,maximum:65536,shared:!0})';

function ortMemoryCap(): Plugin {
  return {
    name: 'yorisoi-ort-memory-cap',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('onnxruntime-web') || !code.includes('new WebAssembly.Memory(')) return null;
      if (!code.includes(ORT_MEMORY)) {
        this.error(`onnxruntime-web のメモリ確保の書き方が変わりました（${id}）。ortMemoryCap を直してください`);
      }
      return { code: code.split(ORT_MEMORY).join(ORT_MEMORY.replace('65536', String(ORT_MAX_PAGES))), map: null };
    },
  };
}

/**
 * Worker の入口を、ほかの部品が読み込まないことを確かめる（P49-01・ADR-0032）。
 * iPhone の Safari は、遅れて読んだ部品が入口を読み込むと入口をもう一度動かし（WebKit 324459）、
 * 準備していない2つ目が先に答えて聞き取りが使えなくなる（Village Log で起きた）。共通の部品は別のファイルに分ける
 */
function workerEntryCheck(): Plugin {
  return {
    name: 'yorisoi-worker-entry-check',
    generateBundle(_, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === 'chunk');
      const entries = new Set(chunks.filter((c) => c.isEntry).map((c) => c.fileName));
      const bad = chunks.flatMap((c) => [...c.imports, ...c.dynamicImports].filter((f) => entries.has(f)).map((f) => `${c.fileName} → ${f}`));
      if (bad.length) this.error(`Worker の入口を読み込む部品があります（Safari で入口が2回動きます）：${bad.join('、')}`);
    },
  };
}

export default defineConfig({
  base,
  define: {
    __CONTENT_PUBLIC_KEY__: contentPublicKey,
  },
  plugins: [
    react(),
    tailwindcss(),
    cspMeta(),
    seoPages(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: '寄り添いノート',
        short_name: '寄り添いノート',
        description: 'バリデーション・メソッドにもとづく認知症ケアの声かけを、端末の中のAIで支える道具',
        lang: 'ja',
        start_url: base,
        scope: base,
        display: 'standalone',
        background_color: '#fdf5e6',
        theme_color: '#fdf5e6',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      injectManifest: {
        // 文字の形（woff2）は、アプリの文言で使う分（core）だけを先に保管する。ほかの漢字（extra）は使ったときに保管する（sw.ts・P46-01）
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,json,wasm,bin}', 'fonts/zen-maru-core-*.woff2', 'licenses.txt'],
        // 大きなモデルはアプリが確かめてから別に保管する（P7-03）。一覧（manifest）だけ事前に保管する
        globIgnores: ['models/vad/**', 'models/asr/**', 'models/chibi/**', 'models/embed/**'],
        maximumFileSizeToCacheInBytes: 40 * 1024 * 1024,
        rollupFormat: 'iife',
      },
      devOptions: { enabled: false },
    }),
  ],
  worker: { format: 'es', plugins: () => [ortMemoryCap(), workerEntryCheck()] },
  optimizeDeps: { exclude: ['onnxruntime-web'] },
  build: { target: 'es2022', sourcemap: true },
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin',
      'Cross-Origin-Embedder-Policy': 'credentialless',
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
