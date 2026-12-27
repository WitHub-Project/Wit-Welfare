import { describe, expect, it } from 'vitest';
import { applyUtteranceDict, dictWordIn, emptyMemo, extractPatientWords, isPersonWord, render, slotValues } from '../src';
import { content, engine, patient } from './helpers';
import type { AnalyzeOutput } from '../src';

/** 会話の対応表の見直し（P45-01・ADR-0029） */
const texts = (o: AnalyzeOutput) => o.selections.flatMap((s) => [s.text, ...s.next.map((n) => n.text)]);
const say = async (text: string, seed: number, hour = 15) =>
  (await engine(hour)).analyze({ text, method: 'direct', asrConfidence: 0.9, seed }, patient(), emptyMemo()).output;

describe('ある話だけに合う声かけは、その話のときだけ出す', () => {
  it.each([
    ['お水ちょうだい', 'U04', 'のどが渇いたんですね', /財布|下ろした|お金/u],
    ['買い物に行きたい', 'U08', 'お買い物に行きたいんですね', /下ろした|食い逃げ|借り/u],
    ['虫がいっぱいいる', 'U12', '虫が見えたら気持ち悪くて怖いですよね', /ヘビ|鏡|電話|赤ちゃん/u],
    ['触らないで', 'U16', '怖がらせてしまってごめんなさい', /爪|歯|髭|杖|車椅子/u],
    ['病院には行きたくない', 'U18', '行くのは気が重いですよね', /プライド|トイレ|点滴/u],
  ])('「%s」', async (text, category, wanted, unrelated) => {
    for (let seed = 1; seed <= 10; seed++) {
      const o = await say(text, seed);
      expect(o.category?.id).toBe(category);
      expect(texts(o)).toContain(wanted);
      expect(texts(o).filter((t) => unrelated.test(t))).toEqual([]);
    }
  });

  it('その話が出たら、合う文を先頭に出す', async () => {
    const o = await say('犬にエサをやらなきゃいけないから帰る', 1);
    expect(texts(o).some((t) => t.includes('ワンちゃん'))).toBe(true);
    expect(texts(await say('家に帰りたい', 1)).some((t) => t.includes('ワンちゃん'))).toBe(false);
  });

  it('クイック入力（言葉なし）では、ある話だけの文を出さず、どの場面でも声かけが出る', async () => {
    const e = await engine(10);
    const { templates, categories } = await content();
    const cond = new Map(templates.map((t) => [t.id, t.conditions]));
    for (const c of categories) {
      const o = e.analyze({ text: '', method: 'quick', categoryOverride: c.id, seed: 3 }, patient(), emptyMemo()).output;
      expect(o.selections.length, c.id).toBeGreaterThan(0);
      for (const s of o.selections.flatMap((x) => [x, ...x.next])) {
        const words = cond.get(s.templateId)?.words;
        expect(!words || words.includes('（無言）'), `${c.id} ${s.templateId}`).toBe(true);
      }
    }
  });

  it('昼に「もう夜ですから」と出さない', async () => {
    for (let seed = 1; seed <= 10; seed++) {
      expect(texts(await say('あそこに男の人がいる', seed, 11)).some((t) => t.includes('もう夜'))).toBe(false);
    }
  });
});

describe('あいさつ・ふだんの会話', () => {
  it.each([
    ['おはよう', 'おはようございます。今日もよろしくお願いします'],
    ['ありがとうね', 'こちらこそ、ありがとうございます'],
    ['お花がきれいだね', '本当にきれいですね'],
  ])('「%s」', async (text, wanted) => {
    const o = await say(text, 1, 9);
    expect(o.category?.id).toBe('U32');
    expect(texts(o)).toContain(wanted);
  });
});

describe('場面がわからないとき', () => {
  it('受け止めの文を複数出し、先頭は種で変わる。気持ちは当て推量の場面から決めない', async () => {
    const heads = new Set<string>();
    for (let seed = 1; seed <= 8; seed++) {
      const o = await say('次のニュースです', seed);
      expect(o.fallback).toBe('category');
      expect(o.selections).toHaveLength(1);
      expect(o.selections[0]!.next.length).toBeGreaterThanOrEqual(3);
      heads.add(o.selections[0]!.text);
    }
    expect(heads.size).toBeGreaterThan(1);
  });
});

describe('言いかえ辞書', () => {
  it('「〜ないと」は「〜ない」ではない', () => {
    expect(dictWordIn('迎えに行かないと', '行かない')).toBe(false);
    expect(dictWordIn('食べなくちゃ', '食べない')).toBe(false);
    expect(dictWordIn('もう行かない', '行かない')).toBe(true);
    expect(dictWordIn('行かないと言った', '行かない')).toBe(true);
  });

  it('長い文の一部だけを、別の意味の言葉に置きかえない', async () => {
    const e = await engine();
    const { canonical } = applyUtteranceDict(e.index, '子どもを迎えに行かないと');
    expect(canonical).toBe('子どもを迎えに行かないと');
    expect((await say('子どもを迎えに行かないと', 1)).category?.id).toBe('U02');
  });
});

describe('本人の言葉の差し込み', () => {
  it('「〇〇に会いたい」には、人を指す語だけを入れる', async () => {
    const t = (await content()).templates.find((x) => x.id === 'T049')!;
    expect(isPersonWord('お母さん')).toBe(true);
    expect(isPersonWord('娘')).toBe(true);
    expect(isPersonWord('手')).toBe(false);
    expect(isPersonWord('お花')).toBe(false);
    expect(render(t, slotValues(null, 'daytime', '手'), [])?.text).toBe('会いたい方がいらっしゃるんですね');
    expect(render(t, slotValues(null, 'daytime', '娘', undefined, '娘'), [])?.text).toBe('娘に会いたいんですね');
  });

  it('それだけでは伝わらない語（頃・時）は取り出さない', () => {
    expect(extractPatientWords('若い頃は東京で働いててね')).not.toContain('頃');
  });
});
