import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { embedModels } from '@withub-project/witcore/embed/node';
import { speechModels } from '@withub-project/witcore/speech';
import { describe, expect, it } from 'vitest';

const lock = JSON.parse(readFileSync(resolve(import.meta.dirname, '../models.lock.json'), 'utf8')) as {
  files: { id: string; url: string; dest: string; sha256: string; license: string }[];
};

describe('models.lock.json', () => {
  // 違うモデルを配ると、witcore が読み込みのときにハッシュの不一致で止める（埋め込み）か、結果が変わる（音声認識）
  it('配るモデルが、witcore の版が決めているモデルと同じ', () => {
    const byId = <T extends { id: string }>(xs: T[]) => xs.sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(byId(lock.files.map(({ id, url, dest, sha256, license }) => ({ id, url, path: dest, sha256, license })))).toEqual(
      byId([...embedModels, ...speechModels].map(({ id, url, path, sha256, license }) => ({ id, url, path, sha256, license }))),
    );
  });
});
