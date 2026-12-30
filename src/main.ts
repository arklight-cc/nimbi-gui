/**
 * The GUI page (docs/DESIGN.md §10). The desktop opens it with the window's address and a token after #, and
 * offers a small bridge (window.nimbiDesktop) for what only the desktop can do: her avatar's place in the GUI,
 * and the window's own buttons. Opened elsewhere (a browser), it works without the bridge.
 *
 * The home is her room (after the owner's Stitch design): she stands in the open place on the left, her name
 * and what she said last under her; big tiles on the right; panels slide in over the tiles.
 */
import { byDay, dayKey, parsePlans, planWhen, quoteArg } from './plans.ts';
import { parseSpeakers, speakerState } from './speakers.ts';
import { CONFIG_JA, diffFrom, envChanged, merge, renderTree, same, type Json } from './editor.ts';
import { drawModels, MODEL_WORDS, peopleOf, type Person, withoutEmptyLlm } from './models.ts';
import { configValue, Core, parseFloors } from './core.ts';
import { setupScreen } from './setupView.ts';
import { type Card, pickerScreen } from './pickerView.ts';
import { createLoading } from './loading.ts';
import { ask } from './dialog.ts';
import { wordsFor, type Words } from './i18n.ts';
import { clock, readSetting, ROOMS, roomFor, themeOf, type Room, type ThemeSetting } from './theme.ts';

interface DesktopBridge {
  /** The GUI's display language setting ('' follows the system). */
  language: string;
  /** Her body page with its token, to draw her in this page while she is in ('' with no body). */
  bodyPage: string;
  /** The running core's window and its token (null while none runs): for a page loaded again. */
  access?(): Promise<{ url: string; token: string } | null>;
  /** Another core took the place of the running one: its window, the token, and her body page for it. */
  onMoved?(cb: (to: { url: string; token: string; bodyPage: string }) => void): void;
  /** How far the core's start is (modules started of all): now, and as it goes. */
  onProgress?(cb: (p: { done: number; total: number }) => void): void;
  onLeaving?(cb: () => void): void;
  /** Put her in her place in the GUI, or back on the desktop. */
  dock(): void;
  undock(): void;
  /** Whether she is inside the GUI now, and when that changes. */
  onDocked(cb: (inside: boolean) => void): void;
  onMaximized(cb: (max: boolean) => void): void;
  minimize(): void;
  maximize(): void;
  close(): void;
  /** Her size on the desktop as a share of the screen's height, and the tray's small / medium / large. */
  bodySize?(): Promise<{ share: number; sizes: number[]; medium: number } | null>;
  setBodySize?(share: number): void;
  /** The characters in the nimbi home (the one running marked), and starting again with another ('' when it goes ahead). */
  characters?(): Promise<{ name: string; path: string; last: boolean; exists: boolean; current: boolean }[]>;
  /** The characters with their language, persona and icon, for the start's picker. */
  characterCards?(): Promise<Card[]>;
  /** The start's picker: start the chosen character (nothing runs yet). */
  startWith?(name: string): Promise<string>;
  pickAtStart?(): Promise<boolean>;
  setPickAtStart?(on: boolean): void;
  switchTo?(name: string): Promise<string>;
  /** Making one: the languages and the personas in each; make it ('' when made, else why not); open its folder. */
  newChoices?(): Promise<{ langs: string[]; personas: { name: string; langs: string[] }[] }>;
  newCharacter?(o: { name: string; lang?: string; persona?: string; from?: string; withMemory?: boolean }): Promise<string>;
  openFolder?(name: string): Promise<string>;
  /** The running character started again to take edits ('' when it went ahead). */
  reload?(): Promise<string>;
  /** A character's persona.json and .env ('' when written, else why not). */
  readPersona?(name: string): Promise<{ dir?: string; text?: string; error?: string }>;
  writePersona?(name: string, text: string): Promise<string>;
  readEnv?(name: string): Promise<{ entries?: { key: string; value: string; note: string }[]; error?: string }>;
  /** known: the keys as they were read; a key added to the file since stays. */
  writeEnv?(name: string, entries: { key: string; value: string }[], known?: string[]): Promise<string>;
  /** A character's config/default.toml and local.toml apart; local.toml written ('' when written, else why not). */
  readConfig?(name: string): Promise<{ dir?: string; default?: Record<string, Json>; local?: Record<string, Json>; error?: string }>;
  writeConfig?(name: string, local: Record<string, Json>): Promise<string>;
  /** Whether an OpenAI-compatible endpoint answers (its models), for the first setup. */
  testLlm?(o: { url: string; key: string }): Promise<{ ok: boolean; models?: string[]; error?: string }>;
}
const desktop = (globalThis as { nimbiDesktop?: DesktopBridge }).nimbiDesktop;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
// the GUI's display language: chosen in the first setup, else the system's
const W: Words = wordsFor(localStorage.getItem('uiLang') || desktop?.language || navigator.language);
const ja = W === wordsFor('ja');

// the words into the page
for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = W[el.dataset.t as keyof Words] ?? el.dataset.t!;
for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) {
  const w = W[el.dataset.tLabel as keyof Words] ?? el.dataset.tLabel!;
  el.setAttribute('aria-label', w);
  el.title = w;
}
$('lFind').setAttribute('placeholder', W.find);
document.documentElement.lang = ja ? 'ja' : 'en';

// light or dark, and her room's picture: by the time of day unless chosen in the settings. A click on the clock
// shows the next room for a while (as on the owner's Stitch page), then the hour's again.
let themeSetting: ThemeSetting = readSetting(localStorage.getItem('theme'));
let preview: { room: Room; until: number } | null = null;
function applyTheme() {
  if (preview && Date.now() > preview.until) preview = null;
  const room = preview?.room ?? roomFor(themeSetting, new Date().getHours());
  document.documentElement.dataset.room = room;
  document.documentElement.dataset.theme = themeOf(room);
  for (const b of document.querySelectorAll<HTMLElement>('#themes button')) b.classList.toggle('on', b.dataset.pick === themeSetting);
}
for (const b of document.querySelectorAll<HTMLElement>('#themes button'))
  b.addEventListener('click', () => {
    themeSetting = readSetting(b.dataset.pick ?? null);
    localStorage.setItem('theme', themeSetting);
    preview = null;
    applyTheme();
  });
$('clockBtn').addEventListener('click', () => {
  const now = (document.documentElement.dataset.room ?? 'day') as Room;
  preview = { room: ROOMS[(ROOMS.indexOf(now) + 1) % ROOMS.length]!, until: Date.now() + 60_000 };
  applyTheme();
});
applyTheme();

// the date and the time at the top (and the theme, when the hour turns)
const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function tick() {
  const d = new Date();
  const day = d.toLocaleDateString(ja ? 'ja-JP' : 'en-US', { weekday: 'short' }).toUpperCase();
  $('date').textContent = `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${day}`;
  $('time').textContent = hhmm(d);
  applyTheme();
}
tick();
setInterval(tick, 10_000);

// the window's buttons
$('close').addEventListener('click', () => (desktop ? desktop.close() : window.close()));
if (desktop) {
  $('min').addEventListener('click', () => desktop.minimize());
  $('max').addEventListener('click', () => desktop.maximize());
  desktop.onMaximized((max) => {
    $('maxIcon').setAttribute('href', max ? '#i-restore' : '#i-max');
    $('loadMaxIcon').setAttribute('href', max ? '#i-restore' : '#i-max');
  });
  $('top').addEventListener('dblclick', (e) => {
    if (!(e.target as HTMLElement).closest('button')) desktop.maximize();
  });
} else for (const id of ['min', 'max', 'loadMin', 'loadMax']) $(id).hidden = true;

// the panels over the tiles: one at a time; Escape or the cross closes it
let panel = '';
function openPanel(name: string) {
  const [which, sub] = name.split(':') as [string, string | undefined];
  panel = which;
  for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.hidden = p.id !== `panel-${which}`;
  if (which === 'plans') $<HTMLInputElement>('pDay').value = dayKey(new Date());
  if (which === 'settings') {
    void showSize();
    void showHeard();
  }
  if (which === 'chat') {
    if (sub === 'dm' || sub === 'vc') setMode(sub);
    $('say').focus();
  }
  void refresh();
}
function closePanel() {
  panel = '';
  for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.hidden = true;
}
for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.addEventListener('click', () => openPanel(b.dataset.open!));
for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.addEventListener('click', closePanel);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && panel) closePanel();
});

// her avatar: the open place on the left is hers. Inside the GUI this page draws her (her body page in a frame between
// the room and the GUI's boxes, so the boxes are truly in front of her) and her desktop window is hidden. The wide
// tile puts her out (she sinks here, then rises from the bottom of the screen) and brings her back the same way.
/**
 * Her place: her waist at the top of the box of what she said last; below it she goes on under the box down to the
 * bottom of the window, where the window cuts her (the owner).
 */
const UPPER = 0.58;
const layer = $('herLayer');
const frame = $<HTMLIFrameElement>('herFrame');
function placeHer() {
  const her = document.querySelector('.her')!.getBoundingClientRect();
  const said = document.querySelector('.said')!.getBoundingClientRect();
  const height = (said.y - her.y) / UPPER;
  const width = height * 0.62;
  // her middle a little right of the area's, so her name under her on the left stays clear
  const middle = her.x + her.width * 0.6;
  layer.style.top = `${Math.round(her.y)}px`;
  Object.assign(frame.style, {
    left: `${Math.round(middle - width / 2)}px`,
    top: `${Math.round(said.y - height * UPPER - her.y)}px`,
    width: `${Math.round(width)}px`,
    height: `${Math.round(height)}px`,
  });
  // out: her frame's top one pixel above the window's bottom
  frame.style.setProperty('--down', `${Math.round(layer.clientHeight - (said.y - height * UPPER - her.y) - 1)}px`);
}
let inside = false;
function showAvatar() {
  $('away').hidden = inside;
  frame.classList.toggle('in', inside);
  $('avatarIcon').setAttribute('href', inside ? '#i-open' : '#i-enter');
  $('avatarText').textContent = inside ? W.putOutside : W.bringIn;
  $('avatarSub').textContent = inside ? W.outsideSub : W.insideSub;
}
// her body in the GUI: at once, or (the start's picker: nothing started yet) when the chosen character is up
let avatarReady = false;
function setUpAvatar(page: string) {
  if (avatarReady || !desktop?.onDocked) return;
  avatarReady = true;
  $('avatarTile').hidden = false;
  frame.src = page;
  const watch = new ResizeObserver(placeHer);
  watch.observe($('stage'));
  watch.observe(document.querySelector('.said')!);
  placeHer();
  if (localStorage.getItem('avatar') !== 'outside') desktop.dock();
  let first = true;
  desktop.onDocked((v) => {
    inside = v;
    showAvatar();
    // her place for next time: not the answer at the start (before she is in)
    if (!first) localStorage.setItem('avatar', v ? 'inside' : 'outside');
    first = false;
  });
  $('avatarTile').addEventListener('click', () => (inside ? desktop.undock() : desktop.dock()));
  showAvatar();
}
if (desktop?.bodyPage) setUpAvatar(desktop.bodyPage);
else {
  $('avatarTile').hidden = true;
  $('away').hidden = false;
}

// the core
const hash = new URLSearchParams(location.hash.slice(1));
const core = new Core(hash.get('url') ?? 'ws://127.0.0.1:7461', hash.get('token') ?? '');
history.replaceState(null, '', location.pathname); // the token out of the address bar

// what she said last, under her name
function showSaid(text: string) {
  $('saidText').textContent = text;
  $('saidText').classList.remove('empty');
  $('saidAt').textContent = hhmm(new Date());
}
$('saidText').textContent = '…';
$('stopBtn').title = W.stopTalking;
$('stopBtn').addEventListener('click', () => void runButton('stop', $('homeNote')));

// the conversation panel. DM: written to her as a DM, she answers in text. Call: what she heard and what she said
// aloud; written words there she answers aloud.
type Mode = 'dm' | 'vc';
type Msg = { mode: Mode; who: 'me' | 'her'; text: string; at: string };
const msgs: Msg[] = [];
let mode: Mode = localStorage.getItem('talkMode') === 'vc' ? 'vc' : 'dm';
function addMsg(m: Omit<Msg, 'at'>) {
  msgs.push({ ...m, at: hhmm(new Date()) });
  if (msgs.length > 300) msgs.splice(0, msgs.length - 300);
  if (m.mode === mode) showMsgs();
}
let herName = 'nimbi';
function showMsgs() {
  const box = $('msgs');
  const shown = msgs.filter((m) => m.mode === mode).slice(-100);
  if (!shown.length) {
    const empty = document.createElement('div');
    empty.className = 'empty';
    empty.textContent = mode === 'dm' ? W.chatEmpty : W.vcEmpty;
    box.replaceChildren(empty);
    return;
  }
  box.replaceChildren(
    ...shown.map((m) => {
      const d = document.createElement('div');
      d.className = `msg ${m.who}`;
      const who = document.createElement('span');
      who.className = 'who mono';
      who.textContent = `${m.who === 'her' ? herName : W.you} • ${m.at}`;
      const p = document.createElement('p');
      p.textContent = m.text;
      d.append(who, p);
      return d;
    }),
  );
  box.scrollTop = box.scrollHeight;
}
function setMode(m: Mode) {
  mode = m;
  localStorage.setItem('talkMode', m);
  for (const b of document.querySelectorAll<HTMLElement>('#modes button')) b.classList.toggle('on', b.dataset.mode === m);
  $('say').setAttribute('placeholder', m === 'dm' ? W.sayChat : W.sayVc);
  showMsgs();
}
for (const b of document.querySelectorAll<HTMLElement>('#modes button')) b.addEventListener('click', () => setMode(b.dataset.mode === 'vc' ? 'vc' : 'dm'));
$('sayForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('say');
  const text = input.value.replace(/\s+/g, ' ').trim();
  if (!text) return;
  input.value = '';
  // in the call the core tells what she heard (brain.heard); a DM it does not
  if (mode === 'dm') addMsg({ mode, who: 'me', text });
  void core.run(`${mode === 'dm' ? 'dm' : 'chat'} -- ${quoteArg(text)}`).then((r) => {
    if (r.code !== 0) $('homeNote').textContent = `${W.failed} (${r.lines.at(-1) ?? r.code})`;
  });
});
setMode(mode);

core.on('brain.said', (d) => {
  const e = d as { said?: string; via?: string; who?: string; where?: string };
  if (!e.said) return;
  // what she writes to others, or in a channel, is not the owner's DM
  if (e.via === 'text' && ((e.who !== undefined && e.who !== 'owner') || e.where === 'channel')) return;
  addMsg({ mode: e.via === 'text' ? 'dm' : 'vc', who: 'her', text: e.said });
  showSaid(e.said);
});
core.on('brain.heard', (d) => {
  const e = d as { text?: string; kind?: string };
  if (e.text && e.kind !== 'noise' && e.kind !== 'dropped') addMsg({ mode: 'vc', who: 'me', text: e.text });
});
core.on('brain.sleep', () => void refreshState());

// the call: the big tile. Its timer runs from when she joined (as seen here).
let call: boolean | null = null;
let callSince = 0;
core.on('voice.joined', () => setCall(true));
core.on('voice.left', () => setCall(false));
function setCall(v: boolean) {
  if (v && !call) callSince = Date.now();
  call = v;
  showCall();
  void refreshState();
}
function showCall() {
  $('callTile').classList.toggle('live', !!call);
  $('callIcon').setAttribute('href', call ? '#i-call-end' : '#i-call');
  $('callTile').title = call ? W.callLive : W.callJoin;
  $('callTimer').hidden = !call;
  $('callTimer').textContent = call ? clock((Date.now() - callSince) / 1000) : '';
}
setInterval(() => call && showCall(), 1000);
$('callTile').addEventListener('click', () => void runButton(call ? 'leave' : 'join', $('homeNote')));
showCall();

// sleep: one row in the settings, sleep while she is up and wake while she is not (her state is not on the home:
// the owner, 2026-12-09; the pill at the top shows only while the core is not connected)
let sleeping = false;
$('sleepTile').addEventListener('click', () => void runButton(sleeping ? 'sleep wake' : 'sleep now', $('setNote')));
async function refreshState() {
  const r = await core.run('sleep');
  const state = /^(awake|bed|asleep|groggy|dozing)\b/.exec(r.lines[0] ?? '')?.[1] as keyof Words | undefined;
  sleeping = !!state && state !== 'awake';
  $('sleepIcon').setAttribute('href', sleeping ? '#i-sun' : '#i-moon');
  $('sleepLabel').textContent = sleeping ? W.wake : W.sleepNow;
  $('sleepSub').textContent = sleeping ? W.wakeSub : W.sleepSub;
}

async function refreshFloors() {
  const r = await core.run('vol');
  const f = parseFloors(r.lines[0] ?? '');
  $('vol').textContent = r.lines.join('\n');
  if (f && document.activeElement !== $('vVoice') && document.activeElement !== $('vQuiet')) {
    $<HTMLInputElement>('vVoice').value = String(f.voice);
    $<HTMLInputElement>('vQuiet').value = String(f.quiet);
  }
}

// the voices she can speak with: each downloaded and chosen here (nimbi-tts's speaker command)
let speakerBusy = '';
let speakerDrawn = '';
async function refreshSpeakers() {
  const rows = parseSpeakers(await core.run('speaker --json'));
  $('spSec').hidden = !rows?.length;
  if (!rows?.length) return;
  // drawn again only when something changed, so a button being pressed is not taken away
  const drawn = JSON.stringify([rows, speakerBusy]);
  if (drawn === speakerDrawn) return;
  speakerDrawn = drawn;
  const line = (name: string, state: string, now: boolean, button?: { text: string; run: string; off: boolean }) => {
    const row = document.createElement('div');
    row.className = 'item static' + (now ? ' on' : '');
    const tx = document.createElement('span');
    tx.className = 'tx';
    const t = document.createElement('span');
    t.className = 't';
    t.textContent = name;
    const s = document.createElement('span');
    s.className = 's';
    s.textContent = state;
    tx.append(t, s);
    row.append(tx);
    if (now) {
      const tag = document.createElement('span');
      tag.className = 'tag';
      tag.textContent = W.charsNow;
      row.append(tag);
    } else if (button) {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = button.text;
      b.disabled = button.off;
      b.addEventListener('click', () => void runSpeaker(button.run));
      row.append(b);
    }
    return row;
  };
  $('spList').replaceChildren(
    ...rows.map((r) =>
      line(
        (W as Record<string, string>)[r.id] ?? r.id,
        speakerBusy === `use ${r.id}` ? W.speakerLoading : speakerState(r, W),
        r.now,
        r.busy ? undefined : r.installed ? { text: W.charsUse, run: `use ${r.id}`, off: !!speakerBusy } : { text: W.speakerGet, run: `get ${r.id}`, off: false },
      ),
    ),
    line(W.speakerConfig, speakerBusy === 'use default' ? W.speakerLoading : '', rows.every((r) => !r.now), { text: W.charsUse, run: 'use default', off: !!speakerBusy }),
  );
}
async function runSpeaker(what: string) {
  $('spNote').textContent = '';
  if (what.startsWith('use')) speakerBusy = what;
  const done = core.run(`speaker ${what}`);
  void refreshSpeakers();
  const r = await done;
  if (speakerBusy === what) speakerBusy = '';
  if (r.code !== 0) $('spNote').textContent = `${W.failed} (${r.lines.at(-1) ?? r.code})`;
  void refreshSpeakers();
}

async function refreshCharacter() {
  const [cfg, icon] = [await core.run('config get persona'), await core.run('icon')];
  const dir = String(configValue(cfg.lines, 'persona.dir') ?? '');
  herName = String(configValue(cfg.lines, 'persona.name') ?? '') || coreName;
  $('cName').textContent = herName;
  // the persona's repository by its short name (nimbi-persona-nimbi/ja: nimbi); the whole path on hover
  const parts = dir.split(/[\\/]/).filter(Boolean);
  $('cPersona').textContent = (parts.at(-2) ?? dir).replace(/^nimbi-persona-/, '') || '—';
  $('cPersona').title = dir;
  $('cLang').textContent = dir.split(/[\\/]/).filter(Boolean).pop() ?? '—';
  $('cIcon').textContent = icon.code === 0 ? (icon.lines[0] ?? '') : W.none;
  await refreshCharacters();
}

// the characters: the one running, and the others to switch to (the desktop starts again with that one's folder)
let listing = 0;
async function refreshCharacters() {
  const box = $('charList');
  const mine = ++listing;
  if (!desktop?.characters) {
    box.replaceChildren();
    $('charListNote').textContent = W.charsNoDesktop;
    return;
  }
  let all: Awaited<ReturnType<NonNullable<DesktopBridge['characters']>>> = [];
  try {
    all = await desktop.characters();
  } catch (e) {
    if (mine === listing) $('charListNote').textContent = `${W.failed} (${e instanceof Error ? e.message : String(e)})`;
    return;
  }
  // asked for again meanwhile: the later one draws the list
  if (mine !== listing) return;
  box.replaceChildren();
  $('charListNote').textContent = all.length ? '' : W.charsNone;
  $('pkRow').hidden = all.length < 2;
  const cur = all.find((c) => c.current);
  if (cur) $('cName').textContent = cur.name;
  for (const c of all) {
    const row = document.createElement('div');
    row.className = 'item static' + (c.current ? ' on' : '');
    row.title = c.path;
    const tx = document.createElement('span');
    tx.className = 'tx';
    const name = document.createElement('span');
    name.className = 't';
    name.textContent = c.name;
    tx.append(name);
    if (!c.exists) {
      const miss = document.createElement('span');
      miss.className = 's';
      miss.textContent = W.charsMissing;
      tx.append(miss);
    }
    row.append(tx);
    if (c.exists && desktop.openFolder) {
      const f = document.createElement('button');
      f.className = 'btn';
      f.textContent = W.folder;
      f.addEventListener('click', async () => {
        const why = await desktop.openFolder!(c.name);
        $('charListNote').textContent = why ? `${W.failed} (${why})` : '';
      });
      row.append(f);
    }
    if (c.exists && desktop.readPersona) {
      const ed = document.createElement('button');
      ed.className = 'btn';
      ed.textContent = W.edit;
      ed.addEventListener('click', () => void openEditor(c.name, c.current));
      row.append(ed);
    }
    if (c.current) {
      const now = document.createElement('span');
      now.className = 'tag';
      now.textContent = W.charsNow;
      row.append(now);
    } else {
      const b = document.createElement('button');
      b.className = 'btn';
      b.textContent = W.charsUse;
      b.disabled = !c.exists;
      b.addEventListener('click', async () => {
        const go = await ask({ eyebrow: 'SWITCH', title: W.charsConfirm.replace('{name}', c.name), text: W.charsConfirmDesc.replace('{name}', c.name), ok: W.charsGo, cancel: W.cancel });
        if (!go) return;
        b.disabled = true;
        $('charListNote').textContent = W.charsSwitching;
        const why = await desktop.switchTo!(c.name);
        if (why) {
          $('charListNote').textContent = `${W.failed} (${why})`;
          b.disabled = false;
        }
      });
      row.append(b);
    }
    box.append(row);
  }
  const from = $<HTMLSelectElement>('nFrom');
  from.replaceChildren(...all.filter((c) => c.exists).map((c) => new Option(c.name, c.name)));
  await refreshNewChoices();
}

// making a character: from a language (and a persona written in it), or a copy of another (its memory too if asked)
let how: 'lang' | 'copy' = 'lang';
let choices: { langs: string[]; personas: { name: string; langs: string[] }[] } | null = null;
function setHow(h: 'lang' | 'copy') {
  how = h;
  for (const b of document.querySelectorAll<HTMLElement>('#nHow button')) b.classList.toggle('on', b.dataset.how === h);
  $('nLangGrp').hidden = h !== 'lang';
  $('nPersonaGrp').hidden = h !== 'lang';
  $('nCopyGrp').hidden = h !== 'copy';
}
for (const b of document.querySelectorAll<HTMLElement>('#nHow button')) b.addEventListener('click', () => setHow(b.dataset.how === 'copy' ? 'copy' : 'lang'));
setHow('lang');
async function refreshNewChoices() {
  if (!desktop?.newChoices) {
    $('newForm').hidden = true;
    return;
  }
  if (!choices) {
    try {
      choices = await desktop.newChoices();
    } catch (e) {
      $('newNote').textContent = `${W.failed} (${e instanceof Error ? e.message : String(e)})`;
      return;
    }
  }
  const lang = $<HTMLSelectElement>('nLang');
  const was = lang.value;
  lang.replaceChildren(...choices.langs.map((l) => new Option(l, l)));
  if (was && choices.langs.includes(was)) lang.value = was;
  else if (choices.langs.includes(ja ? 'ja' : 'en')) lang.value = ja ? 'ja' : 'en';
  if (!choices.langs.length) $('newNote').textContent = W.newNoChoices;
  fillPersonas();
}
function fillPersonas() {
  const lang = $<HTMLSelectElement>('nLang').value;
  const p = $<HTMLSelectElement>('nPersona');
  p.replaceChildren(...(choices?.personas ?? []).filter((x) => x.langs.includes(lang)).map((x) => new Option(x.name.replace(/^nimbi-persona-/, ''), x.name)));
  const def = [...p.options].find((o) => o.value === 'nimbi-persona-default');
  if (def) p.value = def.value;
}
$('nLang').addEventListener('change', fillPersonas);
$('newForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!desktop?.newCharacter) return;
  const name = $<HTMLInputElement>('nName').value.trim();
  const o = how === 'copy'
    ? { name, from: $<HTMLSelectElement>('nFrom').value, withMemory: $<HTMLInputElement>('nMem').checked }
    : { name, lang: $<HTMLSelectElement>('nLang').value, persona: $<HTMLSelectElement>('nPersona').value };
  $('newNote').textContent = '…';
  const why = await desktop.newCharacter(o);
  $('newNote').textContent = why ? `${W.failed} (${why})` : W.newMade.replace('{name}', name);
  if (!why) {
    $<HTMLInputElement>('nName').value = '';
    await refreshCharacters();
  }
});

// logs: the last lines, then following
let following: { stop: () => void } | null = null;
const logLines: string[] = [];
function showLogs() {
  const find = $<HTMLInputElement>('lFind').value.trim().toLowerCase();
  const kind = $<HTMLInputElement>('lKind').checked;
  const box = $('lines');
  const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
  box.replaceChildren(
    ...logLines
      .filter((l) => (!find || l.toLowerCase().includes(find)) && (!kind || /\b(warn|error)\b/.test(l)))
      .slice(-500)
      .map((l) => {
        const d = document.createElement('div');
        d.textContent = l;
        if (/\b(warn|error)\b/.test(l)) d.className = 'warn';
        return d;
      }),
  );
  if (atEnd) box.scrollTop = box.scrollHeight;
}
$('lFind').addEventListener('input', showLogs);
$('lKind').addEventListener('change', showLogs);
function followLogs() {
  following?.stop();
  logLines.length = 0;
  following = core.follow('logs -f -n 200', (line) => {
    logLines.push(line);
    if (logLines.length > 2000) logLines.splice(0, logLines.length - 2000);
    if (panel === 'logs') showLogs();
  });
}

// the buttons that run one command (the note near them says how it went)
async function runButton(line: string, note: HTMLElement) {
  const r = await core.run(line);
  note.textContent = r.code === 0 ? '' : `${line}: ${W.failed} (${r.lines.at(-1) ?? r.code})`;
  if (r.code === 0 && note !== $('homeNote')) note.textContent = `${line}: ${W.done}`;
  void refresh();
}
for (const b of document.querySelectorAll<HTMLElement>('[data-run]')) {
  const note = b.closest('#panel-character') ? $('charNote') : b.closest('#panel-voice') ? $('vNote') : $('homeNote');
  b.addEventListener('click', () => void runButton(b.dataset.run!, note));
}
$('vSet').addEventListener('click', () => {
  const db = (id: string) => ($<HTMLInputElement>(id).value.trim() === '' ? NaN : Math.round(Number($<HTMLInputElement>(id).value)));
  const v = db('vVoice');
  const q = db('vQuiet');
  if (!Number.isFinite(v) || !Number.isFinite(q) || v > 0 || q > 0) return void ($('vNote').textContent = W.failed);
  void runButton(`vol ${v} ${q}`, $('vNote'));
});
$('vAuto').addEventListener('click', () => void runButton('vol auto', $('vNote')));

async function refresh() {
  await refreshState();
  if (panel === 'voice') await Promise.all([refreshFloors(), refreshSpeakers()]);
  else if (panel === 'character') await refreshCharacter();
  else if (panel === 'logs') showLogs();
  else if (panel === 'plans') await refreshPlans();
}

// plans: her promises (made while talking, or added here), by day; each can be forgotten
const lang = ja ? 'ja-JP' : 'en-US';
async function refreshPlans() {
  const r = await core.run('plans --json');
  const list = $('planList');
  list.replaceChildren();
  if (r.code !== 0) {
    $('planNote').textContent = `${W.failed} (${r.lines.at(-1) ?? r.code})`;
    return;
  }
  const rows = parsePlans(r.lines);
  if (!rows.length) {
    const p = document.createElement('p');
    p.className = 'soft';
    p.textContent = W.plansEmpty;
    list.append(p);
  }
  for (const [, day] of byDay(rows)) {
    const sec = document.createElement('section');
    const h = document.createElement('h3');
    h.textContent = new Date(day[0]!.at).toLocaleDateString(lang, { month: 'long', day: 'numeric', weekday: 'short' });
    sec.append(h);
    for (const p of day) {
      const row = document.createElement('div');
      row.className = 'plan';
      const t = document.createElement('span');
      t.className = 'mono when';
      t.textContent = p.dayOnly ? W.anyTime : new Date(p.at).toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' });
      const what = document.createElement('span');
      what.className = 'what';
      what.textContent = p.what;
      const who = document.createElement('span');
      who.className = 'soft small';
      who.textContent = p.name ? (ja ? `${p.name}${W.withWhom}` : `${W.withWhom} ${p.name}`) : '';
      const x = document.createElement('button');
      x.className = 'mini';
      x.title = W.forget;
      x.setAttribute('aria-label', W.forget);
      x.innerHTML = '<svg class="ic"><use href="#i-close"/></svg>';
      x.addEventListener('click', async () => {
        const d = await core.run(`plan drop ${p.at} -- ${quoteArg(p.what)}`);
        $('planNote').textContent = d.code === 0 ? '' : `${W.failed} (${d.lines.at(-1) ?? d.code})`;
        await refreshPlans();
      });
      row.append(t, what, who, x);
      sec.append(row);
    }
    list.append(sec);
  }
}

$('pWhat').setAttribute('placeholder', W.planWhat);
$('planForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const day = $<HTMLInputElement>('pDay').value;
  const what = $<HTMLInputElement>('pWhat').value.trim();
  if (!day || !what) return;
  const r = await core.run(`plan add ${planWhen(day, $<HTMLInputElement>('pTime').value)} -- ${quoteArg(what)}`);
  $('planNote').textContent = r.code === 0 ? '' : `${W.failed} (${r.lines.at(-1) ?? r.code})`;
  if (r.code === 0) {
    $<HTMLInputElement>('pWhat').value = '';
    $<HTMLInputElement>('pTime').value = '';
  }
  await refreshPlans();
});

let coreName = 'nimbi';
// the loading screen while the core is not connected (at the start, switching, lost)
const loading = createLoading(W);
desktop?.onProgress?.((p) => loading.progress(p));
// a switch: the loading screen comes over everything before the old core stops
desktop?.onLeaving?.(() => loading.show());
$('loadMin').addEventListener('click', () => desktop?.minimize());
$('loadMax').addEventListener('click', () => desktop?.maximize());
$('loadClose').addEventListener('click', () => (desktop ? desktop.close() : window.close()));
async function connect(): Promise<void> {
  loading.show();
  $('conn').className = 'dot wait';
  $('statePill').title = W.connecting;
  $('stateText').textContent = W.connecting;
  $('statePill').hidden = false;
  // the core tells again whether she is in a call (voice.joined / voice.left are sent to a new connection)
  setCall(false);
  for (;;) {
    try {
      const w = await core.connect();
      coreName = w.core;
      break;
    } catch (x) {
      // another core's token (this page was loaded again, or an old window stayed open): ask the desktop for the
      // right one, and ask the core only seldom until there is one
      const refused = x instanceof Error && x.message === 'wrong token';
      if (refused) await useAccess();
      await new Promise((r) => setTimeout(r, refused ? 5000 : 1500));
    }
  }
  $('conn').className = 'dot';
  $('statePill').title = W.connected;
  $('statePill').hidden = true;
  $('homeNote').textContent = '';
  core.subscribe();
  followLogs();
  await refreshCharacter();
  await refresh().catch(() => {});
  loading.connected();
}
core.onLost = () => {
  $('conn').className = 'dot bad';
  $('statePill').title = W.connecting;
  $('stateText').textContent = W.connecting;
  $('statePill').hidden = false;
  $('homeNote').textContent = W.lost;
  following = null;
  void connect();
};
setInterval(() => void (panel === 'voice' ? refreshFloors() : undefined), 5000);
setInterval(() => void (panel === 'voice' ? refreshSpeakers() : undefined), 1000);
/** The running core's window and token from the desktop (a page loaded again has none in its address). */
async function useAccess() {
  const to = await desktop?.access?.().catch(() => null);
  if (to) core.moveTo(to.url, to.token);
}
void (hash.get('token') ? Promise.resolve() : useAccess()).then(connect);
// another character (or the same started again): the page stays, only the connection and her body move over
// (the loading screen covers the change: it fades in over the one before, and off once the new one is ready)
desktop?.onMoved?.((to) => {
  msgs.length = 0;
  showMsgs();
  $('saidText').textContent = '…';
  $('saidText').classList.add('empty');
  $('saidAt').textContent = '';
  if (to.bodyPage && avatarReady) frame.src = to.bodyPage;
  else if (to.bodyPage) setUpAvatar(to.bodyPage);
  core.moveTo(to.url, to.token);
});

// her size on the desktop (settings): small / medium / large as in the tray, or any size between; shown as a
// share of medium. Inside the GUI it is the size she has when she goes out
async function showSize() {
  const s = await desktop?.bodySize?.();
  if (!s) return;
  $('sizeRow').hidden = false;
  const pct = Math.round((s.share / s.medium) * 100);
  $<HTMLInputElement>('sizeSlider').value = String(pct);
  $('sizeVal').textContent = `${pct}%`;
  for (const b of document.querySelectorAll<HTMLElement>('#sizePick button')) {
    const want = s.sizes[Number(b.dataset.share)];
    b.classList.toggle('on', want !== undefined && Math.abs(want - s.share) < 0.02);
  }
  sizes = s;
}
let sizes: { sizes: number[]; medium: number } | null = null;
function setSize(share: number) {
  desktop?.setBodySize?.(share);
  setTimeout(() => void showSize(), 150);
}
$('sizeSlider').addEventListener('input', () => ($('sizeVal').textContent = `${$<HTMLInputElement>('sizeSlider').value}%`));
$('sizeSlider').addEventListener('change', () => sizes && setSize((Number($<HTMLInputElement>('sizeSlider').value) / 100) * sizes.medium));
for (const b of document.querySelectorAll<HTMLElement>('#sizePick button')) {
  b.addEventListener('click', () => {
    const want = sizes?.sizes[Number(b.dataset.share)];
    if (want !== undefined) setSize(want);
  });
}
void showSize();

// when her voice is heard: the network's delay is measured by the core, the rest is set here by eye. Hidden with a
// core that has no such command (no speech synthesis, an older one)
async function showHeard(ms?: number) {
  const r = await core.run(`heard ${ms ?? ''} --json`);
  if (r.code !== 0) return void ($('heardRow').hidden = true);
  const h = JSON.parse(r.lines[0] ?? '{}') as { networkMs: number | null; restMs: number };
  $('heardRow').hidden = false;
  // not while it is being moved
  if (ms === undefined) $<HTMLInputElement>('heardSlider').value = String(h.restMs);
  $('heardVal').textContent = `${$<HTMLInputElement>('heardSlider').value} ms`;
  $('heardNote').textContent = W.heardHint + (h.networkMs === null ? '' : ` ${W.heardNet.replace('{ms}', String(Math.round(h.networkMs)))}`);
}
let heardSoon: ReturnType<typeof setTimeout> | undefined;
$('heardSlider').addEventListener('input', () => {
  const ms = Number($<HTMLInputElement>('heardSlider').value);
  $('heardVal').textContent = `${ms} ms`;
  clearTimeout(heardSoon);
  heardSoon = setTimeout(() => void showHeard(ms), 120);
});

// the first setup: only on the first start, when there is no character yet (and again after its language changed;
// --open-setup on the desktop opens it for trying it out)
const setup = setupScreen(W, desktop, ja ? 'ja' : 'en');
const picker = pickerScreen(W, desktop, () => void setup.open('new', () => void picker.open()), (why) => ($('charListNote').textContent = `${W.failed} (${why})`));
// the picker's switch, also in the character panel (shown with two or more characters)
void desktop?.pickAtStart?.().then((on) => ($<HTMLInputElement>('pkRowOn').checked = on));
$('pkRowOn').addEventListener('change', () => desktop?.setPickAtStart?.($<HTMLInputElement>('pkRowOn').checked));
if (desktop?.newCharacter && desktop.switchTo) {
  // a new character is made on the same full screen, from its character step; the small form keeps copying one
  $('openNew').hidden = false;
  $('openNew').addEventListener('click', () => void setup.open('new'));
  $('newSummary').dataset.t = 'newCopyTitle';
  $('newSummary').textContent = W.newCopyTitle;
  $('nHow').closest('dd')!.parentElement!.hidden = true;
  setHow('copy');
  void (async () => {
    const none = desktop.characters ? (await desktop.characters().catch(() => [{}])).length === 0 : false;
    // also when the desktop was started with --open-setup (or --open-new: the new character screen)
    // (read before the address was cleared at the top)
    const asked = hash.get('setup');
    if (asked === 'new' && !none) await setup.open('new');
    else if (none || sessionStorage.getItem('setupOpen') || asked) await setup.open();
    // the app just started with two or more characters: which one (unless turned off)
    // the app started with two or more characters and nothing running yet: which one
    else if (hash.get('pick') && !(await picker.open())) {
      // the cards could not be read: the one used last, so the app is not left with nothing running
      const all = (await desktop.characters?.().catch(() => [])) ?? [];
      const last = all.find((c) => c.last && c.exists) ?? all.find((c) => c.exists);
      if (last) await desktop.startWith?.(last.name);
    }
  })();
}

// the editor: a character's persona (folding sections, or the JSON itself) and its .env (values hidden until shown).
// Saved into its files by the desktop; "save and apply" starts the running character's core again to take them
type Tab = 'persona' | 'models' | 'config' | 'env';
type Plain = Record<string, Json>;
const editing: {
  name: string;
  current: boolean;
  tab: Tab;
  draft: Json | null;
  env: { key: string; value: string; note: string }[];
  // the .env as read (null: not read, so it is never written)
  envWas: { key: string; value: string }[] | null;
  // the config: default.toml, the merged values being edited, and local.toml as read (written only when it changes)
  config: { base: Plain; draft: Plain; local: Plain } | null;
  // whom she has met (for a model by person)
  people: Person[];
} = { name: '', current: false, tab: 'persona', draft: null, env: [], envWas: null, config: null, people: [] };
// the editor's own words for the persona's sections are Japanese; in English the sections keep their names
const treeOpts = ja ? {} : { names: {} };
function canSave(yes: boolean) {
  for (const id of ['edSave', 'edApply']) $<HTMLButtonElement>(id).disabled = !yes;
}
let opening = 0;
const treeWords = { add: W.add, remove: W.remove, reset: W.resetDefault, newKey: W.newKey, newValue: W.newValue };
function setTab(t: Tab) {
  editing.tab = t;
  for (const b of document.querySelectorAll<HTMLElement>('#editTabs button')) b.classList.toggle('on', b.dataset.tab === t);
  $('edPersona').hidden = t !== 'persona';
  $('edConfig').hidden = t !== 'config';
  $('edModels').hidden = t !== 'models';
  // both tabs edit the same values: each shows what the other changed
  if (t === 'models') drawModelTab();
  else if (t === 'config') drawConfig();
  $('edEnv').hidden = t !== 'env';
}
for (const b of document.querySelectorAll<HTMLElement>('#editTabs button')) b.addEventListener('click', () => setTab((b.dataset.tab as Tab | undefined) ?? 'persona'));

async function openEditor(name: string, current: boolean) {
  if (!desktop?.readPersona || !desktop.readEnv) return;
  const mine = ++opening;
  Object.assign(editing, { name, current, draft: null, env: [], envWas: null, config: null, people: [] });
  // nothing can be saved, and nothing of the last one shows, until this one's files are read
  canSave(false);
  for (const id of ['edTree', 'envRows', 'mdBox', 'cfgTree']) $(id).replaceChildren();
  $('cfgDir').textContent = '';
  $('editTitle').textContent = `${W.edit}: ${name}`;
  $('edNote').textContent = '';
  $('edApply').hidden = !current;
  $<HTMLInputElement>('edRaw').checked = false;
  $('edTree').hidden = false;
  $('edJson').hidden = true;
  setTab('persona');
  openPanel('edit');
  const [p, e, c] = await Promise.all([desktop.readPersona(name), desktop.readEnv(name), desktop.readConfig?.(name)]);
  // another one was opened meanwhile
  if (mine !== opening) return;
  if (c?.error) $('edNote').textContent = `${W.failed} (${c.error})`;
  else if (c) {
    const base = c.default ?? {};
    const local = c.local ?? {};
    editing.config = { base, draft: merge(base, local), local: withoutEmptyLlm(diffFrom(merge(base, local), base)) };
    $('cfgDir').textContent = c.dir ?? '';
    drawConfig();
  }
  if (p.error || p.text === undefined) {
    $('edTree').replaceChildren();
    $('edNote').textContent = `${W.failed} (${p.error ?? '?'})`;
  } else {
    $('edDir').textContent = p.dir ?? '';
    try {
      editing.draft = JSON.parse(p.text) as Json;
      renderTree($('edTree'), editing.draft, treeWords, 0, treeOpts);
    } catch {
      $('edNote').textContent = W.badJson;
    }
  }
  if (e.error) $('edNote').textContent = `${W.failed} (${e.error})`;
  if (e.entries) {
    editing.env = e.entries;
    editing.envWas = e.entries.map(({ key, value }) => ({ key, value }));
  }
  $('envAdd').hidden = !e.entries;
  drawEnv();
  canSave(true);
  // whom she has met, by name (only the running character can say)
  if (current) {
    const r = await core.run('log people');
    if (r.code === 0 && editing.name === name) editing.people = peopleOf(r.lines);
    if (editing.tab === 'models') drawModelTab();
  }
}

function drawModelTab() {
  const c = editing.config;
  if (!c) return void $('mdBox').replaceChildren();
  drawModels($('mdBox'), c.draft, editing.env.map((e) => e.key), { ...MODEL_WORDS[ja ? 'ja' : 'en'], remove: W.remove }, drawModelTab, editing.people);
}

function drawConfig() {
  const c = editing.config;
  if (c) renderTree($('cfgTree'), c.draft, treeWords, 0, { names: ja ? CONFIG_JA : {}, base: c.base, addKeys: true });
}

$('edRaw').addEventListener('change', () => {
  const raw = $<HTMLInputElement>('edRaw').checked;
  const box = $<HTMLTextAreaElement>('edJson');
  if (raw) box.value = JSON.stringify(editing.draft, null, 2);
  else {
    try {
      editing.draft = JSON.parse(box.value) as Json;
      renderTree($('edTree'), editing.draft, treeWords, 0, treeOpts);
      $('edNote').textContent = '';
    } catch (x) {
      $<HTMLInputElement>('edRaw').checked = true;
      $('edNote').textContent = `${W.badJson} (${x instanceof Error ? x.message : String(x)})`;
      return;
    }
  }
  $('edTree').hidden = raw;
  box.hidden = !raw;
});

function drawEnv() {
  const box = $('envRows');
  box.replaceChildren();
  editing.env.forEach((e, i) => {
    const row = document.createElement('div');
    row.className = 'item static env';
    const tx = document.createElement('span');
    tx.className = 'tx';
    const k = document.createElement('span');
    k.className = 't mono';
    k.textContent = e.key;
    tx.append(k);
    if (e.note) {
      const n = document.createElement('span');
      n.className = 's';
      n.textContent = e.note;
      tx.append(n);
    }
    const v = document.createElement('input');
    v.type = 'password';
    v.autocomplete = 'off';
    v.spellcheck = false;
    v.value = e.value;
    v.addEventListener('input', () => (e.value = v.value));
    const eye = document.createElement('button');
    eye.type = 'button';
    eye.className = 'btn';
    eye.textContent = W.show;
    eye.addEventListener('click', () => {
      const shown = v.type === 'text';
      v.type = shown ? 'password' : 'text';
      eye.textContent = shown ? W.show : W.hide;
    });
    const x = document.createElement('button');
    x.type = 'button';
    x.className = 'mini';
    x.textContent = '×';
    x.title = W.remove;
    x.addEventListener('click', () => {
      editing.env.splice(i, 1);
      drawEnv();
    });
    row.append(tx, v, eye, x);
    box.append(row);
  });
}
$('envAdd').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const key = $<HTMLInputElement>('envKey').value.trim();
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) return void ($('edNote').textContent = `${W.failed} (${key || 'KEY'})`);
  const had = editing.env.find((e) => e.key === key);
  if (had) had.value = $<HTMLInputElement>('envVal').value;
  else editing.env.push({ key, value: $<HTMLInputElement>('envVal').value, note: '' });
  $<HTMLInputElement>('envKey').value = '';
  $<HTMLInputElement>('envVal').value = '';
  $('edNote').textContent = '';
  drawEnv();
});

async function saveEdits(): Promise<boolean> {
  if (!desktop?.writePersona || !desktop.writeEnv) return false;
  let text: string;
  if ($<HTMLInputElement>('edRaw').checked) {
    try {
      editing.draft = JSON.parse($<HTMLTextAreaElement>('edJson').value) as Json;
    } catch (x) {
      $('edNote').textContent = `${W.badJson} (${x instanceof Error ? x.message : String(x)})`;
      return false;
    }
  }
  text = JSON.stringify(editing.draft, null, 2);
  const why = editing.draft === null ? '' : await desktop.writePersona(editing.name, text);
  // the .env is written only when it was read and changed: one that could not be read is never written over
  let whyEnv = '';
  if (!why && editing.envWas && envChanged(editing.envWas, editing.env)) {
    const now = editing.env.map(({ key, value }) => ({ key, value }));
    whyEnv = await desktop.writeEnv(editing.name, now, editing.envWas.map((e) => e.key));
    if (!whyEnv) editing.envWas = now;
  }
  // local.toml is written only when it changes (writing it drops its comments; the one before is kept)
  const c = editing.config;
  const local = c ? withoutEmptyLlm(diffFrom(c.draft, c.base)) : null;
  let whyCfg = '';
  if (!why && !whyEnv && c && local && !same(local, c.local)) {
    whyCfg = desktop.writeConfig ? await desktop.writeConfig(editing.name, local) : 'not allowed';
    // a copy: local shares its objects with the draft, so the next edit would change both and look like none
    if (!whyCfg) c.local = structuredClone(local);
  }
  const fail = why || whyEnv || whyCfg;
  $('edNote').textContent = fail ? `${W.failed} (${fail})` : editing.current ? W.saved : W.notRunningApply;
  return !fail;
}
$('edSave').addEventListener('click', () => void saveEdits());
$('edApply').addEventListener('click', async () => {
  if (!(await saveEdits()) || !desktop?.reload) return;
  $('edNote').textContent = W.applying;
  const why = await desktop.reload();
  $('edNote').textContent = why ? `${W.failed} (${why})` : W.saved;
});
