# ADR-0027 端末内AIの部品を共通ライブラリ witcore に切り替える

- 状態：採用（P41-01、版は P48-01 で 0.4.0）
- 日付：2026-12-21
- 関連：依頼「AI部品を共通ライブラリにしたいです。」「Wit-Welfare と Village-Log で共通ライブラリで統一して」、ADR-0003（音声認識）・ADR-0017（Cloudflare Workers）

## 背景

埋め込み・発話区間の検出・音声認識の部品（`packages/ml`）は、Village Log と共有するため、別のリポジトリ `WitHub-Project/Wit-Core`（`@withub-project/witcore`）に移した。同じコードを2か所で直さないように、このアプリも witcore を使う。

## 決定

- `packages/ml` を消し、`@withub-project/witcore` 0.4.0 の `embed`・`embed/node`・`speech` を使う
- パッケージは、まとめたファイル `vendor/withub-project-witcore-0.4.0.tgz`（Wit-Core の `a12f091` から作った）をリポジトリに入れて読む（`file:`）。GitHub Packages から取ると、GitHub Actions と Cloudflare の Workers Builds の両方に読み取り用のトークンが要り、置くまで本番のビルドが止まるため。中身はロックファイルのハッシュで確かめられる
- 聞き取りの流れ（介護者の発話を文字にしない・物音の検知など）はこのアプリに固有なので、`ai.worker.ts` に残し、witcore の部品（`SileroVad`・`Segmenter` と、音声認識は ADR-0032 から `chibi/asr-v2`）を組み合わせる
- WAV の読み込みと、採用しなかった音量の調整は評価にしか使わないので、`tools/eval` に移す
- 配るモデルの一覧は今までどおり `models.lock.json` が決める。witcore の版が決めているモデルと同じであることを、テスト（`models-lock.test.ts`）で見張る

## 版を上げるとき

1. Wit-Core で `pnpm build && pnpm pack` を行い、できた tgz を `vendor/` に置いて古いものを消す
2. `apps/web`・`tools/content-compiler`・`tools/eval` の `package.json` のファイル名を変え、`pnpm install` する
3. モデルが変わったときは `models.lock.json` も合わせ、`pnpm models:fetch` と `pnpm content:build` をやり直す

### 版の記録

- 0.2.0（2026-12-21、`f45ca99`）：切り替えたときの版
- 0.4.0（2027-01-01、`a12f091`）：小さな音声モデルの入り口 `chibi/*` と、その部品 `chibi-runtime` 0.8.0（Apache-2.0）が加わった。ADR-0032 から `chibi/asr-v2` だけを使う（ほかの `chibi/*` は、配るアプリには入らない）。使っている `embed`・`speech` と、配るモデルは 0.2.0 と同じ

## 影響

- 埋め込みは、同じ入力に同じ結果を返す（切り替えの前後で `embeddings.bin`・`embeddings.json` がバイト単位で一致）
- 埋め込みのモデルは、保管のときに加えて、読み込むときにも witcore がハッシュを確かめる
- `Segmenter` は、受け取った窓を使い終わるとゼロで埋める（音を残さない）。渡した窓を後で使うときは写しを渡す
