/**
 * 相談できる窓口の「電話の前の相談メモ」の文を組み立てる（P21-01）。
 * メモは画面の中だけで使う。保存も送信もしない（呼び出す側は React の状態にだけ持つ）
 */
export interface ConsultMemoText {
  header: string;
  whoPrefix: string;
  whoUnset: string;
  always: readonly string[];
  topicsHeader: string;
  freeHeader: string;
  bullet: string;
}

export interface ConsultMemoInput {
  /** 選んだ「相談する人」。未選択なら undefined */
  who?: string | undefined;
  /** 選んだ「相談したいこと」（一覧の順に並べて渡す） */
  topics: readonly string[];
  /** そのほか伝えたいこと（前後の空白は除く） */
  free: string;
}

export function buildConsultMemo(t: ConsultMemoText, input: ConsultMemoInput): string {
  const lines = [t.header, t.whoPrefix + (input.who ?? t.whoUnset), ...t.always.map((a) => t.bullet + a)];
  if (input.topics.length) lines.push('', t.topicsHeader, ...input.topics.map((p) => t.bullet + p));
  const free = input.free.trim();
  if (free) lines.push('', t.freeHeader, t.bullet + free);
  return lines.join('\n');
}
