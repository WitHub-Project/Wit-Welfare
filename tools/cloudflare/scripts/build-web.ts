/**
 * apps/web を welfare.withub.jp 用（ルートに置く形）にビルドする（P24-01・ADR-0017）。
 * GitHub Pages 用の /kaigo-test/ ではなく / にする。コンテンツとモデルは先に pnpm content:build・pnpm models:fetch で用意する
 */
import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

const SITE_URL = 'https://welfare.withub.jp/';
/**
 * welfare.withub.jp の GA4 の測定 ID（P40-02・ADR-0026）。測定 ID はページに出る公開の値なので、ここに置く。
 * このビルド（Workers Builds と pnpm deploy:cf）だけに入り、CI の E2E のビルド（pnpm build）には入らない。
 * Workers Builds のビルドの変数に VITE_ANALYTICS_ID を置いたときは、そちらを使う
 */
const ANALYTICS_ID = 'G-01J04CJZQT';

execSync('pnpm --filter @yorisoi/web build', {
  cwd: resolve(import.meta.dirname, '../../..'),
  stdio: 'inherit',
  env: {
    ...process.env,
    BASE_PATH: '/',
    VITE_ANALYTICS_SITE_URL: SITE_URL,
    VITE_ANALYTICS_ID: process.env.VITE_ANALYTICS_ID || ANALYTICS_ID,
  },
});
