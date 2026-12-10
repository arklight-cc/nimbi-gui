import { describe, expect, it } from 'vitest';
import { downloads, emptyChoices, envEntries, features, localConfig, NAME } from '../src/setup.ts';

const PKGS = ['@arklight/nimbi-llm', '@arklight/nimbi-tts', '@arklight/nimbi-discord'];

describe('the first setup', () => {
  it('skipped steps leave their feature off and write nothing for it; Discord off drops its package', () => {
    const c = emptyChoices('ja');
    c.name = 'aoi';
    c.stt = '';
    expect(features(c)).toEqual({ talk: false, voice: false, hearing: false, discord: false });
    expect(localConfig(c, PKGS)).toEqual({ kernel: { packages: ['@arklight/nimbi-llm', '@arklight/nimbi-tts'] } });
    expect(envEntries(c, [{ key: 'DISCORD_TOKEN', value: '' }, { key: 'LLM_CLOUD_API_KEY', value: '' }])).toEqual([
      { key: 'DISCORD_TOKEN', value: '' },
      { key: 'LLM_CLOUD_API_KEY', value: '' },
    ]);
  });

  it('a cloud model, a voice, hearing and Discord: the config sections and the keys in the .env', () => {
    const c = emptyChoices('ja');
    Object.assign(c.model, { kind: 'cloud', url: ' https://api.example.com/v1 ', key: ' k ', model: 'm' });
    c.tts = 'aivisspeech';
    c.discord = { on: true, token: 't', guild: '1', owner: '2' };
    const l = localConfig(c, PKGS);
    expect(l.llm).toEqual({ dialogue: 'main', extract: 'main', providers: { main: { preset: 'custom', baseUrl: 'https://api.example.com/v1', apiKeyEnv: 'LLM_CLOUD_API_KEY', model: 'm' } } });
    expect(l.tts).toEqual({ active: 'voice', providers: { voice: { adapter: 'voicevox', preset: 'aivisspeech' } } });
    expect(l.stt).toEqual({ fast: 'ears', accurate: 'ears', providers: { ears: { adapter: 'sherpa', model: 'reazonspeech-k2-v2', language: 'ja' } } });
    expect(l.discord).toEqual({ guildId: '1', ownerUserId: '2' });
    expect(l.kernel).toBeUndefined();
    expect(envEntries(c, [{ key: 'DISCORD_TOKEN', value: '' }])).toEqual([
      { key: 'DISCORD_TOKEN', value: 't' },
      { key: 'LLM_CLOUD_API_KEY', value: 'k' },
    ]);
    expect(downloads(c).map((d) => d.what)).toEqual(['embed', 'turn', 'stt']);
    expect(downloads(c, ['embed', 'reazonspeech-k2-v2']).map((d) => d.what)).toEqual(['turn']);
  });

  it('a model on this PC needs no key; Discord half filled counts as off', () => {
    const c = emptyChoices('en');
    Object.assign(c.model, { kind: 'local', app: 'ollama', model: 'q' });
    c.discord = { on: true, token: 't', guild: '', owner: '2' };
    const l = localConfig(c, PKGS);
    expect(l.llm).toEqual({ dialogue: 'main', extract: 'main', providers: { main: { preset: 'ollama', model: 'q' } } });
    expect(features(c).discord).toBe(false);
    expect(envEntries(c, [])).toEqual([]);
    expect(c.stt).toBe('');
    expect([NAME.test('aoi-2'), NAME.test('-x'), NAME.test('あおい')]).toEqual([true, false, false]);
  });
});
