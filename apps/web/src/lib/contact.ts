/**
 * お問い合わせフォームの入力チェックと送信（P31-01・ADR-0020。前の版は mailto：P23-01・ADR-0016）。
 * 項目と上限は Wit-Hub のホームページのフォームと受付先（Google Apps Script）に合わせた。
 * 入力は React の状態にだけ持ち、端末には保存しない。送るのは利用者が「送信する」を押したときだけ
 */
import {
  CONTACT_ENDPOINT,
  CONTACT_TOPICS,
  CONTACT_TOPIC_PREFIX,
  EMAIL_MAX,
  MESSAGE_MAX,
  NAME_MAX,
  contactText,
  type ContactTopic,
} from '../messages/screens/contact';

export type ContactField = 'name' | 'email' | 'message';

export interface ContactInput {
  name: string;
  email: string;
  topic: ContactTopic;
  message: string;
}

export interface ContactError {
  field: ContactField;
  message: string;
}

const EMAIL_RE =
  /^[^\s@"<>()[\]\\,;:]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/u;
const LINEBREAK_RE = /[\r\n]/u;

/** 文字数（サロゲートペアを1文字と数える） */
export function charLength(s: string): number {
  return [...s].length;
}

/** 改行を \n にそろえ、前後の空白を除いた本文（受付先のスクリプトと同じ） */
export function normalizeMessage(s: string): string {
  return s.replace(/\r\n?/gu, '\n').trim();
}

const E = contactText.errors;

export function validateContactField(field: ContactField, input: ContactInput): string {
  switch (field) {
    case 'name': {
      const v = input.name.trim();
      if (!v) return E.nameRequired;
      return charLength(v) > NAME_MAX || LINEBREAK_RE.test(v) ? E.nameLong : '';
    }
    case 'email': {
      const v = input.email.trim();
      if (!v) return E.emailRequired;
      if (LINEBREAK_RE.test(v)) return E.emailFormat;
      if (!v.includes('@')) return E.emailAt;
      if (v.length > EMAIL_MAX) return E.emailLong;
      return EMAIL_RE.test(v) ? '' : E.emailFormat;
    }
    case 'message': {
      const v = normalizeMessage(input.message);
      if (!v) return E.messageRequired;
      return charLength(v) > MESSAGE_MAX ? E.messageLong : '';
    }
  }
}

/** 画面の並び順 */
export const CONTACT_FIELDS: readonly ContactField[] = ['name', 'email', 'message'];

/** 画面の並び順で、すべての項目のエラーを返す */
export function validateContact(input: ContactInput): ContactError[] {
  return CONTACT_FIELDS.map((field) => ({ field, message: validateContactField(field, input) })).filter((e) => e.message);
}

/**
 * 受付先に送る本文（application/x-www-form-urlencoded）。項目名はホームページのフォームと同じ。
 * 種別には頭の語を付け、スプレッドシートでホームページからのお問い合わせと見分けられるようにする。
 * honeypot は人には見えない欄の値（ボットが埋めると、受付先は記録せずに成功を返す）
 */
export function buildContactBody(input: ContactInput, honeypot = ''): URLSearchParams {
  const topic = CONTACT_TOPICS.includes(input.topic) ? input.topic : CONTACT_TOPICS[CONTACT_TOPICS.length - 1];
  return new URLSearchParams({
    name: input.name.trim(),
    email: input.email.trim(),
    topic: CONTACT_TOPIC_PREFIX + topic,
    message: normalizeMessage(input.message),
    _gotcha: honeypot,
  });
}

/**
 * 受付先へ送る。Apps Script はプリフライト（OPTIONS）に応えられないので、独自のヘッダーを付けずに送る。
 * 失敗しても HTTP 200 が返ることがあるため、応答の ok が true のときだけ成功とする
 */
export async function sendContact(body: URLSearchParams, fetcher: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await fetcher(CONTACT_ENDPOINT, { method: 'POST', body, credentials: 'omit', referrerPolicy: 'no-referrer' });
    const data = (await res.json().catch(() => null)) as { ok?: unknown } | null;
    return res.ok && data?.ok === true;
  } catch {
    return false;
  }
}
