import { useEffect, useRef, useState } from 'react';
import type { ContentBundle } from '@yorisoi/content-schema';
import { RESPONSE_TYPE_LABEL } from '@yorisoi/shared';
import { typeStyle } from '../../messages/ja';
import { Icon } from '../../ui/Icon';
import { Button, Card } from '../../ui/kit';
import { categoryName } from './parts';
import type { Turn } from './session';
import { partsText as M } from '../../messages/screens/parts';
import { fmt } from '../../messages/ja';

/**
 * 前の対応の振り返り（P16-03）：直前から最大5件の訴えと声かけを、横にスライドして見る。
 * 古い対応を左、いちばん新しい（1つ前）を右に並べ、最初は右端を出す。右にスライドすると前へ遡る。
 * 見るだけで、使う・送る・直すは今の対応のカードだけで行う
 */
export function PastTurns({ past, content }: { past: Turn[]; content: ContentBundle }) {
  const slides = [...past].reverse();
  const total = slides.length;
  const scroller = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(total - 1);
  const newest = past[0]?.selectionId;

  // 対応が増えたら、いちばん新しいものを出す（位置は描画のときに直し、スクロールは描画のあとに合わせる）
  const [shown, setShown] = useState(newest);
  if (shown !== newest) {
    setShown(newest);
    setPos(total - 1);
  }
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [newest]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el || !el.clientWidth) return;
    setPos(Math.min(total - 1, Math.max(0, Math.round(el.scrollLeft / el.clientWidth))));
  };
  const go = (d: number) => {
    const el = scroller.current;
    const k = Math.min(total - 1, Math.max(0, pos + d));
    setPos(k);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollTo({ left: k * el.clientWidth, behavior: reduce ? 'auto' : 'smooth' });
  };

  if (total === 0) return null;
  return (
    <Card className="!px-3 !py-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{fmt(M.t23 /* 前の対応（{0}件） */, total)}</h2>
        {total > 1 && (
          <div className="flex items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => go(-1)} disabled={pos <= 0} aria-label={M.t29 /* 古い対応へ */}>
              <Icon name="left" />
            </Button>
            <span className="min-w-12 text-center text-sm font-bold text-mut" aria-live="polite">
              {fmt(M.t25 /* {0}つ前 */, total - pos)}
            </span>
            <Button size="sm" variant="ghost" onClick={() => go(1)} disabled={pos >= total - 1} aria-label={M.t28 /* 新しい対応へ */}>
              <Icon name="right" />
            </Button>
          </div>
        )}
      </div>
      <div
        ref={scroller}
        onScroll={onScroll}
        tabIndex={0}
        role="group"
        aria-label={M.t24 /* 前の対応（左右にスライド） */}
        className="mt-1 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain rounded-lg [scrollbar-width:none] focus-visible:outline-2 focus-visible:outline-brand [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((turn, i) => {
          const out = turn.output;
          const said = turn.display ?? (out.utterance ? `「${out.utterance}」` : '');
          return (
            <div
              key={turn.selectionId}
              data-past-turn
              role="group"
              aria-roledescription={M.t19 /* スライド */}
              data-current={i === pos}
              aria-label={fmt(M.t25, total - i)}
              aria-hidden={i !== pos}
              className="w-full shrink-0 snap-center snap-always space-y-1.5 px-1"
            >
              <p className="text-sm text-mut">
                <span className="font-bold">{fmt(M.t25, total - i)}</span>
                {/* 場面がはっきりしなかった対応は、当て推量の場面を出さない（P45-02） */}
                {out.fallback !== 'category' && (
                  <span className="ml-2 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-bold">{categoryName(content, out.category?.id)}</span>
                )}
              </p>
              {said && <p className="font-bold">{said}</p>}
              <ul className="space-y-1">
                {turn.selections.map((sel) => {
                  const st = typeStyle[sel.type];
                  const used = [sel, ...sel.next].find((c) => c.templateId === turn.used);
                  return (
                    <li key={sel.rank} className={`rounded-xl px-3 py-1.5 ${st.bg}`}>
                      <span className={`mr-2 text-xs font-bold ${st.fg}`}>
                        <Icon name={st.icon} className="mr-1 size-4" />
                        {RESPONSE_TYPE_LABEL[sel.type]}
                      </span>
                      {used && <span className="mr-2 text-xs font-bold"><Icon name="check" className="mr-0.5 size-4" />{M.t26 /* 使った声かけ */}</span>}
                      <span className="block text-base">{(used ?? sel).text}</span>
                    </li>
                  );
                })}
              </ul>
              {!turn.used && <p className="text-xs text-mut">{M.t27 /* （声かけは使っていません） */}</p>}
            </div>
          );
        })}
      </div>
      {total > 1 && <p className="mt-1 text-xs text-mut">{M.t30 /* 右にスライドすると、さらに前の対応を見られます */}</p>}
    </Card>
  );
}
