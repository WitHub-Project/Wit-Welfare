/**
 * トップの写真入りの見出しの絵（P37-01）。昼（ピクニック）と夜（月の上で眠る）の2つ。
 * アプリ（ui/Hero.tsx）と、ビルドで作るトップの紹介（seo/static-pages.ts）の両方から使うので、React に依存しない
 */
export type HeroScene = 'day' | 'night';

/** 時刻から絵を選ぶ（6時から18時前までは昼、それ以外は夜） */
export function heroSceneAt(d: Date): HeroScene {
  const h = d.getHours();
  return h >= 6 && h < 18 ? 'day' : 'night';
}

/** 絵の場所（ベースからの相対）と大きさ */
export const HERO_IMAGES: Record<HeroScene, { src: string; width: number; height: number }> = {
  day: { src: 'hero/day.webp', width: 1024, height: 1024 },
  night: { src: 'hero/night.webp', width: 1152, height: 864 },
};
