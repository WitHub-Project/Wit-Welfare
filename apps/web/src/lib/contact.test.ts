import { describe, expect, it, vi } from 'vitest';
import { CONTACT_ENDPOINT, CONTACT_TOPICS, MESSAGE_MAX, contactText } from '../messages/screens/contact';
import { buildContactBody, sendContact, validateContact, validateContactField, type ContactInput } from './contact';

const ok: ContactInput = { name: '山田', email: 'me@example.com', topic: 'プロダクトの不具合・機能要望', message: '画面が開かないことがあります。' };
const E = contactText.errors;

describe('お問い合わせの入力チェック（P31-01。ホームページのフォームに合わせる）', () => {
  it('お名前・メールアドレス・内容が入っていればとおる', () => {
    expect(validateContact(ok)).toEqual([]);
  });

  it('お名前は必須で80文字まで', () => {
    const v = (name: string) => validateContactField('name', { ...ok, name });
    expect(v('  ')).toBe(E.nameRequired);
    expect(v('あ'.repeat(80))).toBe('');
    expect(v('あ'.repeat(81))).toBe(E.nameLong);
  });

  it('メールアドレスは必須で、形式を確かめる', () => {
    const v = (email: string) => validateContactField('email', { ...ok, email });
    expect(v('   ')).toBe(E.emailRequired);
    expect(v('name@example.com')).toBe('');
    expect(v('name.example.com')).toBe(E.emailAt);
    expect(v('name@example')).toBe(E.emailFormat);
    expect(v('a b@example.com')).toBe(E.emailFormat);
    expect(v(`${'a'.repeat(190)}@example.com`)).toBe(E.emailLong);
  });

  it('種別はホームページと同じ3つ', () => {
    expect([...CONTACT_TOPICS]).toEqual(['プロダクトの不具合・機能要望', '記事について', 'その他のお問い合わせ']);
  });

  it('内容は必須で、前後の空白を除いて上限まで（絵文字は1文字と数える）', () => {
    const v = (message: string) => validateContactField('message', { ...ok, message });
    expect(v('  \n ')).toBe(E.messageRequired);
    expect(v('あ')).toBe('');
    expect(v('😀'.repeat(MESSAGE_MAX))).toBe('');
    expect(v('あ'.repeat(MESSAGE_MAX + 1))).toBe(E.messageLong);
  });

  it('エラーは画面の並び順で返す', () => {
    expect(validateContact({ ...ok, name: '', email: 'x', message: '' }).map((e) => e.field)).toEqual(['name', 'email', 'message']);
  });

  it('「個別のご相談」の注意書きに投資判断・税務は入れない', () => {
    expect(contactText.notes.consult).toBe('医療・介護に関する個別のご相談にはお答えできません。');
  });
});

describe('受付先へ送る本文（P31-01）', () => {
  it('項目名はホームページと同じ。種別の頭に「寄り添いノート：」を付け、前後の空白を除く', () => {
    const body = buildContactBody({ name: ' 山田 ', email: ' me@example.com ', topic: '記事について', message: ' 一行目\r\n二行目 ' });
    expect([...body.keys()]).toEqual(['name', 'email', 'topic', 'message', '_gotcha']);
    expect(body.get('name')).toBe('山田');
    expect(body.get('email')).toBe('me@example.com');
    expect(body.get('topic')).toBe('寄り添いノート：記事について');
    expect(body.get('message')).toBe('一行目\n二行目');
    expect(body.get('_gotcha')).toBe('');
  });

  it('受付先が ok: true を返したときだけ成功にする', async () => {
    const reply = (status: number, json: unknown) => vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(json), { status }));
    const success = reply(200, { ok: true });
    expect(await sendContact(buildContactBody(ok), success)).toBe(true);
    const [url, init] = success.mock.calls[0]!;
    expect(url).toBe(CONTACT_ENDPOINT);
    expect(init?.method).toBe('POST');
    expect(init?.credentials).toBe('omit');
    // プリフライトを起こさないよう、独自のヘッダーは付けない
    expect(init?.headers).toBeUndefined();
    expect(await sendContact(buildContactBody(ok), reply(200, { ok: false, error: 'server_error' }))).toBe(false);
    expect(await sendContact(buildContactBody(ok), reply(500, { ok: true }))).toBe(false);
    expect(await sendContact(buildContactBody(ok), vi.fn<typeof fetch>().mockRejectedValue(new TypeError('offline')))).toBe(false);
  });
});
