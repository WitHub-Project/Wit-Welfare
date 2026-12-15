/**
 * welfare.withub.jp の Worker（P24-01・ADR-0017）。
 * 静的アセット（apps/web のビルド）はそのまま返す。Worker が先に動くのは /models/* だけで、
 * 25 MiB を超えて分けて置いたモデルを、元の URL で1つのファイルとして返す。
 * 患者データはこの Worker を通らない（アプリは同じオリジンのアプリ・コンテンツ・モデルを取るだけ）
 */
import { pipeParts, SPLIT_INDEX_PATH, withSecurityHeaders, type SplitIndex } from './split';

interface Env {
  ASSETS: Fetcher;
}

let index: Promise<SplitIndex> | null = null;

async function loadIndex(env: Env, base: string): Promise<SplitIndex> {
  const res = await env.ASSETS.fetch(new URL(SPLIT_INDEX_PATH, base));
  if (!res.ok) throw new Error(`${SPLIT_INDEX_PATH} を読めませんでした（${res.status}）`);
  return (await res.json()) as SplitIndex;
}

function splitIndex(env: Env, base: string): Promise<SplitIndex> {
  if (!index) {
    index = loadIndex(env, base);
    // 読めなかったときは次のリクエストで読み直す
    index.catch(() => {
      index = null;
    });
  }
  return index;
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' || request.method === 'HEAD') {
      const entry = (await splitIndex(env, url.origin))[url.pathname];
      if (entry) {
        const headers = new Headers({
          'Content-Type': 'application/octet-stream',
          'Content-Length': String(entry.size),
          'Cache-Control': 'public, max-age=0, must-revalidate',
        });
        if (request.method === 'HEAD') return withSecurityHeaders(new Response(null, { headers }));
        const { readable, writable } = new FixedLengthStream(entry.size);
        ctx.waitUntil(
          pipeParts(entry, (part) => env.ASSETS.fetch(new URL(part, url.origin)), writable).catch((e: unknown) => {
            console.error(e);
          }),
        );
        return withSecurityHeaders(new Response(readable, { headers }));
      }
    }
    return withSecurityHeaders(await env.ASSETS.fetch(request));
  },
};
