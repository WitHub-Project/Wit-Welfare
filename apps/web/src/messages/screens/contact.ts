/**
 * src/features/Contact.tsx の文言（P31-01。前の版：P23-01・ADR-0016）。
 * Wit-Hub のホームページのお問い合わせフォームを元にした。入力は同じ受付先（Google Apps Script のウェブアプリ）へ送り、
 * 運営者の Google スプレッドシートに記録する（ADR-0020）。注意書きの「個別のご相談」からは「投資判断・税務」を除いた（ユーザーの指定）
 */
import { CONTACT_EMAIL } from './siteInfo';

export { CONTACT_EMAIL };

/**
 * 受付先（ホームページの src/config/site.ts の contactFormEndpoint と同じ）。
 * 変えるときは vite.config.ts の CSP（connect-src）と、プライバシーポリシー・外部送信のページも合わせて直す
 */
export const CONTACT_ENDPOINT =
  'https://script.google.com/macros/s/AKfycbwhW6xZYQW321OyLf9C1d32zXPYVwQIzdk0I5Ts4LWzPnurrSius_1HOc4l9sHMqxgr/exec';

/** 受付先と、その返事が来るオリジン（Apps Script は POST のあと script.googleusercontent.com へ転送する）。CSP の connect-src に足す */
export const CONTACT_ORIGINS = ['https://script.google.com', 'https://script.googleusercontent.com'] as const;

/** スプレッドシートの「種別」の列で、ホームページからのお問い合わせと見分けるための頭の語 */
export const CONTACT_TOPIC_PREFIX = '寄り添いノート：';

/** お問い合わせ種別（ホームページと同じ3つ。最初のものを選んだ状態で始める） */
export const CONTACT_TOPICS = ['プロダクトの不具合・機能要望', '記事について', 'その他のお問い合わせ'] as const;

export type ContactTopic = (typeof CONTACT_TOPICS)[number];

/** 各項目の最大文字数（ホームページのフォームと受付先のスクリプトに合わせる） */
export const NAME_MAX = 80;
export const EMAIL_MAX = 200;
export const MESSAGE_MAX = 4000;

export const contactText = {
  heading: 'お問い合わせフォーム',
  lead: 'プロダクトの不具合報告・機能要望、記事内容に関するご連絡（誤りのご指摘など）、その他のお問い合わせは、以下のフォームよりお送りください。',
  notes: {
    reply: '内容を確認のうえ、必要に応じてご入力のメールアドレスへご返信します。返信までお時間をいただく場合があります。',
    consult: '医療・介護に関する個別のご相談にはお答えできません。',
    privacy: { before: 'ご入力いただいた情報は', label: 'プライバシーポリシー', after: 'に従って取り扱います。' },
  },
  reqNote: 'は入力が必要な項目です。',
  req: '必須',
  name: { label: 'お名前（ニックネーム可）', placeholder: '例：山田 太郎' },
  email: { label: 'メールアドレス', placeholder: 'example@domain.com' },
  topic: { label: 'お問い合わせ種別' },
  message: {
    label: '内容',
    hint: '患者さんの呼び名・発言・記録など、個人の情報は書かないでください',
    placeholder: 'お問い合わせ内容をご記入ください',
    rest: '残り {n} 文字',
    over: '{n} 文字オーバーしています',
  },
  honeypot: 'この欄は空のままにしてください',
  submit: '送信する',
  sending: '送信しています…',
  errorTitle: '入力内容をご確認ください',
  errors: {
    nameRequired: 'お名前を入力してください',
    nameLong: `お名前は${NAME_MAX}文字以内で入力してください`,
    emailRequired: 'メールアドレスを入力してください',
    emailAt: 'メールアドレスに @ が含まれていません',
    emailFormat: 'メールアドレスの形式が正しくありません（例：name@example.com）',
    emailLong: `メールアドレスは${EMAIL_MAX}文字以内で入力してください`,
    messageRequired: '内容を入力してください',
    messageLong: `内容は${MESSAGE_MAX.toLocaleString('ja-JP')}文字以内で入力してください`,
  },
  sent: 'お問い合わせを受け付けました。内容を確認のうえ、必要に応じてご連絡いたします。',
  failed: '送信に失敗しました。時間をおいて再度お試しください。',
} as const;
