/**
 * 検索エンジン向けの静的なページの文言（P35-01〜P35-03・ADR-0022）。
 * お役立ちナビの記事を、アプリを開かずに読めるページ（/navi/…/）として出す。記事の本文は navi.ts のものをそのまま使う
 */
export const staticPagesText = {
  /** 記事の一覧のページ（/navi/）の説明 */
  naviDescription: '認知症の基礎知識、バリデーションの声かけのコツ、食事・入浴・排せつの工夫、介護保険の使い方など、介護に役立つ情報をまとめています。',
  /** パンくずの最初の項目 */
  home: 'ホーム',
  breadcrumbLabel: '現在の位置',
  /** アプリを開くリンク */
  openApp: '寄り添いノートを開く',
  openAppNote: '声かけのヒントは、アプリの中で、端末の中のAIが出します。相談の内容は端末の外へ送りません。',
  /** ほかの記事への案内 */
  otherArticles: 'ほかの記事',
  articlesHeading: '介護に役立つ記事',
  /** トップの紹介（アプリが起動するまでと、起動できなかったときに見える） */
  introRegion: '寄り添いノートの紹介',
  /** 記事の一覧のページの見出し・題名に添える語 */
  siteInfoLabel: 'このサイトの情報',
  /** フッター：同じ運営のほかのサイトへの案内（P36-01） */
  relatedSitesLabel: 'Wit-Hub のサイト',
  relatedSites: [
    { label: 'Wit-Hub（無料ツールと解説記事のまとめ）', href: 'https://withub.jp/' },
    { label: '大家さんになる前に（不動産投資の判定ツール）', href: 'https://landlord.withub.jp/' },
  ],
  /** 運営者の表示（フッター） */
  operatorLabel: '運営',
  /** 記事のあとに出す注意 */
  disclaimer:
    'この記事は一般的な情報です。医療行為・診断・専門的な介護の助言に代わるものではありません。実際のケアの方針は、医師・ケアマネジャーなどの専門家にご相談ください。',
  /** 相談できる窓口の記事で、アプリの中だけにある「相談メモ」への案内 */
  consultMemoNote: '電話の前に相談したいことを整理する「相談メモ」は、アプリの「お役立ちナビ」→「相談できる窓口」で使えます。',
  /** トップ（index.html）の題名と og:title（P38-02。依頼者が3つの案から「案1」を選んだ、2026-12-20） */
  topTitle: '寄り添いノート｜認知症の方への声かけを支える無料ツール',
  /** 共有したときの画像（brand/share.jpg）の説明（P38-01） */
  shareImageAlt: '寄り添いノート：草原でピクニックをする、赤と白の丸いキャラクターが寄り添う絵と、Wit Welfare のロゴ',
  /** 構造化データ（WebApplication）の動作環境 */
  browserRequirements: 'Chrome・Edge・Safari・Firefox の最新版',
} as const;
