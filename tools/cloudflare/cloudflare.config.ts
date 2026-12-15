// welfare.withub.jp で公開する Worker の設定（P24-01・ADR-0017）。デプロイは pnpm deploy:cf
import { bindings, defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'yorisoi-note',
    compatibilityDate: '2026-12-01',
    entrypoint: './src/index.ts',
    env: { ASSETS: bindings.assets() },
    assets: {
      // 分けて置いた大きなモデルを元の URL で返すため、/models/ だけ Worker を先に通す
      runWorkerFirst: ['/models/*'],
    },
    domains: ['welfare.withub.jp'],
    workersDev: false,
    previewUrls: false,
  },
});
