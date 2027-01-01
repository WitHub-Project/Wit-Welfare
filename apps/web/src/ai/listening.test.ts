import { describe, expect, it } from 'vitest';
import { within } from './listening';

describe('within（ADR-0032）', () => {
  it('返事のない音の入口は、上限で失敗にする', async () => {
    await expect(within(new Promise(() => undefined), 10)).rejects.toThrow('音の入口が動きません');
  });
  it('間に合えば、そのまま返す', async () => {
    await expect(within(Promise.resolve(1), 10)).resolves.toBe(1);
  });
});
