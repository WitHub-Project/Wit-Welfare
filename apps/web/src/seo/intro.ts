/**
 * トップに最初から入れておく紹介（P35-02・ADR-0022）。index.html の #root の後ろに、ビルドで入れる（seo/static-pages.ts）。
 * アプリが起動するまでの間と、起動できなかったとき（検索エンジンの描画で起動できなかったときも）は残し、
 * 初めての画面・ロック・アプリの画面になったら取り除く（初めての画面には同じ紹介がある）
 */
export const INTRO_ID = 'seo-intro';

/** 紹介を残しておく段階か（phase は app/state の Phase。ビルドの設定からも読むので、アプリの型には依存しない） */
export function keepIntro(phase: string): boolean {
  return phase === 'loading' || phase === 'error' || phase === 'private';
}

/** 紹介を取り除く（なければ何もしない） */
export function removeIntro(doc: Document = document): void {
  doc.getElementById(INTRO_ID)?.remove();
}
