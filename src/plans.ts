/** Her promises for the plans panel: what `plans --json` prints, grouped by day. */
export type PlanRow = { at: number; dayOnly: boolean; what: string; with: string; name: string };

export function parsePlans(lines: string[]): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const l of lines) {
    try {
      const r = JSON.parse(l) as Partial<PlanRow>;
      if (typeof r.at === 'number' && typeof r.what === 'string')
        rows.push({ at: r.at, dayOnly: !!r.dayOnly, what: r.what, with: String(r.with ?? ''), name: String(r.name ?? '') });
    } catch {
      // not a plan line
    }
  }
  return rows.sort((a, b) => a.at - b.at);
}

/** Rows by local day, soonest first: [YYYY-MM-DD, rows]. */
export function byDay(rows: PlanRow[]): [string, PlanRow[]][] {
  const days = new Map<string, PlanRow[]>();
  for (const r of rows) {
    const key = dayKey(new Date(r.at));
    days.set(key, [...(days.get(key) ?? []), r]);
  }
  return [...days];
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** What the plan command takes: the day, and the time when there is one. */
export function planWhen(day: string, time: string): string {
  return time ? `${day}T${time}` : day;
}

/** One word for a command line, whatever it holds (quotes, backslashes, a leading dash after --). */
export function quoteArg(text: string): string {
  return `"${text.replace(/[\\"]/g, (c) => `\\${c}`)}"`;
}
