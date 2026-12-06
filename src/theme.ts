/**
 * Light or dark, and her room's picture. By the time of day unless chosen in the settings (after the owner's
 * Stitch page: light from 6:00 to 17:59). The room has four pictures: day, sunset, dusk, night.
 */
export type ThemeSetting = 'auto' | 'light' | 'dark';
export type Room = 'day' | 'sunset' | 'dusk' | 'night';
export const ROOMS: Room[] = ['day', 'sunset', 'dusk', 'night'];

/** The room at an hour: day 6-15, sunset 16-17, dusk 18, night 19-5. */
export function roomAt(hour: number): Room {
  if (hour >= 6 && hour < 16) return 'day';
  if (hour >= 16 && hour < 18) return 'sunset';
  if (hour === 18) return 'dusk';
  return 'night';
}

/** The colours for a room: light in the day and at sunset, dark at dusk and night. */
export const themeOf = (room: Room): 'light' | 'dark' => (room === 'day' || room === 'sunset' ? 'light' : 'dark');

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
