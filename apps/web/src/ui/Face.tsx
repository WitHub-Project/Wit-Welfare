import type { HeroScene } from './hero-images';

/**
 * 見出しの絵の白い子の顔を、丸く切り取って出す（P46-02）。絵は /hero/ のものをそのまま使い、描き足さない（切り取る場所は index.css の .yf）。
 * 飾りなので読み上げない
 */
export function Face({ scene, className = '' }: { scene: HeroScene; className?: string }) {
  return <span aria-hidden data-face={scene} className={`yf yf-${scene} ${className}`} />;
}
