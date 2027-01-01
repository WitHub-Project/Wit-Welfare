import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chibiAsrV2Models } from '@withub-project/witcore/chibi/asr-v2';
import { embedModels } from '@withub-project/witcore/embed/node';
import { speechModels } from '@withub-project/witcore/speech';
import { describe, expect, it } from 'vitest';

const lock = JSON.parse(readFileSync(resolve(import.meta.dirname, '../models.lock.json'), 'utf8')) as {
  files: { id: string; url: string; dest: string; sha256: string; license: string; legacy?: boolean }[];
};

describe('models.lock.json', () => {
  // 違うモデルを配ると、witcore が読み込みのときにハッシュの不一致で止める（埋め込み・音声認識）か、結果が変わる（発話区間の検出）
  it('配るモデルが、witcore の版が決めているモデルと同じ', () => {
    const byId = <T extends { id: string }>(xs: T[]) => xs.sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(byId(lock.files.filter((f) => !f.legacy).map(({ id, url, dest, sha256, license }) => ({ id, url, path: dest, sha256, license })))).toEqual(
      byId([...embedModels, ...speechModels.filter((f) => f.id === 'vad'), ...chibiAsrV2Models].map(({ id, url, path, sha256, license }) => ({ id, url, path, sha256, license }))),
    );
  });

  // 前の版の画面は、新しい版を公開したあとも前のモデルを取りに来る。なくすと取得が 404 で失敗する（ADR-0032）
  it('前の版のアプリが使うモデルも、同じ場所に置く', () => {
    const legacy = lock.files.filter((f) => f.legacy).map(({ id, dest, sha256 }) => ({ id, path: dest, sha256 }));
    expect(legacy).toEqual(speechModels.filter((f) => f.id !== 'vad').map(({ id, path, sha256 }) => ({ id, path, sha256 })));
  });
});
