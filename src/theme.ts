/**
 * Light or dark, and her room's picture. By the time of day unless chosen in the settings (after the owner's
 * Stitch page). The room has four pictures: morning, day, evening, night.
 */
export type ThemeSetting = 'auto' | 'light' | 'dark';
export type Room = 'morning' | 'day' | 'evening' | 'night';
export const ROOMS: Room[] = ['morning', 'day', 'evening', 'night'];

/** The room at an hour: morning 5-8, day 9-15, evening 16-18, night 19-4. */
export function roomAt(hour: number): Room {
  if (hour >= 5 && hour < 9) return 'morning';
  if (hour >= 9 && hour < 16) return 'day';
  if (hour >= 16 && hour < 19) return 'evening';
  return 'night';
}

/** The colours for a room: light in the morning and day, dark in the evening and at night. */
export const themeOf = (room: Room): 'light' | 'dark' => (room === 'evening' || room === 'night' ? 'dark' : 'light');

/** The room shown: a chosen theme keeps its own (light: day, dark: night); auto goes by the hour. */
export function roomFor(setting: ThemeSetting, hour: number): Room {
  if (setting === 'light') return 'day';
  if (setting === 'dark') return 'night';
  return roomAt(hour);
}

export function themeAt(setting: ThemeSetting, hour: number): 'light' | 'dark' {
  return themeOf(roomFor(setting, hour));
}

export function readSetting(v: string | null): ThemeSetting {
  return v === 'light' || v === 'dark' ? v : 'auto';
}

/** 00:00 from seconds. */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const mm = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
