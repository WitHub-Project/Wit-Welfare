/**
 * src/features/Contact.tsx の文言（P23-01・Issue #10「修正11」）。
 * 添付の contact-form（Express のサーバー版）の画面を元にした。GitHub Pages にはサーバーがないため、
 * 入力をアプリから送らず、利用者のメールアプリに宛先・件名・本文を入れて渡す（ADR-0016）
 */
import { CONTACT_EMAIL, SITE_NAME, SITE_URL } from './siteInfo';

export { CONTACT_EMAIL };

/** お問い合わせ種別（添付の「アカウント・ご契約について」は Issue #10 で削除） */
export const CONTACT_CATEGORIES = [
  { value: 'service', label: '製品・サービスについて' },
  { value: 'bug', label: '不具合の報告' },
  { value: 'other', label: 'その他' },
] as const;

export type ContactCategory = (typeof CONTACT_CATEGORIES)[number]['value'];

/** お問い合わせ内容の文字数（メールアプリに渡す URL が長くなりすぎないよう、添付の 3,000 文字より短くする） */
export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 2000;
export const NAME_MAX = 50;
export const EMAIL_MAX = 254;

export const contactText = {
  heading: 'お問い合わせフォーム',
  lead: '2項目の入力で、メールの文面ができます。',
  reqNote: 'は入力が必要な項目です。',
  req: '必須',
  opt: '任意',
  howItWorks:
    '「メールの文面を作る」を押すと、お使いのメールアプリに宛先・件名・本文が入ります。内容を確かめて、メールアプリから送信してください。入力した内容は、このアプリには保存せず、このアプリから送信もしません。',
  email: {
    label: 'メールアドレス',
    hint: 'ご返信先として本文に書き添えます。空欄のときは、送信に使ったメールアドレスにご返信します',
  },
  category: { legend: 'お問い合わせ種別' },
  message: {
    label: 'お問い合わせ内容',
    hint: `${MESSAGE_MIN}〜${MESSAGE_MAX.toLocaleString('ja-JP')}文字。患者さんの呼び名・発言・記録など、個人の情報は書かないでください`,
    rest: '残り {n} 文字',
    over: '{n} 文字オーバーしています',
  },
  name: { label: 'お名前', hint: 'ご返信の宛名に使います' },
  privacy: { before: 'お問い合わせの情報の扱いは', label: 'プライバシーポリシー', after: 'をご覧ください。' },
  submit: 'メールの文面を作る',
  errorTitle: '入力内容をご確認ください',
  errors: {
    emailAt: 'メールアドレスに @ が含まれていません',
    emailFormat: 'メールアドレスの形式が正しくありません（例：name@example.com）',
    emailLong: `メールアドレスは${EMAIL_MAX}文字以内で入力してください`,
    categoryRequired: 'お問い合わせ種別を選んでください',
    messageShort: `お問い合わせ内容を${MESSAGE_MIN}文字以上で入力してください`,
    messageLong: `お問い合わせ内容は${MESSAGE_MAX.toLocaleString('ja-JP')}文字以内で入力してください`,
    nameLong: `お名前は${NAME_MAX}文字以内で入力してください`,
    nameUrl: 'お名前にURLは入力できません',
  },
  ready: {
    heading: 'メールアプリで送信してください',
    body: '下のボタンを押すと、お使いのメールアプリが開き、宛先・件名・本文が入ります。内容を確かめて送信してください。送信が終わるまで、お問い合わせは届きません。',
    open: 'メールアプリで送る',
    fallbackHeading: 'メールアプリが開かないとき',
    fallbackBody:
      'メールアプリが開かないときや、本文が途中で切れるときは、次の宛先に、件名と本文をコピーして送ってください。返信は数日かかることがあります。',
    toLabel: '宛先',
    subjectLabel: '件名',
    bodyLabel: '本文',
    copyTo: '宛先をコピー',
    copySubject: '件名をコピー',
    copyBody: '本文をコピー',
    copied: 'コピーしました',
    copyFailed: 'コピーできませんでした。文字を長押し（または選択）してコピーしてください',
    edit: '入力を直す',
  },
  /** メールの件名と本文（入力した値を差し込むだけで、文は作らない） */
  mail: {
    subject: `【${SITE_NAME}】お問い合わせ（{category}）`,
    category: '【お問い合わせ種別】',
    name: '【お名前】',
    replyTo: '【ご返信先】',
    message: '【お問い合わせ内容】',
    unset: '（未入力）',
    replyToUnset: '（未入力：送信に使ったメールアドレス）',
    footer: `―― ${SITE_NAME}（${SITE_URL}）のお問い合わせフォームから作成`,
  },
} as const;
