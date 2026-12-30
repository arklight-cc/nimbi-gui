import { describe, expect, it } from 'vitest';
import { parseSpeakers, speakerState, type SpeakerRow } from '../src/speakers.ts';

const w = { speakerReady: 'ready', speakerSize: '{size} to get', speakerWaiting: 'waiting', speakerGetting: 'getting {percent}%', speakerInstalling: 'installing' };
const row = (o: Partial<SpeakerRow>): SpeakerRow => ({ id: 'a', engine: 'e', installed: false, missing: 0, now: false, ...o });

describe('the speaking voices', () => {
  it('reads the list; a core without the command has none', () => {
    expect(parseSpeakers({ code: 0, lines: [JSON.stringify([row({})])] })).toHaveLength(1);
    expect(parseSpeakers({ code: 127, lines: ['speaker: command not found'] })).toBeNull();
    expect(parseSpeakers({ code: 0, lines: ['what'] })).toBeNull();
  });

  it('says how each stands', () => {
    expect(speakerState(row({ missing: 1_215_863_200 }), w)).toBe('1.2 GB to get');
    expect(speakerState(row({ missing: 16_400_000 }), w)).toBe('17 MB to get');
    expect(speakerState(row({ busy: 'waiting' }), w)).toBe('waiting');
    expect(speakerState(row({ busy: 'download', percent: 40 }), w)).toBe('getting 40%');
    expect(speakerState(row({ busy: 'install', percent: 100 }), w)).toBe('installing');
    expect(speakerState(row({ installed: true }), w)).toBe('ready');
  });
});
