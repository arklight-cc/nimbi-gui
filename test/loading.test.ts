import { describe, expect, it } from 'vitest';
import { loadTarget } from '../src/loading.ts';

describe('the loading bar', () => {
  it('a little before the core says how many modules, then their share up to 95%, all once connected', () => {
    expect(loadTarget(null, false)).toBe(6);
    expect(loadTarget({ done: 0, total: 0 }, false)).toBe(6);
    expect(loadTarget({ done: 11, total: 22 }, false)).toBeCloseTo(50.5);
    expect(loadTarget({ done: 22, total: 22 }, false)).toBe(95);
    expect(loadTarget({ done: 3, total: 22 }, true)).toBe(100);
  });
});
