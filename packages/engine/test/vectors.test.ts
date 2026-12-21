/**
 * 実際の埋め込みでの分類（pnpm models:fetch と pnpm content:build の後だけ動く）
 */
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { embedOne, loadEmbedder, modelsAvailable } from '@yorisoi/content-compiler';
import { Engine, canonicalText, emptyMemo, normalizeText } from '../src';
import { at, content, patient, realVectors } from './helpers';
import { fixedClock } from '@yorisoi/shared';

const MODELS = resolve(import.meta.dirname, '../../../.cache/models');
const vec = realVectors();
const ready = Boolean(vec) && modelsAvailable(MODELS);

describe.skipIf(!ready)('埋め込みを使った分類', () => {
  it('言い換えた発話でも、正しいカテゴリが上位に来る', async () => {
    const emb = await loadEmbedder(MODELS);
    const e = new Engine(await content(), vec!.vectors, fixedClock(at(15)));
    const cases: [string, string][] = [
      ['おうちに帰りたいの', 'U01'],
      ['会社に行かなきゃいけないんだよ', 'U02'],
      ['ここどこ？', 'U03'],
      ['おなかすいた、ご飯まだ？', 'U04'],
      ['今何時だっけ', 'U05'],
      ['財布がないの、誰かが持っていった', 'U07'],
      ['お母さんはどこ？', 'U09'],
      ['トイレに行きたい', 'U13'],
      ['お風呂は入らない', 'U15'],
      ['誰もいなくて寂しいよ', 'U22'],
      ['眠れないの', 'U31'],
    ];
    let top1 = 0;
    let top3 = 0;
    const misses: string[] = [];
    for (const [text, want] of cases) {
      const { canonical } = canonicalText(e.index, normalizeText(text));
      const q = await embedOne(emb, canonical);
      const { output } = e.analyze({ text, method: 'direct', asrConfidence: 0.9, queryVector: q }, patient(), emptyMemo());
      const ids = output.topCategories.map((c) => c.id);
      if (ids[0] === want) top1++;
      else misses.push(`${text}: ${want} → ${ids.join(',')}`);
      if (ids.slice(0, 3).includes(want)) top3++;
    }
    console.info(`top1 ${top1}/${cases.length}, top3 ${top3}/${cases.length}`, misses);
    expect(top3 / cases.length).toBeGreaterThanOrEqual(0.9);
    expect(top1 / cases.length).toBeGreaterThanOrEqual(0.7);
  }, 60000);
});
