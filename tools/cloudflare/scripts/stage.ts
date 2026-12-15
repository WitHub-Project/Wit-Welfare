/**
 * apps/web のビルド（dist）を Workers に置ける形にして .stage に写す（P24-01・ADR-0017）。
 * - 25 MiB を超えるファイルは PART_SIZE ごとに分け、元のファイルは置かない。分けた一覧を _split-index.json に書く
 * - すべての応答に付けるヘッダーを _headers に書く
 * vite.config.ts が .stage を publicDir にするので、cf build がこれを静的アセットとして出す
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { ASSET_LIMIT, headersFile, partName, partRanges, SPLIT_INDEX_PATH, type SplitIndex } from '../src/split';

const here = import.meta.dirname;
const src = resolve(here, '../../../apps/web/dist');
const out = resolve(here, '../.stage');
/** Workers の無料プランの上限（1つの版のファイル数） */
const MAX_FILES = 20_000;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = join(dir, d.name);
    return d.isDirectory() ? walk(p) : [p];
  });
}

const urlPath = (file: string, root: string) => `/${relative(root, file).split(sep).join('/')}`;

if (!existsSync(join(src, 'index.html'))) {
  throw new Error(`${src} にビルドがありません。先に BASE_PATH=/ pnpm build を実行してください`);
}
const html = readFileSync(join(src, 'index.html'), 'utf8');
if (html.includes('/kaigo-test/')) {
  throw new Error('ビルドが GitHub Pages 用（/kaigo-test/）です。BASE_PATH=/ でビルドし直してください');
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const index: SplitIndex = {};
for (const file of walk(src)) {
  const dest = join(out, relative(src, file));
  mkdirSync(dirname(dest), { recursive: true });
  const { size } = statSync(file);
  if (size < ASSET_LIMIT) {
    cpSync(file, dest);
    continue;
  }
  const bytes = readFileSync(file);
  const path = urlPath(file, src);
  const parts = partRanges(size).map(([start, end], i) => {
    writeFileSync(partName(dest, i), bytes.subarray(start, end));
    return partName(path, i);
  });
  index[path] = { size, parts };
  console.info(`分けて置く：${path}（${(size / 1024 / 1024).toFixed(1)} MiB → ${parts.length} 個）`);
}

writeFileSync(join(out, SPLIT_INDEX_PATH.slice(1)), `${JSON.stringify(index, null, 2)}\n`);
writeFileSync(join(out, '_headers'), headersFile());

const files = walk(out);
const tooLarge = files.filter((f) => statSync(f).size >= ASSET_LIMIT);
if (tooLarge.length > 0) throw new Error(`25 MiB 以上のファイルが残っています：${tooLarge.join(', ')}`);
if (files.length > MAX_FILES) throw new Error(`ファイルが多すぎます（${files.length} > ${MAX_FILES}）`);
console.info(`${relative(process.cwd(), out)} に ${files.length} 個のファイルを置きました`);
