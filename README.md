# 寄り添いノート

認知症の方の発話に、否定せず感情に寄り添う声かけを選べるよう介護者を支える、ブラウザで動くツールです。
音声の認識から声かけの選択までを端末の中で行い、音声や会話のデータを端末の外へ送りません。

- 公開URL：https://welfare.withub.jp/（Cloudflare Workers。`main` への push ごとに自動でデプロイ：ADR-0017）
- 旧URL（GitHub Pages）：https://withub-project.github.io/kaigo-test/
- 開発計画：[.claude/PLAN.md](.claude/PLAN.md)

## 開発

```sh
pnpm install
pnpm content:build   # 一覧xlsx → コンテンツJSON
pnpm models:fetch    # AIモデルの取得（Hugging Face、ハッシュ照合）
pnpm dev             # 開発サーバー
pnpm lint && pnpm typecheck && pnpm test
```
