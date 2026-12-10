/**
 * The first setup (the owner's Stitch design, 2026-12-10): a new character made step by step. Only what the parts
 * can do now is asked: the conversation model (an OpenAI-compatible endpoint: a cloud one with its key, or LM Studio
 * or Ollama on this PC), the speech engine (AivisSpeech or VOICEVOX running on this PC), the hearing models (two of
 * nimbi-stt's local models: a fast one while the person speaks, an accurate one when they finish), Discord. Every step but the name can be skipped; what is skipped is left off, and
 * nothing is written until the last step: then the character is made (nimbi new), its keys go into its .env, the
 * rest into its config/local.toml, and the desktop switches to it.
 */
import type { Json } from './editor.ts';

export const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** The hearing models that run on this PC (nimbi-stt models.ts, the per-utterance ones), with their download size. */
export const STT_MODELS: { id: string; label: string; mb: number; langs: string[] }[] = [
  { id: 'reazonspeech-k2-v2', label: 'ReazonSpeech K2 v2', mb: 170, langs: ['ja'] },
  { id: 'moonshine-base-ja', label: 'Moonshine base', mb: 141, langs: ['ja'] },
  { id: 'parakeet-ja', label: 'Parakeet TDT-CTC 0.6B', mb: 656, langs: ['ja'] },
  { id: 'sense-voice', label: 'SenseVoice Small', mb: 240, langs: ['ja', 'en', 'zh', 'ko'] },
  { id: 'qwen3-asr-0.6b', label: 'Qwen3-ASR 0.6B', mb: 987, langs: ['ja', 'en', 'zh', 'ko'] },
];

/** The models every character fetches at its first start (memory embedding at its GPU size, turn taking). */
export const FIXED_DOWNLOADS = { embed: { label: 'BGE-M3', mb: 1140, dir: 'embed' }, turn: { label: 'smart-turn', mb: 9, dir: 'smart-turn-v3' } };

export type Choices = {
  name: string;
  lang: string;
  persona: string;
  model: { kind: 'cloud' | 'local' | 'none'; app: 'lmstudio' | 'ollama'; url: string; key: string; model: string };
  tts: '' | 'aivisspeech' | 'voicevox';
  /** fast: while the person speaks; accurate: the finished utterance. One left empty uses the other. */
  stt: { fast: string; accurate: string };
  discord: { on: boolean; token: string; guild: string; owner: string };
  outside: boolean;
};

export function emptyChoices(lang: string): Choices {
  return {
    name: '',
    lang,
    persona: '',
    model: { kind: 'cloud', app: 'lmstudio', url: '', key: '', model: '' },
    tts: '',
    stt: lang === 'ja' ? { fast: 'sense-voice', accurate: 'parakeet-ja' } : { fast: '', accurate: '' },
    discord: { on: false, token: '', guild: '', owner: '' },
    outside: true,
  };
}

/** Whether each feature will be on. */
export function features(c: Choices): { talk: boolean; voice: boolean; hearing: boolean; discord: boolean } {
  const m = c.model;
  return {
    talk: m.kind === 'local' || (m.kind === 'cloud' && !!m.url.trim()),
    voice: !!c.tts,
    hearing: !!(c.stt.fast || c.stt.accurate),
    discord: c.discord.on && !!c.discord.token.trim() && !!c.discord.guild.trim() && !!c.discord.owner.trim(),
  };
}

export const CLOUD_KEY = 'LLM_CLOUD_API_KEY';

/** The character's config/local.toml for these choices (packages: its default.toml's [kernel] packages). */
export function localConfig(c: Choices, packages: string[]): Record<string, Json> {
  const f = features(c);
  const out: Record<string, Json> = {};
  if (f.talk) {
    const m = c.model;
    const main: Record<string, Json> =
      m.kind === 'cloud' ? { preset: 'custom', baseUrl: m.url.trim(), apiKeyEnv: CLOUD_KEY, model: m.model.trim() } : { preset: m.app, model: m.model.trim() };
    out.llm = { dialogue: 'main', extract: 'main', providers: { main } };
  }
  if (f.voice) out.tts = { active: 'voice', providers: { voice: { adapter: 'voicevox', preset: c.tts } } };
  if (f.hearing) {
    const fast = c.stt.fast || c.stt.accurate;
    const accurate = c.stt.accurate || c.stt.fast;
    const providers: Record<string, Json> = {};
    for (const id of new Set([fast, accurate])) providers[id] = { adapter: 'sherpa', model: id, language: c.lang };
    out.stt = { fast, accurate, providers };
  }
  if (f.discord) out.discord = { guildId: c.discord.guild.trim(), ownerUserId: c.discord.owner.trim() };
  // without Discord its module is not loaded at all (it would only fail for want of a token)
  else if (packages.some((p) => /nimbi-discord$/.test(p))) out.kernel = { packages: packages.filter((p) => !/nimbi-discord$/.test(p)) };
  return out;
}

/** Its .env: the lines it has (from the template), with the keys these choices give filled in. */
export function envEntries(c: Choices, have: { key: string; value: string }[]): { key: string; value: string }[] {
  const out = have.map((e) => ({ key: e.key, value: e.value }));
  const put = (key: string, value: string) => {
    const e = out.find((x) => x.key === key);
    if (e) e.value = value;
    else out.push({ key, value });
  };
  const f = features(c);
  if (f.talk && c.model.kind === 'cloud' && c.model.key.trim()) put(CLOUD_KEY, c.model.key.trim());
  if (f.discord) put('DISCORD_TOKEN', c.discord.token.trim());
  return out;
}

/** What the first start fetches: the models not in the shared models folder yet (`have`: its folder names). */
export function downloads(c: Choices, have: string[] = []): { what: 'embed' | 'turn' | 'stt'; label: string; mb: number }[] {
  const out: { what: 'embed' | 'turn' | 'stt'; label: string; mb: number }[] = [];
  const { embed, turn } = FIXED_DOWNLOADS;
  if (!have.includes(embed.dir)) out.push({ what: 'embed', label: embed.label, mb: embed.mb });
  if (!have.includes(turn.dir)) out.push({ what: 'turn', label: turn.label, mb: turn.mb });
  for (const id of new Set([c.stt.fast, c.stt.accurate])) {
    const s = STT_MODELS.find((m) => m.id === id);
    if (s && !have.includes(s.id)) out.push({ what: 'stt', label: s.label, mb: s.mb });
  }
  return out;
}

export function sizeText(mb: number): string {
  return mb >= 1000 ? `${(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}
