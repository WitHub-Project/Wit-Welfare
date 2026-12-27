import { describe, expect, it } from 'vitest';
import type { Category, Emotion, Template } from '@yorisoi/content-schema';
import { IssueLog } from '../src/parse';
import { applyResponseTable, type ResponseTable } from '../src/response-table';

const category = { id: 'U01', name: '帰宅願望', displayName: 'お家が気になる', examples: ['家に帰る', 'ちょっと'], feelings: '', bodyChecks: '', sceneIds: [], emotionIds: ['E01'], emergency: false, sources: [] } as Category;
const emotion = { id: 'E10', wordSigns: ['いい', '面倒'] } as unknown as Emotion;
const template = {
  id: 'T001', version: 1, text: '奥様ですね', textPlain: '奥様ですね', slots: [], categoryIds: ['U01'], type: 'empathy',
  conditions: { excludeTimes: [], onlyTimes: [], excludeWhen: [], requiresProfile: [], excludeProfile: [] },
  expectedUtterances: ['家に帰る'], editedFromSource: false,
} as unknown as Template;
const base = () => ({ categories: [category], emotions: [emotion], templates: [template], utteranceDict: [{ input: 'えらい', normalized: 'つらい', categoryId: 'U01', kind: '言いかえ' as const, note: '' }] });
const table = (over: Partial<ResponseTable> = {}): ResponseTable => ({ newCategories: [], categories: {}, dict: { remove: [], add: [] }, emotionSigns: {}, templates: {}, newTemplates: [], ...over });

describe('会話の対応表の見直しを重ねる（P45-01）', () => {
  it('例・辞書・気持ちのサイン・条件・文の直しを当てる', () => {
    const log = new IssueLog();
    const r = applyResponseTable(base(), table({
      categories: { U01: { add: ['もう帰るね'], remove: ['ちょっと'] } },
      dict: { remove: ['えらい'], add: [['おうち帰る', '家に帰る', 'U01']] },
      emotionSigns: { E10: { remove: ['いい'], add: ['したくない'] } },
      templates: { T001: { words: ['妻'], text: 'やさしい方ですね' } },
      newTemplates: [{ id: 'T2001', categories: ['U01'], type: 'listening', text: 'どんなお家ですか？', words: ['家'] }],
    }), log);
    expect(log.issues).toEqual([]);
    expect(r.categories[0]!.examples).toEqual(['家に帰る', 'もう帰るね']);
    expect(r.utteranceDict.map((d) => d.input)).toEqual(['おうち帰る']);
    expect(r.emotions[0]!.wordSigns).toEqual(['面倒', 'したくない']);
    expect(r.templates[0]).toMatchObject({ version: 2, text: 'やさしい方ですね', textPlain: 'やさしい方ですね', editedFromSource: true, conditions: { words: ['妻'] } });
    expect(r.templates[1]).toMatchObject({ id: 'T2001', hasQuestion: true, review: {}, expectedUtterances: ['家に帰る', 'もう帰るね'] });
  });

  it('一覧にない ID・語は誤りにする', () => {
    const log = new IssueLog();
    applyResponseTable(base(), table({
      categories: { U77: { add: [] }, U01: { remove: ['ない例'] } },
      dict: { remove: ['ない語'], add: [] },
      templates: { T999: { words: ['あ'] } },
      newTemplates: [{ id: 'T001', categories: ['U01'], type: 'empathy', text: 'はい' }],
    }), log);
    expect(log.issues.filter((i) => i.severity === 'error')).toHaveLength(5);
  });
});
