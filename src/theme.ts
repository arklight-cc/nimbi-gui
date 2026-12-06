/** Light or dark: set in the settings, or by the time of day (light from 6:00 to 17:59). */
export type ThemeSetting = 'auto' | 'light' | 'dark';

export function themeAt(setting: ThemeSetting, hour: number): 'light' | 'dark' {
  if (setting !== 'auto') return setting;
  return hour >= 6 && hour < 18 ? 'light' : 'dark';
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
