import { useEffect, useRef } from 'react';
import { APP_NAME } from '../messages/ja';
import { heroText as M } from '../messages/screens/hero';
import { BrandLogo } from './AppTitle';

/**
 * トップ（初めての画面）の写真入りの大きな見出し（P37-01）。大家さんになる前に（landlord.withub.jp）のトップと同じ作り：
 * 画面いっぱいの絵の上に、左上にサイト名・右上にロゴ、小見出し・見出し・説明・2つのボタン。
 * 絵は下（パソコンの横長の画面では下）へ向かって濃い緑に溶けていき、文字はその上に乗る。
 * 下へ進むと、絵の枠が角丸に縮みながら少し引いて、見出しの文字が上へ動きながら薄れていく（動きを減らす設定では動かさない）。
 * 絵はこのサイトの中（/hero/）から読むだけで、外への送信は増えない。動きを減らす設定では、動かない1枚の絵にする。
 * 文字の位置などは style 属性ではなく CSSOM で書くので、CSP（style-src 'self'）でも止まらない。
 * 同じ見た目をトップに最初から入れておく紹介（seo/static-pages.ts）でも使う（クラス名を合わせる）
 */
export function Hero({ onStart }: { onStart: () => void }) {
  const runway = useRef<HTMLElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const img = useRef<HTMLImageElement>(null);
  const text = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const r = runway.current;
    const f = frame.current;
    const i = img.current;
    const t = text.current;
    if (!r || !f || !i || !t) return;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let pending = false;
    const update = () => {
      pending = false;
      if (reduce.matches) {
        for (const el of [f, i, t]) el.style.removeProperty('transform');
        t.style.removeProperty('opacity');
        f.style.removeProperty('border-radius');
        return;
      }
      const box = r.getBoundingClientRect();
      const stage = f.parentElement?.offsetHeight ?? innerHeight;
      const room = Math.max(1, r.offsetHeight - stage);
      const p = Math.min(1, Math.max(0, -box.top / room));
      t.style.transform = `translateY(${-p * 54}px)`;
      t.style.opacity = String(Math.max(0, 1 - p * 1.15));
      f.style.borderRadius = `${p * 28}px`;
      f.style.transform = `scale(${1 - p * 0.085})`;
      i.style.transform = `scale(${1.04 + p * 0.1}) translateY(${p * 16}px)`;
    };
    const on = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(update);
    };
    addEventListener('scroll', on, { passive: true });
    addEventListener('resize', on);
    reduce.addEventListener('change', on);
    update();
    return () => {
      removeEventListener('scroll', on);
      removeEventListener('resize', on);
      reduce.removeEventListener('change', on);
    };
  }, []);

  const base = import.meta.env.BASE_URL;
  return (
    <section className="yh" ref={runway} aria-labelledby="yh-heading">
      <div className="yh-stage">
        <div className="yh-frame" ref={frame}>
          <picture className="yh-pic">
            <source media="(prefers-reduced-motion: reduce)" srcSet={`${base}hero/hero-still.webp`} />
            <img className="yh-img" ref={img} src={`${base}hero/hero.webp`} width={960} height={540} alt="" fetchPriority="high" decoding="async" />
          </picture>
          <div className="yh-shade" aria-hidden />
          <div className="yh-bar">
            <p className="yh-name">{APP_NAME}</p>
            <span className="yh-logo">
              <BrandLogo className="yh-logo-img" />
            </span>
          </div>
          <div className="yh-body">
            <div className="yh-text" ref={text}>
              <h1 id="yh-heading" className="yh-h1">
                <span className="yh-kicker">{M.kicker}</span>
                <span className="yh-nw">{M.lines[0]}</span>
                <br />
                <span className="yh-nw">{M.lines[1]}</span>
              </h1>
              <div className="yh-side">
                <p className="yh-lead">{M.lead}</p>
                <div className="yh-go">
                  <button type="button" className="yh-btn yh-btn-main" onClick={onStart}>
                    {M.start}
                    <svg viewBox="0 0 16 16" aria-hidden>
                      <path d="M8 2v11M3 8l5 5 5-5" />
                    </svg>
                  </button>
                  <a className="yh-btn yh-btn-sub" href={`${base}navi/`}>
                    {M.navi}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
