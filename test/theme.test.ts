import { describe, expect, it } from 'vitest';
import { clock, readSetting, roomAt, roomFor, themeAt } from '../src/theme.ts';

describe('theme', () => {
  it('follows the time of day when set to auto', () => {
    expect(themeAt('auto', 4)).toBe('dark');
    expect(themeAt('auto', 5)).toBe('light');
    expect(themeAt('auto', 15)).toBe('light');
    expect(themeAt('auto', 16)).toBe('dark');
    expect(themeAt('auto', 19)).toBe('dark');
  });
  it('shows the room of the hour', () => {
    expect(roomAt(5)).toBe('morning');
    expect(roomAt(8)).toBe('morning');
    expect(roomAt(9)).toBe('day');
    expect(roomAt(16)).toBe('evening');
    expect(roomAt(18)).toBe('evening');
    expect(roomAt(19)).toBe('night');
    expect(roomAt(0)).toBe('night');
    expect(roomFor('light', 22)).toBe('day');
    expect(roomFor('dark', 10)).toBe('night');
  });
  it('keeps a chosen one at any hour', () => {
    expect(themeAt('light', 23)).toBe('light');
    expect(themeAt('dark', 12)).toBe('dark');
  });
  it('reads an unknown setting as auto', () => {
    expect(readSetting(null)).toBe('auto');
    expect(readSetting('purple')).toBe('auto');
    expect(readSetting('dark')).toBe('dark');
  });
  it('shows the call time', () => {
    expect(clock(0)).toBe('00:00');
    expect(clock(75)).toBe('01:15');
    expect(clock(3725)).toBe('1:02:05');
  });
});
