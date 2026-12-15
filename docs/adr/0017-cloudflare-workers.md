# ADR-0017 Cloudflare Workers での公開（welfare.withub.jp）

- 状態：採用（2026-12-15 にデプロイ。Worker の版 9b3089c5）
- 日付：2026-12-15
- 関連：依頼「Cloudflare Workers と繋いで、デプロイしてください。ドメインは、カスタムドメインの、サブドメインにしてください。welfare.withub.jp」、PLAN P24-01〜P24-04（P24-03 は依頼「main に push するたびに、Cloudflare が自動でビルドしてデプロイするようにして」、P24-04 は「GitHub Pages はもう使いません。」）。ADR-0006（GitHub Pages）に代わる

## 背景

これまでは GitHub Pages（`https://withub-project.github.io/kaigo-test/`）で公開していた（ADR-0006）。今回、Cloudflare Workers に出し、カスタムドメインのサブドメイン `welfare.withub.jp` で公開することになった。確認で、正式な URL は `welfare.withub.jp` にし、GitHub Pages を残すかは後で決めることになった。

Workers の静的アセットは1ファイル 25 MiB までで、音声認識の encoder（約 148 MiB）と文の埋め込みのモデル（約 35 MiB）はそのままでは置けない。また、患者データを端末の外へ送らないため、アプリが取るのは同じオリジンのアプリ・コンテンツ・モデルだけにしている（CLAUDE.md、CSP は `connect-src 'self'`）。モデルを別のオリジン（R2 の公開 URL など）に置くことはしない。

## 決定

### 公開の形（P24-01）

- Worker `yorisoi-note`（2026-12-16 に `wit-welfare` に名前を変えた：P28-01）を `tools/cloudflare` に置き、`cf`（Cloudflare CLI）の `cloudflare.config.ts` で設定する。カスタムドメインは `welfare.withub.jp`。`workers.dev` とプレビューの URL は使わない
- アプリは `BASE_PATH=/` でビルドする（GitHub Pages 用の `/kaigo-test/` ではなく、ドメインの直下に置く）
- 25 MiB 以上のファイルは、ビルドのあとに 20 MiB ごとに分けて置き（`.part-000` のように番号を付ける）、元のファイルは置かない。分けた一覧を `/_split-index.json` に書く
- Worker が先に動くのは `/models/*` だけ。一覧にあるパスへの GET には、分けたものを順につないで、元の大きさの `Content-Length` を付けて返す。つないだものは元のファイルとバイト単位で同じで、アプリは今までどおり署名付きの一覧の SHA-256 で確かめる（P7-03）。1つでも取れなければ途中で切れ、アプリはハッシュが合わないので取り直しを求める
- そのほかは静的アセットをそのまま返す
- アプリのコード（モデルの取り方・Service Worker）は変えない

### ヘッダー

- Pages ではヘッダーを付けられなかったので、COOP/COEP などは Service Worker が付けていた（ADR-0006）。Workers では最初の応答から付けられるので、静的アセットには `_headers`、Worker の応答には同じヘッダーを付ける（COOP・COEP・CORP・`X-Content-Type-Options`・`Referrer-Policy`）。Service Worker の側はそのまま残す
- `<meta>` では効かない CSP の `frame-ancestors 'none'` をヘッダーで足す。ほかの CSP は今までどおり `index.html` の `<meta>`
- Cloudflare は、プロキシする HTML に Web Analytics のスクリプト（`static.cloudflareinsights.com`）を自動で差し込む（最初のデプロイで差し込まれた。ゾーンの RUM の設定はオフだった）。患者データを送らない方針と合わないので、HTML（`/`・`/index.html`）に `Cache-Control: no-transform` を付けて書き換えさせない。アカウントの設定は変えない。差し込まれても CSP（`script-src 'self'`）で動かない

### サイトの URL（P24-02）

- プライバシーポリシーなどに出すサイトの URL（`SITE_URL`）と、お問い合わせのメールの末尾を `https://welfare.withub.jp/` にする。README と導入・実証・通信の確かめ方の手引きも直す

### デプロイ

- `pnpm deploy:cf` で、アプリのビルド（`BASE_PATH=/`）→ 分けて置く（`tools/cloudflare/.stage`）→ `cf build` → `cf deploy --prebuilt` を行う。先に `pnpm content:build`（`REQUIRE_EMBEDDINGS=1`）と `pnpm models:fetch` が要る。サインインは `cf auth login`
- `main` への push ごとに、Cloudflare の Workers Builds が自動でビルドしてデプロイする（P24-03）。Worker `yorisoi-note` を GitHub の `WitHub-Project/kaigo-test` の `main` につないだ（2026-12-16 に Worker を `wit-welfare`、リポジトリを `WitHub-Project/Wit-Welfare` に名前を変えた：P28-01。Cloudflare の GitHub アプリは、同じアカウントの Worker `wit-hub` のために入っていたものを使う。ビルドのトークンも同じ）
  - ビルドのコマンド：`pnpm lint && pnpm typecheck && pnpm test && pnpm models:fetch && REQUIRE_EMBEDDINGS=1 pnpm content:build && pnpm --filter @yorisoi/cloudflare cf:build`（検査に通らなければデプロイしない）
  - デプロイのコマンド：`pnpm --filter @yorisoi/cloudflare exec cf deploy --prebuilt`（認証は Workers Builds が渡す `CLOUDFLARE_API_TOKEN`）
  - プレビュー（ブランチごとの URL）は使わない。GitHub のシークレットは要らない
  - E2E は GitHub Actions（`.github/workflows/e2e.yml`）だけで走る。Workers Builds では走らない。E2E が落ちても Workers Builds のデプロイは止まらないので、push のあとに Actions の結果も見る
- 手元からも `pnpm deploy:cf` で出せる

## 影響

- アクセス解析の測定 ID などは、GitHub の Actions の変数にも置かれていなかった（2026-12-15 に確かめた）ので、どの版も解析をしていない（「外部送信について」は「送信していません」と出る：ADR-0014）。使うときは、Workers Builds のビルドの環境変数に `VITE_ANALYTICS_ID`・`VITE_ANALYTICS_MODE`・`VITE_ANALYTICS_ENDPOINT` を置く
- GitHub Pages はやめた（P24-04）。Actions のワークフローは Pages に出さず、ドメインの直下に置く形（`BASE_PATH=/`）でビルドして検査と E2E だけを行う。Vite の `base` の既定も `/` にした
- Workers の無料プランは1つの版で 20,000 ファイルまで。今は約 40
