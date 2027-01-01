import { sha256Hex } from '@yorisoi/crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelStore } from './models';

const BASE = 'https://welfare.withub.jp/';
const file = (id: string, path: string) => ({ id, path, size: 3, sha256: id });

/** Cache Storage の代わり（prune が使う分だけ） */
function fakeCache(urls: string[]) {
  const held = new Set(urls);
  return {
    held,
    keys: () => Promise.resolve([...held].map((url) => ({ url }))),
    delete: (r: { url: string }) => Promise.resolve(held.delete(r.url)),
  };
}

describe('ModelStore.prune（ADR-0032）', () => {
  let cache: ReturnType<typeof fakeCache>;
  beforeEach(() => {
    cache = fakeCache(['vad/v.onnx', 'asr/encoder.int8.onnx', 'asr/tokens.txt', 'embed/m.onnx'].map((p) => `${BASE}models/${p}`));
    vi.stubGlobal('caches', { open: () => Promise.resolve(cache) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('前の音声認識のモデルだけを消し、今も使うものは残す', async () => {
    const store = new ModelStore(BASE);
    store.setVerified([file('vad', 'vad/v.onnx'), file('chibi-asr-v2', 'chibi/a.gguf'), file('embed-model', 'embed/m.onnx')]);
    expect(await store.prune()).toBe(2);
    expect([...cache.held]).toEqual([`${BASE}models/vad/v.onnx`, `${BASE}models/embed/m.onnx`]);
  });

  it('一覧がないときは何も消さない', async () => {
    const store = new ModelStore(BASE);
    store.setVerified([]);
    await expect(store.prune()).rejects.toThrow();
    expect(cache.held.size).toBe(4);
  });
});

describe('ModelStore.download（ADR-0032）', () => {
  const body = new Uint8Array([1, 2, 3, 4, 5]);
  const held = new Map<string, Response>();
  beforeEach(() => {
    held.clear();
    vi.stubGlobal('caches', {
      open: () => Promise.resolve({ match: (u: string) => Promise.resolve(held.get(u)?.clone()), put: async (u: string, r: Response) => void held.set(u, new Response(await r.arrayBuffer(), { headers: r.headers })), delete: (u: string) => Promise.resolve(held.delete(u)) }),
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const store = async (sha256?: string) => {
    const s = new ModelStore(BASE);
    const hash = sha256 ?? (await sha256Hex(body));
    s.setVerified(['vad', 'chibi-asr-v2'].map((id) => ({ id, path: id, size: 5, sha256: hash })));
    return s;
  };

  it('保管して、進み具合を知らせる', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(body)));
    const s = await store();
    const seen: number[] = [];
    await s.download('speech', (p) => seen.push(p.loaded / p.total));
    expect(seen.at(-1)).toBe(1);
    expect(await s.isCached('speech')).toBe(true);
  });

  it('中身が一覧と違えば、残さずに失敗にする', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(body)));
    await expect((await store('0'.repeat(64))).download('speech', () => undefined)).rejects.toThrow('ハッシュが一致しません');
    expect(held.size).toBe(0);
  });

  it('もう置いていないモデルなら、開き直すよう案内する', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 404 })));
    await expect((await store()).download('speech', () => undefined)).rejects.toThrow('開き直してください');
  });
});
