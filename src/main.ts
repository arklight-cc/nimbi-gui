/**
 * The GUI page (docs/DESIGN.md §10). The desktop opens it with the window's address and a token after #, and
 * offers a small bridge (window.nimbiDesktop) for what only the desktop can do: her avatar's place in the GUI,
 * and the window's own buttons. Opened elsewhere (a browser), it works without the bridge.
 */
import { configValue, Core, parseFloors } from './core.ts';
import { wordsFor, type Words } from './i18n.ts';

type Rect = { x: number; y: number; width: number; height: number };
interface DesktopBridge {
  /** The GUI's display language setting ('' follows the system). */
  language: string;
  /** Where her place in the GUI is (CSS pixels from the window's content corner). */
  stage(rect: Rect): void;
  /** Put her in her place in the GUI, or back on the desktop (she is also dragged in and out). */
  dock(): void;
  undock(): void;
  /** Whether she is inside the GUI now, and when that changes. */
  onDocked(cb: (inside: boolean) => void): void;
  onMaximized(cb: (max: boolean) => void): void;
  minimize(): void;
  maximize(): void;
  close(): void;
}
const desktop = (globalThis as { nimbiDesktop?: DesktopBridge }).nimbiDesktop;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const W: Words = wordsFor(desktop?.language || navigator.language);

// the words into the page
for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = W[el.dataset.t as keyof Words] ?? el.dataset.t!;
for (const el of document.querySelectorAll<HTMLInputElement>('[data-t-placeholder]')) el.placeholder = W[el.dataset.tPlaceholder as keyof Words];
document.documentElement.lang = W === wordsFor('ja') ? 'ja' : 'en';

// pages: on the home page she stands in the middle; on the others in a column on the left
let page = 'home';
const showPage = (name: string) => {
  page = name;
  document.body.classList.toggle('home', name === 'home');
  for (const t of document.querySelectorAll<HTMLElement>('.tab')) t.classList.toggle('on', t.dataset.page === name);
  for (const p of document.querySelectorAll<HTMLElement>('.page')) p.classList.toggle('on', p.id === `page-${name}`);
  tellStage();
  void refresh();
};
document.body.classList.add('home');
for (const t of document.querySelectorAll<HTMLElement>('.tab')) t.addEventListener('click', () => showPage(t.dataset.page!));
$('close').addEventListener('click', () => (desktop ? desktop.close() : window.close()));
if (desktop) {
  $('min').addEventListener('click', () => desktop.minimize());
  $('max').addEventListener('click', () => desktop.maximize());
  desktop.onMaximized((max) => $('maxIcon').setAttribute('href', max ? '#i-restore' : '#i-max'));
  $('top').addEventListener('dblclick', (e) => {
    if (!(e.target as HTMLElement).closest('button')) desktop.maximize();
  });
} else for (const id of ['min', 'max']) $(id).hidden = true;

// her avatar: the button under her puts her out (she sinks into the bottom of her place and rises from the
// bottom of the screen) and brings her back the same way; the desktop moves her. Where she was last is kept.
const awayNotes = () => document.querySelectorAll<HTMLElement>('.stage .away');
/** Her window in the stage shown now: as tall as it, her shape wide, in the middle (her feet at its bottom). */
function stageRect(): Rect {
  const r = $(page === 'home' ? 'stageHome' : 'stageSide').getBoundingClientRect();
  const height = r.height - 6;
  const width = Math.min(r.width - 6, height * 0.62);
  return { x: Math.round(r.x + (r.width - width) / 2), y: Math.round(r.y + 3), width: Math.round(width), height: Math.round(height) };
}
const tellStage = () => desktop?.stage(stageRect());
let inside = false;
function showAvatar() {
  document.body.classList.toggle('away', !inside);
  for (const a of awayNotes()) a.hidden = inside;
  $('avatarIcon').setAttribute('href', inside ? '#i-out' : '#i-in');
  $('avatarText').textContent = inside ? W.putOutside : W.bringIn;
}
if (desktop) {
  const watch = new ResizeObserver(tellStage);
  watch.observe($('stageHome'));
  watch.observe($('stageSide'));
  tellStage();
  if (localStorage.getItem('avatar') !== 'outside') desktop.dock();
  let first = true;
  desktop.onDocked((v) => {
    inside = v;
    showAvatar();
    // her place for next time: not the answer at the start (before she is in)
    if (!first) localStorage.setItem('avatar', v ? 'inside' : 'outside');
    first = false;
  });
  $('avatarBtn').addEventListener('click', () => (inside ? desktop.undock() : desktop.dock()));
  showAvatar();
} else {
  $('avatarBtn').hidden = true;
  document.body.classList.add('away');
  for (const a of awayNotes()) a.hidden = false;
}

// the core
const hash = new URLSearchParams(location.hash.slice(1));
const core = new Core(hash.get('url') ?? 'ws://127.0.0.1:7461', hash.get('token') ?? '');
history.replaceState(null, '', location.pathname); // the token out of the address bar

// the conversation under her. chat: written to her as a DM, she answers in text. VC: the call, what she heard and
// what she said aloud; written words there she answers aloud.
type Mode = 'chat' | 'vc';
type Msg = { mode: Mode; who: 'me' | 'her'; text: string };
const msgs: Msg[] = [];
let mode: Mode = localStorage.getItem('talkMode') === 'vc' ? 'vc' : 'chat';
function addMsg(m: Msg) {
  msgs.push(m);
  if (msgs.length > 300) msgs.splice(0, msgs.length - 300);
  if (m.mode === mode) showMsgs();
}
function showMsgs() {
  const box = $('msgs');
  const atEnd = box.scrollTop + box.clientHeight >= box.scrollHeight - 4;
  const shown = msgs.filter((m) => m.mode === mode).slice(-100);
  const empty = document.createElement('div');
  empty.className = 'empty';
  empty.textContent = mode === 'chat' ? W.chatEmpty : W.vcEmpty;
  box.replaceChildren(
    ...(shown.length
      ? shown.map((m) => {
          const d = document.createElement('div');
          d.className = `msg ${m.who}`;
          d.textContent = m.text;
          return d;
        })
      : [empty]),
  );
  if (atEnd || shown.length) box.scrollTop = box.scrollHeight;
}
function setMode(m: Mode) {
  mode = m;
  localStorage.setItem('talkMode', m);
  document.body.classList.toggle('vc', m === 'vc');
  for (const b of document.querySelectorAll<HTMLElement>('.mode')) b.classList.toggle('on', b.dataset.mode === m);
  $<HTMLInputElement>('say').placeholder = m === 'chat' ? W.sayChat : W.sayVc;
  showMsgs();
}
for (const b of document.querySelectorAll<HTMLElement>('.mode')) b.addEventListener('click', () => setMode(b.dataset.mode as Mode));
async function send() {
  const input = $<HTMLInputElement>('say');
  const text = input.value.replace(/\s+/g, ' ').trim();
  if (!text) return;
  input.value = '';
  // in the call the core tells what she heard (brain.heard); a DM it does not
  if (mode === 'chat') addMsg({ mode, who: 'me', text });
  const r = await core.run(`${mode === 'chat' ? 'dm' : 'chat'} ${text}`);
  if (r.code !== 0) $('homeNote').textContent = `${W.failed} (${r.lines.at(-1) ?? r.code})`;
}
$('send').addEventListener('click', () => void send());
$('say').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.isComposing) void send();
});
setMode(mode);

core.on('brain.said', (d) => {
  const e = d as { said?: string; via?: string };
  if (e.said) addMsg({ mode: e.via === 'text' ? 'chat' : 'vc', who: 'her', text: e.said });
});
core.on('brain.heard', (d) => {
  const e = d as { text?: string; kind?: string };
  if (e.text && e.kind !== 'noise' && e.kind !== 'dropped') addMsg({ mode: 'vc', who: 'me', text: e.text });
});
core.on('brain.sleep', () => void refreshState());
core.on('voice.joined', () => setCall(true));
core.on('voice.left', () => setCall(false));
let call: boolean | null = null;
function setCall(v: boolean) {
  call = v;
  showCall();
  void refreshState();
}
function showCall() {
  // the button's colour says it: green to join, red while in the call
  const b = $('callBtn');
  b.className = `round ${call ? 'leave' : 'join'}`;
  b.title = call ? W.leaveCall : W.joinCall;
}
$('callBtn').addEventListener('click', () => void runButton(call ? 'leave' : 'join', $('homeNote')));
showCall();

let sleeping = false;
$('sleepBtn').addEventListener('click', () => void runButton(sleeping ? 'sleep wake' : 'sleep now', $('homeNote')));
$('stopBtn').title = W.stopTalking;

async function refreshState() {
  const r = await core.run('sleep');
  const state = /^(awake|bed|asleep|groggy|dozing)\b/.exec(r.lines[0] ?? '')?.[1] as keyof Words | undefined;
  // her state shows only while she is not simply awake (asleep, dozing, ...)
  $('stateChip').textContent = state ? W[state] : (r.lines[0] ?? '');
  $('stateChip').hidden = state === 'awake' || !$('stateChip').textContent;
  // one button: sleep while she is up, wake while she is not
  sleeping = !!state && state !== 'awake';
  $('sleepIcon').setAttribute('href', sleeping ? '#i-sun' : '#i-moon');
  $('sleepBtn').title = sleeping ? W.wake : W.sleepNow;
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

async function refreshCharacter() {
  const [cfg, icon, welcome] = [await core.run('config get persona'), await core.run('icon'), coreName];
  const dir = String(configValue(cfg.lines, 'persona.dir') ?? '');
  const name = String(configValue(cfg.lines, 'persona.name') ?? '') || welcome;
  $('cName').textContent = name;
  $('charName').textContent = name;
  $('nameTag').textContent = name;
  $('charInitial').textContent = [...name][0]?.toUpperCase() ?? 'n';
  showIcon();
  $('cPersona').textContent = dir;
  $('cLang').textContent = dir.split(/[\\/]/).filter(Boolean).pop() ?? '—';
  $('cIcon').textContent = icon.code === 0 ? (icon.lines[0] ?? '') : W.none;
}

// the character's icon: the desktop serves it beside the page (none: her initial on a colour)
function showIcon() {
  const img = $<HTMLImageElement>('charImg');
  img.onload = () => {
    img.hidden = false;
    $('charInitial').hidden = true;
  };
  img.onerror = () => {
    img.hidden = true;
    $('charInitial').hidden = false;
  };
  img.src = `character-icon.png?${Date.now()}`;
}

// logs: the last lines, then following
let following: { stop: () => void } | null = null;
const logLines: string[] = [];
function showLogs() {
  const find = $<HTMLInputElement>('lFind').value.trim().toLowerCase();
  const kind = $<HTMLSelectElement>('lKind').value;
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
    if (page === 'logs') showLogs();
  });
}

// the buttons that run one command (the note beside them says how it went)
async function runButton(line: string, note: HTMLElement) {
  const r = await core.run(line);
  note.textContent = `${line}: ${r.code === 0 ? W.done : `${W.failed} (${r.lines.at(-1) ?? r.code})`}`;
  void refresh();
}
for (const b of document.querySelectorAll<HTMLElement>('[data-run]')) {
  const note = b.closest('#page-character') ? $('charNote') : b.closest('#page-voice') ? $('vNote') : $('homeNote');
  b.addEventListener('click', () => void runButton(b.dataset.run!, note));
}
$('vSet').addEventListener('click', () => {
  const v = Math.round(Number($<HTMLInputElement>('vVoice').value));
  const q = Math.round(Number($<HTMLInputElement>('vQuiet').value));
  if (!Number.isFinite(v) || !Number.isFinite(q) || v > 0 || q > 0) return void ($('vNote').textContent = W.failed);
  void runButton(`vol ${v} ${q}`, $('vNote'));
});
$('vAuto').addEventListener('click', () => void runButton('vol auto', $('vNote')));

async function refresh() {
  if (page === 'home') await refreshState();
  else if (page === 'voice') await refreshFloors();
  else if (page === 'character') await refreshCharacter();
  else if (page === 'logs') showLogs();
}

let coreName = 'nimbi';
async function connect(): Promise<void> {
  $('conn').className = 'dot';
  $('connText').textContent = W.connecting;
  for (;;) {
    try {
      const w = await core.connect();
      coreName = w.core;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  $('conn').className = 'dot ok';
  $('connText').textContent = W.connected;
  $('homeNote').textContent = '';
  core.subscribe();
  followLogs();
  await refreshCharacter();
  await refresh();
}
core.onLost = () => {
  $('conn').className = 'dot bad';
  $('connText').textContent = W.connecting;
  $('homeNote').textContent = W.lost;
  following = null;
  void connect();
};
setInterval(() => void (page === 'voice' ? refreshFloors() : undefined), 5000);
void connect();
