/**
 * お問い合わせフォームの入力チェックと、メールアプリに渡す mailto の組み立て（P23-01・ADR-0016）。
 * 規則は添付の contact-form（validate.js）に合わせ、メールアドレスを任意にした。
 * 入力は React の状態にだけ持ち、保存も送信もしない（送るのは利用者のメールアプリ）
 */
import {
  CONTACT_CATEGORIES,
  CONTACT_EMAIL,
  EMAIL_MAX,
  MESSAGE_MAX,
  MESSAGE_MIN,
  NAME_MAX,
  contactText,
  type ContactCategory,
} from '../messages/screens/contact';

export type ContactField = 'email' | 'category' | 'message' | 'name';

export interface ContactInput {
  email: string;
  category: ContactCategory | '';
  message: string;
  name: string;
}

export interface ContactError {
  field: ContactField;
  message: string;
}

const EMAIL_RE =
  /^[^\s@"<>()[\]\\,;:]+@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/u;
const URL_RE = /(https?:\/\/|www\.)/iu;
const LINEBREAK_RE = /[\r\n]/u;

/** 文字数（サロゲートペアを1文字と数える） */
export function charLength(s: string): number {
  return [...s].length;
}

/** 改行を \n にそろえ、前後の空白を除いた本文 */
export function normalizeMessage(s: string): string {
  return s.replace(/\r\n?/gu, '\n').trim();
}

const E = contactText.errors;

export function validateContactField(field: ContactField, input: ContactInput): string {
  switch (field) {
    case 'email': {
      const v = input.email.trim();
      if (!v) return ''; // 任意（Issue #10）
      if (LINEBREAK_RE.test(v)) return E.emailFormat;
      if (!v.includes('@')) return E.emailAt;
      if (v.length > EMAIL_MAX) return E.emailLong;
      return EMAIL_RE.test(v) ? '' : E.emailFormat;
    }
    case 'category':
      return CONTACT_CATEGORIES.some((c) => c.value === input.category) ? '' : E.categoryRequired;
    case 'message': {
      const n = charLength(normalizeMessage(input.message));
      if (n < MESSAGE_MIN) return E.messageShort;
      return n > MESSAGE_MAX ? E.messageLong : '';
    }
    case 'name': {
      const v = input.name.trim();
      if (!v) return '';
      if (charLength(v) > NAME_MAX || LINEBREAK_RE.test(v)) return E.nameLong;
      return URL_RE.test(v) ? E.nameUrl : '';
    }
  }
}

export const CONTACT_FIELDS: readonly ContactField[] = ['email', 'category', 'message', 'name'];

/** 画面の並び順で、すべての項目のエラーを返す */
export function validateContact(input: ContactInput): ContactError[] {
  return CONTACT_FIELDS.map((field) => ({ field, message: validateContactField(field, input) })).filter((e) => e.message);
}

export interface ContactMail {
  to: string;
  subject: string;
  body: string;
  href: string;
}

/** メールの件名と本文を、入力した値の差し込みだけで作る。入力チェックを通ったあとに呼ぶ */
export function buildContactMail(input: ContactInput): ContactMail {
  const M = contactText.mail;
  const category = CONTACT_CATEGORIES.find((c) => c.value === input.category)?.label ?? M.unset;
  const name = input.name.trim();
  const email = input.email.trim();
  const subject = M.subject.replace('{category}', category);
  const body = [
    M.category + category,
    M.name + (name || M.unset),
    M.replyTo + (email || M.replyToUnset),
    '',
    M.message,
    normalizeMessage(input.message),
    '',
    M.footer,
  ].join('\n');
  // RFC 6068：本文の改行は %0D%0A にする
  const href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body.replace(/\n/gu, '\r\n'))}`;
  return { to: CONTACT_EMAIL, subject, body, href };
}
