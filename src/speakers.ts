/** The voices she can speak with (nimbi-tts's `speaker --json`), as the voice panel shows them. */
export type SpeakerRow = {
  id: string;
  engine: string;
  installed: boolean;
  /** Bytes still to download. */
  missing: number;
  now: boolean;
  busy?: 'waiting' | 'download' | 'install';
  percent?: number;
};

/** The rows, or null when the core has no such command (no speech module). */
export function parseSpeakers(r: { code: number; lines: string[] }): SpeakerRow[] | null {
  if (r.code !== 0) return null;
  try {
    const rows = JSON.parse(r.lines[0] ?? '') as SpeakerRow[];
    return Array.isArray(rows) ? rows : null;
  } catch {
    return null;
  }
}

export type SpeakerWords = { speakerReady: string; speakerSize: string; speakerWaiting: string; speakerGetting: string; speakerInstalling: string };

export const sizeOf = (bytes: number): string => (bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.ceil(bytes / 1e6))} MB`);

/** What the line under a voice's name says. */
export function speakerState(r: SpeakerRow, w: SpeakerWords): string {
  if (r.busy === 'waiting') return w.speakerWaiting;
  if (r.busy === 'download') return w.speakerGetting.replace('{percent}', String(r.percent ?? 0));
  if (r.busy === 'install') return w.speakerInstalling;
  return r.installed ? w.speakerReady : w.speakerSize.replace('{size}', sizeOf(r.missing));
}
