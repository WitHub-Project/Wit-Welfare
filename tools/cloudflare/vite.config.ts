// cf build が Worker をまとめるための設定。静的アセットは scripts/stage.ts が作る .stage（P24-01）
import { defineConfig } from 'vite';
import { cloudflare } from '@cloudflare/vite-plugin';

export default defineConfig({
  publicDir: '.stage',
  plugins: [cloudflare()],
});
