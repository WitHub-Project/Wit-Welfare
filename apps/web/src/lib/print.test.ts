import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { printHint, startPrint, type PrintWindow } from './print';

const ua = (userAgent: string, platform = '', maxTouchPoints = 0) => ({ userAgent, platform, maxTouchPoints });
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1';
const IPAD_AS_MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36';

describe('printHint（P39-01）', () => {
  it('iPhone・iPad のブラウザとホーム画面のアプリ、そのほかを分ける', () => {
    expect(printHint(ua(IPHONE), false)).toBe('ios');
    expect(printHint(ua(IPHONE), true)).toBe('iosApp');
    expect(printHint(ua(IPAD_AS_MAC, 'MacIntel', 5), false)).toBe('ios');
    expect(printHint(ua(ANDROID), false)).toBe('other');
    expect(printHint(ua(ANDROID), true)).toBe('other');
  });
});

/** window の代わり。print() で何が起きるか（すぐ開く・開かない・あとで開く・例外）をテストごとに決める */
function fakeWindow(onPrint: (w: FakeWindow) => void) {
  const target = new EventTarget();
  const media = new EventTarget();
  const w = {
    prints: 0,
    print() {
      w.prints += 1;
      onPrint(w);
    },
    addEventListener: (t: 'beforeprint', l: () => void) => target.addEventListener(t, l),
    removeEventListener: (t: 'beforeprint', l: () => void) => target.removeEventListener(t, l),
    matchMedia: () => media as unknown as MediaQueryList,
    setTimeout: (h: () => void, ms: number) => setTimeout(h, ms),
    clearTimeout: (id: unknown) => clearTimeout(id as ReturnType<typeof setTimeout>),
    beforeprint: () => target.dispatchEvent(new Event('beforeprint')),
    mediaPrint: (matches: boolean) => media.dispatchEvent(Object.assign(new Event('change'), { matches })),
  };
  return w;
}
type FakeWindow = ReturnType<typeof fakeWindow> & PrintWindow;

describe('startPrint（P39-01）', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('print() をその場で1回呼ぶ', () => {
    const w = fakeWindow(() => undefined);
    startPrint(w, { onStuck: () => undefined, onOpened: () => undefined });
    expect(w.prints).toBe(1);
  });

  it('印刷の画面が開けば（print() の中で beforeprint：Chrome など）案内を出さない', () => {
    const w = fakeWindow((x) => x.beforeprint());
    const onStuck = vi.fn();
    const onOpened = vi.fn();
    startPrint(w, { onStuck, onOpened });
    vi.advanceTimersByTime(10_000);
    expect(onOpened).toHaveBeenCalledTimes(1);
    expect(onStuck).not.toHaveBeenCalled();
  });

  it('print のメディアに変わったときも開いたとみなす', () => {
    const w = fakeWindow((x) => x.mediaPrint(true));
    const onStuck = vi.fn();
    startPrint(w, { onStuck, onOpened: () => undefined });
    vi.advanceTimersByTime(10_000);
    expect(onStuck).not.toHaveBeenCalled();
  });

  it('待っても開かなければ onStuck、あとから開いたら onOpened（1回だけ）', () => {
    const w = fakeWindow(() => undefined);
    const onStuck = vi.fn();
    const onOpened = vi.fn();
    startPrint(w, { onStuck, onOpened, waitMs: 3000 });
    vi.advanceTimersByTime(2999);
    expect(onStuck).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onStuck).toHaveBeenCalledTimes(1);
    w.mediaPrint(false);
    expect(onOpened).not.toHaveBeenCalled();
    w.beforeprint();
    w.beforeprint();
    expect(onOpened).toHaveBeenCalledTimes(1);
  });

  it('print() が例外を投げたらすぐ onStuck', () => {
    const w = fakeWindow(() => {
      throw new Error('blocked');
    });
    const onStuck = vi.fn();
    startPrint(w, { onStuck, onOpened: () => undefined });
    expect(onStuck).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(10_000);
    expect(onStuck).toHaveBeenCalledTimes(1);
  });

  it('やめたあとは何も呼ばない', () => {
    const w = fakeWindow(() => undefined);
    const onStuck = vi.fn();
    const onOpened = vi.fn();
    const stop = startPrint(w, { onStuck, onOpened });
    stop();
    vi.advanceTimersByTime(10_000);
    w.beforeprint();
    expect(onStuck).not.toHaveBeenCalled();
    expect(onOpened).not.toHaveBeenCalled();
  });
});
