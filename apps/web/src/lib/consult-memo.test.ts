import { describe, expect, it } from 'vitest';
import { naviText } from '../messages/screens/navi';
import { buildConsultMemo } from './consult-memo';

const t = naviText.consult.memo;

describe('buildConsultMemo（P21-01）', () => {
  it('何も選んでいないときは、いつも伝えることだけを出す', () => {
    expect(buildConsultMemo(t, { topics: [], free: '' })).toBe(
      [
        '【電話で伝えること】',
        '・相談する人：（本人／家族など）',
        '・ご本人の名前と年齢',
        '・ご本人の住所（町名・丁目まで）',
        '・いま困っていること（いつから・どんなときに）',
      ].join('\n'),
    );
  });

  it('相談する人・相談したいこと・そのほかを足す（空白だけのそのほかは出さない）', () => {
    const memo = buildConsultMemo(t, { who: '家族', topics: ['施設を探したい', 'お金や手続きのことが心配'], free: '  夜に何度も起きる \n' });
    expect(memo.split('\n')).toEqual([
      '【電話で伝えること】',
      '・相談する人：家族',
      '・ご本人の名前と年齢',
      '・ご本人の住所（町名・丁目まで）',
      '・いま困っていること（いつから・どんなときに）',
      '',
      '【相談したいこと】',
      '・施設を探したい',
      '・お金や手続きのことが心配',
      '',
      '【そのほか】',
      '・夜に何度も起きる',
    ]);
    expect(buildConsultMemo(t, { topics: [], free: '   ' })).not.toContain('【そのほか】');
  });
});

describe('お役立ちナビの記事（P21-01）', () => {
  it('項目の ID は重ならず、広告の枠のほかはすべて記事がある', () => {
    const ids = naviText.items.map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const item of naviText.items) {
      if ('affiliate' in item && item.affiliate) continue;
      expect(item.body.length, item.id).toBeGreaterThan(0);
      for (const s of item.body) {
        expect(Boolean(s.heading || s.paras?.length || s.points?.length), item.id).toBe(true);
      }
    }
  });

  it('外部のリンクは https だけ', () => {
    expect(naviText.consult.searchUrl.startsWith('https://')).toBe(true);
  });
});
