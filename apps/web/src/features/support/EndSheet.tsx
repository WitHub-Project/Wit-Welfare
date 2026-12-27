import { useEffect, useRef, useState } from 'react';
import { OUTCOME_LABEL, type Outcome } from '@yorisoi/shared';
import { fmt, t } from '../../messages/ja';
import { supportText as M } from '../../messages/screens/support';
import { HERO_IMAGES, heroSceneAt } from '../../ui/hero-images';
import { Icon } from '../../ui/Icon';

const CHOICES = [
  ['calm', 'calm'],
  ['unchanged', 'same'],
  ['worse', 'worse'],
] as const satisfies readonly (readonly [Outcome, string])[];

/**
 * 会話を終えるときの画面（P46-04）：見出しの絵と、介護者へのねぎらいの言葉を出してから、ご様子をたずねる。
 * 記録する中身（落ち着いた・変化なし・悪化した・評価なし）は前と同じ。右上の ✕ で会話に戻る
 */
export function EndSheet({ open, name, onClose, onFinish }: { open: boolean; name: string; onClose: () => void; onFinish: (o: Outcome | null) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const [scene] = useState(() => heroSceneAt(new Date()));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // 最初の位置は ✕ ではなく見出しにする（読み上げも、ねぎらいの言葉から始まる）
      title.current?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="end-title"
      className="m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-paper p-0 text-ink backdrop:bg-black/50 sm:m-auto sm:h-fit sm:max-h-[94dvh] sm:max-w-md sm:rounded-3xl"
    >
      {open && (
        <div className="flex min-h-full flex-col">
          <img src={`${import.meta.env.BASE_URL}${HERO_IMAGES[scene].src}`} alt="" width={HERO_IMAGES[scene].width} height={HERO_IMAGES[scene].height} className={`h-[min(39dvh,18rem)] w-full object-cover sm:h-[min(28dvh,15rem)] ${scene === 'day' ? 'object-[50%_62%]' : 'object-[50%_45%]'}`} />
          <button
            type="button"
            onClick={onClose}
            aria-label={M.t43 /* 会話にもどる */}
            className="absolute right-3 top-[max(0.75rem,env(safe-area-inset-top))] grid size-11 place-items-center rounded-full bg-card/90 text-ink shadow"
          >
            <Icon name="close" />
          </button>
          <div className="relative -mt-6 flex-1 space-y-2.5 rounded-t-3xl bg-paper px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-5 text-center">
            <h2 id="end-title" ref={title} tabIndex={-1} className="text-2xl font-bold !outline-none">{M.t44 /* おつかれさまでした */}</h2>
            <p className="text-balance">
              {fmt(M.t45 /* {0}さんのそばにいてくださって、 */, name)}
              <br />
              {M.t46 /* ありがとうございます。 */}
            </p>
            <p className="pt-1 text-lg font-bold">{t.support.rateTitle}</p>
            {CHOICES.map(([o, icon]) => (
              <button
                key={o}
                type="button"
                onClick={() => onFinish(o)}
                className={`flex min-h-16 w-full items-center justify-center gap-3 rounded-3xl text-xl font-bold ${o === 'calm' ? 'bg-brand text-on-brand' : 'bg-card text-ink ring-1 ring-line'}`}
              >
                <Icon name={icon} className={`size-8 ${o === 'calm' ? '' : 'text-brand'}`} />
                <span className="min-w-24 text-left">{OUTCOME_LABEL[o]}</span>
              </button>
            ))}
            <button type="button" onClick={() => onFinish(null)} className="min-h-11 px-4 font-bold underline underline-offset-4">
              {M.t25 /* 評価せずに終える */}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
