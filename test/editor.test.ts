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
