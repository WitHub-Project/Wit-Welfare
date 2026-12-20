/**
 * 印刷のページの「印刷する」（F-08・P39-01）。
 * - print() は押した操作のすぐ中で、ほかの処理より先に呼ぶ（Safari は遅れた呼び出しを黙って無視する）
 * - Safari は、ページに読み込み中の通信があると、終わるまで印刷の画面を出さない。
 *   ホーム画面に追加したアプリ（iPhone・iPad）では、印刷の画面がまったく開かないことがある。
 *   そこで、印刷の画面が開いたか（beforeprint・print のメディア）を見張り、しばらく開かなければ案内を出す
 */
import { isIosUa, type UaInfo } from './install-guide';

/** 開かなかったときの案内の種類：iPhone・iPad のホーム画面のアプリ／iPhone・iPad のブラウザ／そのほか */
export type PrintHint = 'iosApp' | 'ios' | 'other';

export function printHint(ua: UaInfo, standalone: boolean): PrintHint {
  if (!isIosUa(ua)) return 'other';
  return standalone ? 'iosApp' : 'ios';
}

/** 印刷の画面が開くのを待つ時間 */
export const PRINT_WAIT_MS = 3000;

export interface PrintWindow {
  print(): void;
  addEventListener(type: 'beforeprint', listener: () => void): void;
  removeEventListener(type: 'beforeprint', listener: () => void): void;
  matchMedia?(query: string): Pick<MediaQueryList, 'addEventListener' | 'removeEventListener'> | null;
  setTimeout(handler: () => void, ms: number): unknown;
  clearTimeout(id: unknown): void;
}

/**
 * print() を呼び、印刷の画面が開いたかを見張る。waitMs のあいだに開かなければ onStuck を呼ぶ。
 * あとから開いたとき（読み込みが終わって Safari が出したときなど）は onOpened を呼ぶ。
 * 戻り値を呼ぶと見張りをやめる（画面を離れるとき・もう一度押したとき）
 */
export function startPrint(
  win: PrintWindow,
  { onStuck, onOpened, waitMs = PRINT_WAIT_MS }: { onStuck: () => void; onOpened: () => void; waitMs?: number },
): () => void {
  let opened = false;
  // Chrome などでは print() が印刷の画面を閉じるまで戻らないので、見張りは先に始めておく
  const timer = win.setTimeout(() => {
    if (!opened) onStuck();
  }, waitMs);
  // 古い Safari（13 まで）の MediaQueryList には addEventListener がない
  const found = win.matchMedia?.('print') ?? null;
  const media = typeof found?.addEventListener === 'function' ? found : null;
  const open = () => {
    if (opened) return;
    opened = true;
    win.clearTimeout(timer);
    onOpened();
  };
  const onMedia = (e: MediaQueryListEvent) => {
    if (e.matches) open();
  };
  win.addEventListener('beforeprint', open);
  media?.addEventListener('change', onMedia);
  try {
    win.print();
  } catch {
    win.clearTimeout(timer);
    onStuck();
  }
  return () => {
    win.clearTimeout(timer);
    win.removeEventListener('beforeprint', open);
    media?.removeEventListener('change', onMedia);
  };
}
