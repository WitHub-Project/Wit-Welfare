# ADR-0018 検索エンジンへの対応（Search Console・robots.txt・サイトマップ）

- 状態：採用
- 日付：2026-12-16
- 関連：依頼「google search console でSEO対策をしてください。」、PLAN P27-01〜P27-03。ADR-0017（welfare.withub.jp）

## 背景

正式な URL は `https://welfare.withub.jp/`（ADR-0017）。サイトには robots.txt・サイトマップ・canonical がなく、GitHub Pages（`/kaigo-test/`）に同じ中身の写しがある。Cloudflare はゾーンの設定で robots.txt を自動で返している（content signals の注記だけ）。

アプリは HashRouter を使っているので、`/#/navi/...` などの画面は Google には別の URL として扱われない。検索に載るのはトップの1枚だけになる。

## 決定

- Search Console は withub.pro@gmail.com のアカウントで、URL プレフィックスのプロパティ `https://welfare.withub.jp/` にする。所有権は withub.jp の DNS にある既存の確認の記録で確かめられたので、確認用のファイル・`<meta>` はサイトに置かない（DNS の記録は消さない）
- `apps/web/public/robots.txt`：すべて許可し、`/models/`（数十〜百 MiB のモデル）だけ除く。サイトマップの場所を書く。Cloudflare の自動の robots.txt は、この内容の前に注記を足して返す
- `apps/web/public/sitemap.xml`：トップの1件だけ。`lastmod` はビルドのたびに変わる日付を入れない
- `index.html`：canonical を `https://welfare.withub.jp/` にする（GitHub Pages の写しも正式な URL を指す）。OGP（画像は icon-512.png）と Twitter カード（summary）を足す
- Google のタグ（gtag など）・外部のスクリプト・外部への通信は足さない。CSP は変えない（CLAUDE.md の「患者データを端末の外へ送らない」）

## 影響

- お役立ちナビの記事・サイトの情報のページを個別に検索に載せるには、それぞれに本物の URL を持つページ（事前に作る HTML か、HashRouter をやめる）が要る。アプリの作りを変えるので、別に決める
- GitHub Pages のビルドにも robots.txt・sitemap.xml が入るが、`/kaigo-test/` の下の robots.txt は検索エンジンに読まれないので害はない
- 2026-12-16 の公開 URL のテスト（Search Console）：トップは「ソフト 404」。Google の描画では `content/content.json`（約 630 KB、XHR）が「その他のエラー」で取れず、アプリは「起動できませんでした」の画面を出す。取れた場合も、初めて開いた人には管理者の登録の画面が出るので、検索に載せる中身がない。検索から来てもらうには、アプリとは別に、ログインなしで読める紹介・記事のページ（本物の URL を持つ静的な HTML）が要る
