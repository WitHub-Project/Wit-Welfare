# ADR-0025 共有したときの画像（OGP）と検索の大きな画像

- 状態：採用（P38-01）
- 日付：2026-12-19
- 関連：ADR-0018（検索エンジンへの対応）・ADR-0022（検索向けの静的なページ）・ADR-0024（トップの見出し）

## 背景

依頼者から「このサイトのSEO対策があれば、実行してほしい。」と頼まれた（2026-12-19）。ADR-0022 のときに出した6つの案のうち、まだ入れていない「共有したときの画像を横長に」は、サイトの文を変えずにできる。

これまでの共有の画像はアイコン（`icons/icon-512.png`、正方形）で、Twitter カードは `summary`（小さな四角）だった。LINE・X・Facebook などで共有されると小さなアイコンしか出ず、記事の構造化データ（Article）の `image` もアイコンだった（Google は記事の画像に幅 1200px 以上を勧めている）。

## 決定

- 昼の見出しの絵（`public/hero/day.webp`、ADR-0024）を 1200×630（1.91:1）に切り抜き、ロゴ（`public/brand/wit-welfare.png`）を上の中央に白いうすいふちで乗せた絵を `public/brand/share.jpg`（JPEG、約80KB）として置く。文字は絵に入れない（題名と説明は共有のカードに出る）
- トップ（`index.html`）・一覧・記事のページで、`og:image` をこの絵にし、`og:image:width`・`og:image:height`・`og:image:alt` を足し、`twitter:card` を `summary_large_image` にする
- 記事の構造化データの `image` をこの絵（ImageObject、幅・高さつき）にする
- 全ページに `<meta name="robots" content="max-image-preview:large">` を入れ、検索結果・Discover で大きな画像を出してよいことを伝える
- 絵の場所・大きさ・説明は `seo/static-pages.ts` の `SHARE_IMAGE` に1つだけ書き、`index.html` が同じであることをテストで確かめる
- 外部への通信・スクリプト・CSP は変えない

## 結果

- 共有されたときに、横長の絵の大きなカードで出る。記事の構造化データの画像の推奨を満たす
- 絵を作り直すときは、同じ大きさ（1200×630）で `public/brand/share.jpg` を置き換える。SNS は画像をしばらく覚えているので、すぐには替わらないことがある
- Service Worker の事前キャッシュには入らない（jpg は対象外。共有のカードのためだけの絵なので要らない）
