import { describe, expect, it } from 'vitest';
import { configValue, Core, parseFloors, type Socket } from '../src/core.ts';
import { wordsFor } from '../src/i18n.ts';

/** A stand-in window: welcomes the hello, answers commands with `answer`, and can send events. */
function fakeWindow(answer: (line: string) => string[] = (l) => [l]) {
  const sent: Record<string, unknown>[] = [];
  let sock!: Socket;
  const push = (m: unknown) => queueMicrotask(() => sock.onmessage?.({ data: JSON.stringify(m) }));
  const connect = (): Socket => {
    sock = {
      onopen: null, onmessage: null, onclose: null,
      send(data) {
        const m = JSON.parse(data) as Record<string, unknown> & { type: string; id?: string; line?: string };
        sent.push(m);
        if (m.type === 'hello') push({ type: 'welcome', version: 1, core: 'home', name: 'desktop', permissions: ['observe'] });
        if (m.type === 'command' && m.line !== 'logs -f') {
          for (const line of answer(m.line!)) push({ type: 'output', id: m.id, stream: 'out', line });
          push({ type: 'result', id: m.id, code: 0 });
        }
        if (m.type === 'cancel') push({ type: 'result', id: m.id, code: 130 });
      },
      close() { queueMicrotask(() => sock.onclose?.()); },
    };
    queueMicrotask(() => sock.onopen?.());
    return sock;
  };
  return { connect, sent, push };
}

describe('the connection to the core', () => {
  it('moves to another core without the page loading again: the old connection is lost, the next goes there with the new token', async () => {
    const urls: string[] = [];
    const w = fakeWindow();
    const core = new Core('ws://a', 'one', (u) => (urls.push(u), w.connect()));
    await core.connect();
    let lost = 0;
    core.onLost = () => void lost++;
    core.moveTo('ws://b', 'two');
    await new Promise((r) => setTimeout(r, 0));
    expect(lost).toBe(1);
    await core.connect();
    expect(urls).toEqual(['ws://a', 'ws://b']);
    expect(w.sent.filter((m) => m.type === 'hello').map((m) => m.token)).toEqual(['one', 'two']);
  });

  it('says hello with the token, runs commands, and passes the events it subscribed to', async () => {
    const w = fakeWindow((l) => (l === 'vol' ? ['owner: voice floor -30 dB, quiet floor -42 dB (following their voice)'] : []));
    const core = new Core('ws://x', 'secret', w.connect);
    expect(await core.connect()).toEqual({ core: 'home', name: 'desktop', permissions: ['observe'] });
    expect(w.sent[0]).toEqual({ type: 'hello', version: 1, token: 'secret' });
    const r = await core.run('vol');
    expect(r.code).toBe(0);
    expect(parseFloors(r.lines[0]!)).toEqual({ voice: -30, quiet: -42, following: true });
    const said: unknown[] = [];
    core.on('brain.said', (d) => said.push(d));
    core.subscribe();
    expect(w.sent.at(-1)).toEqual({ type: 'subscribe', events: ['brain.said'] });
    w.push({ type: 'event', name: 'brain.said', at: 1, data: { said: 'hi' } });
    await new Promise((r) => setTimeout(r, 0));
    expect(said).toEqual([{ said: 'hi' }]);
  });

  it('follows a long command until stopped, and ends what runs when the connection is lost', async () => {
    const w = fakeWindow();
    const core = new Core('ws://x', 't', w.connect);
    await core.connect();
    const f = core.follow('logs -f');
    f.stop();
    expect((await f.done).code).toBe(130);
    let lost = false;
    core.onLost = () => (lost = true);
    const pending = core.follow('logs -f');
    core.close();
    expect((await pending.done).code).toBe(-1);
    expect(lost).toBe(true);
  });

  it('reads config values and picks the words by language', () => {
    expect(configValue(['persona.dir = "C:/p/ja"', 'persona.name = ""'], 'persona.dir')).toBe('C:/p/ja');
    expect(configValue([], 'x')).toBeUndefined();
    expect(wordsFor('ja-JP').home).toBe('ホーム');
    expect(wordsFor('fr').home).toBe('Home');
  });
});
