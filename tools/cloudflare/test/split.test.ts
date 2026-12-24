import { describe, expect, it } from 'vitest';
import { ASSET_LIMIT, headersFile, PART_SIZE, partName, partRanges, pipeParts, withSecurityHeaders } from '../src/split';

describe('partRanges', () => {
  it('上限より小さく、すき間なく分ける', () => {
    const size = 154_670_139; // 音声認識の encoder
    const ranges = partRanges(size);
    expect(ranges[0]).toEqual([0, PART_SIZE]);
    expect(ranges.at(-1)?.[1]).toBe(size);
    for (let i = 1; i < ranges.length; i++) expect(ranges[i]?.[0]).toBe(ranges[i - 1]?.[1]);
    for (const [s, e] of ranges) expect(e - s).toBeLessThan(ASSET_LIMIT);
  });

  it('ちょうど割り切れるときに空の部分を作らない', () => {
    expect(partRanges(10, 5)).toEqual([
      [0, 5],
      [5, 10],
    ]);
    expect(partRanges(0, 5)).toEqual([]);
  });

  it('正しくない大きさを断る', () => {
    expect(() => partRanges(-1)).toThrow();
    expect(() => partRanges(10, 0)).toThrow();
  });
});

describe('partName', () => {
  it('番号を3桁で付ける', () => {
    expect(partName('/models/asr/encoder.int8.onnx', 7)).toBe('/models/asr/encoder.int8.onnx.part-007');
  });
});

async function collect(readable: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  const reader = readable.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
  }
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

describe('pipeParts', () => {
  const whole = Uint8Array.from({ length: 23 }, (_, i) => i);
  const ranges = partRanges(whole.length, 10);
  const parts = ranges.map((_, i) => partName('/m.bin', i));
  const store = new Map(ranges.map(([s, e], i) => [parts[i], whole.slice(s, e)]));
  const fetchPart = async (p: string) => {
    const b = store.get(p);
    return b ? new Response(b) : new Response(null, { status: 404 });
  };

  it('分けたものを順につなぐと元と同じになる', async () => {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const [, got] = await Promise.all([pipeParts({ size: whole.length, parts }, fetchPart, writable), collect(readable)]);
    expect(got).toEqual(whole);
  });

  it('1つでも取れなければ中断する', async () => {
    const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
    const missing = { size: whole.length, parts: [parts[0] as string, '/m.bin.part-999'] };
    const results = await Promise.allSettled([pipeParts(missing, fetchPart, writable), collect(readable)]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
  });
});

describe('ヘッダー', () => {
  it('_headers はすべてのパスに分離のヘッダーを付ける', () => {
    const text = headersFile();
    expect(text.startsWith('/*\n')).toBe(true);
    expect(text).toContain('  Cross-Origin-Embedder-Policy: credentialless');
    expect(text).toContain("  Content-Security-Policy: frame-ancestors 'none'");
  });

  it('HTML のページは Cloudflare に書き換えさせない（解析のスクリプトを差し込ませない）', () => {
    const text = headersFile();
    for (const p of ['/', '/index.html', '/navi/*', '/about/*', '/help/*']) {
      expect(text).toContain(`\n${p}\n  Cache-Control: public, max-age=0, must-revalidate, no-transform\n`);
    }
  });

  it('Worker の応答にも同じヘッダーを付け、元のヘッダーと状態は残す', () => {
    const res = withSecurityHeaders(new Response('x', { status: 404, headers: { 'Content-Type': 'text/plain' } }));
    expect(res.status).toBe(404);
    expect(res.headers.get('Content-Type')).toBe('text/plain');
    expect(res.headers.get('Cross-Origin-Opener-Policy')).toBe('same-origin');
  });
});
