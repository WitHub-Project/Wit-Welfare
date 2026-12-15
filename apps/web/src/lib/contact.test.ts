import { describe, expect, it } from 'vitest';
import { CONTACT_CATEGORIES, CONTACT_EMAIL, MESSAGE_MAX, contactText } from '../messages/screens/contact';
import { buildContactMail, validateContact, validateContactField, type ContactInput } from './contact';

const ok: ContactInput = { email: '', category: 'bug', message: '画面が開かないことがあります。', name: '' };
const E = contactText.errors;

describe('お問い合わせの入力チェック（P23-01）', () => {
  it('メールアドレスとお名前は任意。種別と内容だけでとおる', () => {
    expect(validateContact(ok)).toEqual([]);
  });

  it('メールアドレスは、入れたときだけ形式を確かめる', () => {
    const v = (email: string) => validateContactField('email', { ...ok, email });
    expect(v('   ')).toBe('');
    expect(v('name@example.com')).toBe('');
    expect(v('name.example.com')).toBe(E.emailAt);
    expect(v('name@example')).toBe(E.emailFormat);
    expect(v('a b@example.com')).toBe(E.emailFormat);
    expect(v(`${'a'.repeat(250)}@example.com`)).toBe(E.emailLong);
  });

  it('種別は3つ（「アカウント・ご契約について」はない）で、選ばないとエラー', () => {
    expect(CONTACT_CATEGORIES.map((c) => c.label)).toEqual(['製品・サービスについて', '不具合の報告', 'その他']);
    expect(validateContactField('category', { ...ok, category: '' })).toBe(E.categoryRequired);
  });

  it('内容は前後の空白を除いて10文字以上・上限まで（絵文字は1文字と数える）', () => {
    const v = (message: string) => validateContactField('message', { ...ok, message });
    expect(v('  123456789  ')).toBe(E.messageShort);
    expect(v('😀'.repeat(10))).toBe('');
    expect(v('あ'.repeat(MESSAGE_MAX))).toBe('');
    expect(v('あ'.repeat(MESSAGE_MAX + 1))).toBe(E.messageLong);
  });

  it('お名前は50文字まで、URL は入れられない', () => {
    const v = (name: string) => validateContactField('name', { ...ok, name });
    expect(v('あ'.repeat(50))).toBe('');
    expect(v('あ'.repeat(51))).toBe(E.nameLong);
    expect(v('www.example.com')).toBe(E.nameUrl);
  });

  it('エラーは画面の並び順で返す', () => {
    expect(validateContact({ email: 'x', category: '', message: '', name: 'https://x' }).map((e) => e.field)).toEqual([
      'email',
      'category',
      'message',
      'name',
    ]);
  });
});

describe('メールアプリに渡す文面（P23-01）', () => {
  it('宛先は Issue #10 の指定のアドレスで、入力した値を差し込むだけ', () => {
    const mail = buildContactMail({ email: ' me@example.com ', category: 'service', message: ' 一行目\r\n二行目 ', name: ' 山田 ' });
    expect(mail.to).toBe('withub.pro@gmail.com');
    expect(mail.to).toBe(CONTACT_EMAIL);
    expect(mail.subject).toBe('【寄り添いノート】お問い合わせ（製品・サービスについて）');
    expect(mail.body.split('\n')).toEqual([
      '【お問い合わせ種別】製品・サービスについて',
      '【お名前】山田',
      '【ご返信先】me@example.com',
      '',
      '【お問い合わせ内容】',
      '一行目',
      '二行目',
      '',
      '―― 寄り添いノート（https://withub-project.github.io/kaigo-test/）のお問い合わせフォームから作成',
    ]);
  });

  it('未入力のお名前・メールアドレスは（未入力）と書く', () => {
    const mail = buildContactMail(ok);
    expect(mail.body).toContain('【お名前】（未入力）');
    expect(mail.body).toContain('【ご返信先】（未入力：送信に使ったメールアドレス）');
  });

  it('mailto は件名と本文をエンコードし、改行を %0D%0A にする（ほかの宛先や項目を足せない）', () => {
    const mail = buildContactMail({ ...ok, message: '1行目&cc=evil@example.com\n2行目?bcc=x' });
    expect(mail.href.startsWith('mailto:withub.pro@gmail.com?subject=')).toBe(true);
    const url = new URL(mail.href);
    expect([...url.searchParams.keys()]).toEqual(['subject', 'body']);
    expect(url.searchParams.get('subject')).toBe(mail.subject);
    expect(url.searchParams.get('body')).toBe(mail.body.replace(/\n/gu, '\r\n'));
    expect(mail.href).toContain('%0D%0A');
  });
});
