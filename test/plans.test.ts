import { describe, expect, it } from 'vitest';
import { byDay, parsePlans, planWhen, quoteArg } from '../src/plans.ts';

describe('plans', () => {
  it('reads the JSON lines, skips others, soonest first', () => {
    const a = new Date(2026, 11, 24, 12).getTime();
    const b = new Date(2026, 11, 20, 19, 30).getTime();
    const rows = parsePlans([
      JSON.stringify({ at: a, dayOnly: true, what: 'ケーキ', with: 'owner', name: 'あなた' }),
      'no promises',
      JSON.stringify({ at: b, dayOnly: false, what: '映画', with: 'owner', name: '' }),
    ]);
    expect(rows.map((r) => r.what)).toEqual(['映画', 'ケーキ']);
    expect(byDay(rows).map(([d]) => d)).toEqual(['2026-12-20', '2026-12-24']);
  });
  it('writes the day and time for the plan command', () => {
    expect(planWhen('2026-12-24', '')).toBe('2026-12-24');
    expect(planWhen('2026-12-24', '07:05')).toBe('2026-12-24T07:05');
  });
  it('quotes a text as one word', () => {
    expect(quoteArg(`it's "fine" \\ ok`)).toBe(`"it's \\"fine\\" \\\\ ok"`);
  });
});
