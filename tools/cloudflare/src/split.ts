/**
 * Cloudflare Workers での公開（P24-01・ADR-0017）。
 * Workers の静的アセットは1ファイル 25 MiB までなので、それを超えるモデル（音声認識の encoder・文の埋め込み）は
 * ビルドのあとに小さく分けて置き、Worker が元の URL への GET に、分けたものを順につないで返す。
 * つないだものは元のファイルとバイト単位で同じ（アプリは署名付きの一覧の SHA-256 で確かめる：P7-03）
 */

/** Workers の静的アセットの上限（1ファイル 25 MiB）。分けるときはこれより小さくする */
export const ASSET_LIMIT = 25 * 1024 * 1024;
/** 分けるときの大きさ（上限まで余裕を持たせる） */
export const PART_SIZE = 20 * 1024 * 1024;
/** 分けたファイルの一覧を置く URL のパス */
export const SPLIT_INDEX_PATH = '/_split-index.json';

export interface SplitEntry {
  /** 元のファイルの大きさ（バイト） */
  size: number;
  /** 分けたファイルの URL のパス（つなぐ順） */
  parts: string[];
}

/** 元のファイルの URL のパス（例：/models/asr/encoder.int8.onnx）→ 分けたもの */
export type SplitIndex = Record<string, SplitEntry>;

/** 分けたファイルの名前（元の名前の後ろに .part-000 のように番号を付ける） */
export function partName(path: string, i: number): string {
  return `${path}.part-${String(i).padStart(3, '0')}`;
}

/** size バイトのファイルを partSize ごとに分けたときの [開始, 終了) の並び */
export function partRanges(size: number, partSize = PART_SIZE): Array<[number, number]> {
  if (!Number.isInteger(size) || size < 0) throw new Error(`大きさが正しくありません（${size}）`);
  if (!Number.isInteger(partSize) || partSize <= 0) throw new Error(`分ける大きさが正しくありません（${partSize}）`);
  const ranges: Array<[number, number]> = [];
  for (let start = 0; start < size; start += partSize) ranges.push([start, Math.min(start + partSize, size)]);
  return ranges;
}

/**
 * 公開するすべての応答に付けるヘッダー。
 * ADR-0006 では Pages がヘッダーを付けられないので Service Worker が付けていた（sw.ts の withIsolation）。
 * Workers では最初の応答から付けられるので、同じものをここでも付ける（Service Worker の側はそのまま）
 */
export const SECURITY_HEADERS: ReadonlyArray<readonly [string, string]> = [
  ['Cross-Origin-Opener-Policy', 'same-origin'],
  // credentialless：広告の画像（外のサイト）を Cookie なしで読み込めるようにする（P29-01・ADR-0019）
  ['Cross-Origin-Embedder-Policy', 'credentialless'],
  ['Cross-Origin-Resource-Policy', 'same-origin'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'no-referrer'],
  // <meta> の CSP では効かない frame-ancestors だけをヘッダーで足す（ほかの CSP は index.html の <meta>）
  ['Content-Security-Policy', "frame-ancestors 'none'"],
];

/**
 * HTML のページ。Cloudflare は HTML に解析のスクリプト（Web Analytics の beacon）を自動で差し込むことがあり、
 * 患者データを端末の外へ送らない方針（CLAUDE.md）と合わない（CSP でも止まるが、差し込ませない）。
 * no-transform を付けると、Cloudflare は応答の中身を書き換えない
 */
export const HTML_PATHS = ['/', '/index.html', '/navi/*', '/about/*', '/help/*'] as const; // /navi/*・/about/*・/help/*：検索エンジン向けの静的なページ（P35-01・P42-01、ADR-0022・ADR-0028）
export const HTML_CACHE_CONTROL = 'public, max-age=0, must-revalidate, no-transform';

/** 静的アセットに付ける _headers ファイルの中身 */
export function headersFile(): string {
  const lines = ['/*', ...SECURITY_HEADERS.map(([k, v]) => `  ${k}: ${v}`)];
  for (const p of HTML_PATHS) lines.push(p, `  Cache-Control: ${HTML_CACHE_CONTROL}`);
  return [...lines, ''].join('\n');
}

/** 応答にヘッダーを付ける（Worker が返す応答用。静的アセットには _headers が付ける） */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of SECURITY_HEADERS) headers.set(k, v);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * 分けたファイルを順に取り、writable へつないで書く。
 * 1つでも取れなければ writable を中断する（アプリはハッシュが合わないので取り直しを求める）
 */
export async function pipeParts(
  entry: SplitEntry,
  fetchPart: (path: string) => Promise<Response>,
  writable: WritableStream<Uint8Array>,
): Promise<void> {
  try {
    for (const part of entry.parts) {
      const res = await fetchPart(part);
      if (!res.ok || !res.body) throw new Error(`${part} を取得できませんでした（${res.status}）`);
      await res.body.pipeTo(writable, { preventClose: true });
    }
    await writable.close();
  } catch (e) {
    await writable.abort(e).catch(() => undefined);
    throw e;
  }
}
