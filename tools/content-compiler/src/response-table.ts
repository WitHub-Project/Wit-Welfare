/**
 * 会話の対応表の見直し（P45-01、ADR-0029）
 * 一覧（xlsx）を読んだあとに、content/source/response-table.draft.json を重ねる。
 * - 声かけを出す条件（words・notWords）：「可愛いワンちゃんが待っているんですね」のような、ある話だけに合う文が、関係のない言葉で出ないようにする
 * - 場面の例・言いかえ辞書・気持ちの言葉のサインの足し引き、足す声かけ・場面
 * 対応する ID・語がないときは誤りにする（一覧を直したときに、重ねる側の直し忘れに気づくため）
 */
import type { Category, Emotion, Template, UtteranceDictEntry } from '@yorisoi/content-schema';
import type { ResponseType, TimeOfDay } from '@yorisoi/shared';
import { parseSlots, templateTimeHints, type IssueLog } from './parse';

export const TABLE_SOURCE = '対応表の見直し（原案）';

export interface TemplateRule {
  words?: string[];
  notWords?: string[];
  onlyTimes?: TimeOfDay[];
  text?: string;
  textPlain?: string;
  deliveryNote?: string;
  addCategories?: string[];
  reason?: string;
}

export interface NewTemplate {
  id: string;
  categories: string[];
  type: ResponseType;
  text: string;
  textPlain?: string;
  words?: string[];
  notWords?: string[];
  deliveryNote?: string;
  role?: Template['role'];
}

export interface ResponseTable {
  newCategories: Omit<Category, 'emergency'>[];
  categories: Record<string, { add?: string[]; remove?: string[] }>;
  dict: { remove: string[]; add: [input: string, normalized: string, categoryId: string][] };
  emotionSigns: Record<string, { add: string[]; remove: string[] }>;
  templates: Record<string, TemplateRule>;
  newTemplates: NewTemplate[];
}

export interface ResponseTableBase {
  categories: Category[];
  emotions: Emotion[];
  templates: Template[];
  utteranceDict: UtteranceDictEntry[];
}

const W = '対応表の見直し';

export function applyResponseTable(base: ResponseTableBase, table: ResponseTable, log: IssueLog): ResponseTableBase {
  // 1. 場面の例
  const categories = base.categories.map((c) => {
    const e = table.categories[c.id];
    if (!e) return c;
    for (const r of e.remove ?? []) if (!c.examples.includes(r)) log.error(W, `${c.id} の例に「${r}」がありません`);
    const kept = c.examples.filter((x) => !(e.remove ?? []).includes(x));
    return { ...c, examples: [...new Set([...kept, ...(e.add ?? [])])] };
  });
  for (const id of Object.keys(table.categories)) if (!categories.some((c) => c.id === id)) log.error(W, `場面 ${id} がありません`);
  for (const c of table.newCategories) categories.push({ ...c, emergency: false });

  // 2. 気持ちの言葉のサイン
  const emotions = base.emotions.map((e) => {
    const s = table.emotionSigns[e.id];
    if (!s) return e;
    for (const r of s.remove) if (!e.wordSigns.includes(r)) log.error(W, `${e.id} の言葉のサインに「${r}」がありません`);
    return { ...e, wordSigns: [...new Set([...e.wordSigns.filter((x) => !s.remove.includes(x)), ...s.add])] };
  });

  // 3. 言いかえ辞書
  for (const r of table.dict.remove) if (!base.utteranceDict.some((d) => d.input === r)) log.error(W, `言いかえ辞書に「${r}」がありません`);
  const utteranceDict = base.utteranceDict.filter((d) => !table.dict.remove.includes(d.input));
  const inputs = new Set(utteranceDict.map((d) => d.input));
  for (const [input, normalized, categoryId] of table.dict.add) {
    if (inputs.has(input)) {
      log.error(W, `言いかえ辞書の「${input}」は、もう一覧にあります`);
      continue;
    }
    inputs.add(input);
    utteranceDict.push({ input, normalized, categoryId, kind: '言いかえ', note: TABLE_SOURCE });
  }

  // 4. 声かけを出す条件と、文の直し
  const rules = new Map<string, TemplateRule>();
  for (const [key, rule] of Object.entries(table.templates)) {
    for (const id of key.split(',')) {
      if (rules.has(id)) log.error(W, `${id} の条件が2つあります`);
      rules.set(id, rule);
      if (!base.templates.some((t) => t.id === id)) log.error(W, `定型文 ${id} がありません`);
    }
  }
  const templates = base.templates.map((t): Template => {
    const r = rules.get(t.id);
    if (!r) return t;
    const text = r.text ?? t.text;
    return {
      ...t,
      version: r.text ? t.version + 1 : t.version,
      text,
      textPlain: r.text ? (r.textPlain ?? r.text) : t.textPlain,
      slots: parseSlots(text),
      categoryIds: [...new Set([...t.categoryIds, ...(r.addCategories ?? [])])],
      deliveryNote: r.deliveryNote ?? t.deliveryNote,
      editedFromSource: t.editedFromSource || Boolean(r.text),
      conditions: {
        ...t.conditions,
        onlyTimes: r.onlyTimes ?? t.conditions.onlyTimes,
        ...(r.words?.length ? { words: r.words } : {}),
        ...(r.notWords?.length ? { notWords: r.notWords } : {}),
      },
    };
  });

  // 5. 足す声かけ。想定発話は、場面の例を使う（言葉との合い方は words で決める）
  const examples = new Map(categories.map((c) => [c.id, c.examples]));
  for (const n of table.newTemplates) {
    if (templates.some((t) => t.id === n.id)) log.error(W, `${n.id} は、もうあります`);
    const own = (n.words ?? []).filter((x) => x !== '（無言）');
    templates.push({
      id: n.id,
      version: 1,
      text: n.text,
      textPlain: n.textPlain ?? n.text,
      slots: parseSlots(n.text),
      categoryIds: n.categories,
      type: n.type,
      emotionIds: [],
      intensity: null,
      conditions: {
        excludeTimes: [],
        onlyTimes: [],
        excludeWhen: [],
        requiresProfile: [],
        excludeProfile: [],
        ...(n.words?.length ? { words: n.words } : {}),
        ...(n.notWords?.length ? { notWords: n.notWords } : {}),
      },
      role: n.role ?? 'normal',
      hasQuestion: /[？?]/u.test(n.text),
      timeHints: templateTimeHints(n.text),
      deliveryNote: n.deliveryNote,
      // 場面がわからないときの受け止めの文は、一覧の同じ役目の文と同じ想定発話にする
      expectedUtterances:
        (n.role && base.templates.find((t) => t.role === n.role)?.expectedUtterances) ||
        pickExamples(
          n.categories.flatMap((c) => examples.get(c) ?? []),
          own,
          n.text,
        ),
      expectedUtterancesDraft: true,
      editedFromSource: false,
      sources: [TABLE_SOURCE],
      review: {},
    });
  }
  return { categories, emotions, templates, utteranceDict };
}

/** 場面の例のうち、出す条件の言葉を含むものを10個まで。3つに足りなければ、ほかの例で補う（想定発話は3つ以上：仕様5.1） */
function pickExamples(all: string[], words: string[], text: string): string[] {
  const hit = all.filter((x) => words.some((w) => x.includes(w)));
  const rest = all.filter((x) => !hit.includes(x));
  const list = [...new Set(hit.length ? [...hit, ...rest.slice(0, Math.max(0, 3 - hit.length))] : all)].slice(0, 10);
  return list.length ? list : [text];
}
