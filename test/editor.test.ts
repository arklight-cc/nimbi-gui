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

describe('saving', () => {
  it('writes the .env only when it was read and something in it changed', async () => {
    const { envChanged } = await import('../src/editor.ts');
    const was = [{ key: 'A', value: '1' }, { key: 'B', value: '2' }];
    expect(envChanged(null, [])).toBe(false); // not read (yet, or it failed): never written over
    expect(envChanged(was, structuredClone(was))).toBe(false);
    expect(envChanged(was, [{ key: 'A', value: '1' }, { key: 'B', value: '3' }])).toBe(true);
    expect(envChanged(was, [was[0]!])).toBe(true);
  });
  it('keeps a long id as text (a number would round it)', async () => {
    const { typed } = await import('../src/editor.ts');
    expect(typed('1180000000000000123')).toBe('1180000000000000123');
    expect(typed('123')).toBe(123);
  });
  it('looking at the models tab is no change to local.toml', async () => {
    const { llmOf, withoutEmptyLlm } = await import('../src/models.ts');
    const { diffFrom, merge } = await import('../src/editor.ts');
    const base = { talk: { a: 1 } };
    const draft = merge(base, {});
    llmOf(draft);
    expect(withoutEmptyLlm(diffFrom(draft, base))).toEqual({});
    llmOf(draft).jobs.talk = 'main';
    expect(withoutEmptyLlm(diffFrom(draft, base))).toEqual({ llm: { jobs: { talk: 'main' } } });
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
