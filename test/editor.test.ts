import { describe, expect, it } from 'vitest';
import { isLong, summary } from '../src/editor.ts';

describe('the persona editor', () => {
  it('uses a text box for long or many-line text', () => {
    expect(isLong('short')).toBe(false);
    expect(isLong('a\nb')).toBe(true);
    expect(isLong('x'.repeat(31))).toBe(true);
  });
  it('sums up a folded value', () => {
    expect(summary([1, 2, 3])).toBe('3');
    expect(summary({ a: 1 })).toBe('1');
    expect(summary('x'.repeat(50))).toBe(`${'x'.repeat(40)}…`);
    expect(summary(0.5)).toBe('0.5');
  });
});

describe('the config editor', () => {
  it('shows default and local merged, and saves only what differs from the default', async () => {
    const { merge, diffFrom, typed } = await import('../src/editor.ts');
    const base = { talk: { historyChars: 1000, keep: true }, packages: ['a', 'b'], kernel: { name: 'x' } };
    const local = { talk: { historyChars: 900 }, llm: { active: 'm' } };
    const m = merge(base, local);
    expect(m).toEqual({ talk: { historyChars: 900, keep: true }, packages: ['a', 'b'], kernel: { name: 'x' }, llm: { active: 'm' } });
    expect(base.talk.historyChars).toBe(1000);
    expect(diffFrom(m, base)).toEqual(local);
    // put back to the default: gone from local; a list is replaced whole
    (m.talk as { historyChars: number }).historyChars = 1000;
    m.packages = ['a'];
    expect(diffFrom(m, base)).toEqual({ packages: ['a'], llm: { active: 'm' } });
    expect([typed('true'), typed('12'), typed('{}'), typed('[]'), typed('ja'), typed('')]).toEqual([true, 12, {}, [], 'ja', '']);
  });
});
