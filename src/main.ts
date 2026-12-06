/**
 * The GUI page (docs/DESIGN.md §10). The desktop opens it with the window's address and a token after #, and
 * offers a small bridge (window.nimbiDesktop) for what only the desktop can do: her avatar's place in the GUI,
 * and the window's own buttons. Opened elsewhere (a browser), it works without the bridge.
 *
 * The home is her room (after the owner's Stitch design): she stands in the open place on the left, her name
 * and what she said last under her; big tiles on the right; panels slide in over the tiles.
 */
import { configValue, Core, parseFloors } from './core.ts';
import { wordsFor, type Words } from './i18n.ts';
import { clock, readSetting, ROOMS, roomFor, themeOf, type Room, type ThemeSetting } from './theme.ts';

type Rect = { x: number; y: number; width: number; height: number };
interface DesktopBridge {
  /** The GUI's display language setting ('' follows the system). */
  language: string;
  /** Where her place in the GUI is (CSS pixels from the window's content corner). */
  stage(rect: Rect, view?: Rect, over?: Rect[]): void;
  /** Put her in her place in the GUI, or back on the desktop. */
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
const ja = W === wordsFor('ja');

// the words into the page
for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = W[el.dataset.t as keyof Words] ?? el.dataset.t!;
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
  desktop.onMaximized((max) => $('maxIcon').setAttribute('href', max ? '#i-restore' : '#i-max'));
  $('top').addEventListener('dblclick', (e) => {
    if (!(e.target as HTMLElement).closest('button')) desktop.maximize();
  });
} else for (const id of ['min', 'max']) $(id).hidden = true;

// the panels over the tiles: one at a time; Escape or the cross closes it
let panel = '';
function openPanel(name: string) {
  const [which, sub] = name.split(':') as [string, string | undefined];
  panel = which;
  for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.hidden = p.id !== `panel-${which}`;
  tellStage();
  if (which === 'chat') {
    if (sub === 'dm' || sub === 'vc') setMode(sub);
    $('say').focus();
  }
  void refresh();
}
function closePanel() {
  panel = '';
  for (const p of document.querySelectorAll<HTMLElement>('.panel')) p.hidden = true;
  tellStage();
}
for (const b of document.querySelectorAll<HTMLElement>('[data-open]')) b.addEventListener('click', () => openPanel(b.dataset.open!));
for (const b of document.querySelectorAll<HTMLElement>('[data-close]')) b.addEventListener('click', closePanel);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && panel) closePanel();
});

// her avatar: the open place on the left is hers. The wide tile puts her out (she sinks into the bottom of her
// place and rises from the bottom of the screen) and brings her back the same way; the desktop moves her.
/**
 * Her place: the open area on the left. Her waist is at the top of the box of what she said last; below it she goes
 * on under the box down to the bottom of the window, where the window cuts her (the owner). The GUI's boxes are cut
 * out of her, so they are in front of her.
 */
const UPPER = 0.58;
const box = (r: DOMRect): Rect => ({ x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) });
function stageView(): Rect {
  const her = document.querySelector('.her')!.getBoundingClientRect();
  return { x: 0, y: Math.round(her.y), width: Math.round(innerWidth), height: Math.round(innerHeight - her.y) };
}
function stageRect(): Rect {
  const her = document.querySelector('.her')!.getBoundingClientRect();
  const said = document.querySelector('.said')!.getBoundingClientRect();
  // no taller than the screen: Windows shrinks a window taller than it (and she with it). Her waist stays at the box.
  const height = Math.min((said.y - her.y) / UPPER, screen.availHeight - 16);
  const width = height * 0.62;
  // her middle a little right of the area's, so her name under her on the left stays clear
  const middle = her.x + her.width * 0.6;
  return { x: Math.round(middle - width / 2), y: Math.round(said.y - height * UPPER), width: Math.round(width), height: Math.round(height) };
}
/**
 * A box with round corners as thin strips (the desktop cuts rectangles: a plain one would leave a square notch in
 * her at a round corner).
 */
function rounded(r: Rect, radius: number): Rect[] {
  const k = Math.min(radius, r.width / 2, r.height / 2);
  if (k < 2) return [r];
  const out: Rect[] = [{ x: r.x, y: r.y + k, width: r.width, height: r.height - 2 * k }];
  for (let d = 0; d < k; d += 2) {
    const h = Math.min(2, k - d);
    const dy = k - (d + h / 2);
    const inset = Math.round(k - Math.sqrt(Math.max(0, k * k - dy * dy)));
    const w = r.width - 2 * inset;
    out.push({ x: r.x + inset, y: r.y + d, width: w, height: h }, { x: r.x + inset, y: r.y + r.height - d - h, width: w, height: h });
  }
  return out;
}
const meets = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
/** The GUI's boxes over her (only those that meet her window). */
function overHer(her: Rect): Rect[] {
  return [...document.querySelectorAll<HTMLElement>('.said, .tile, .panel:not([hidden]), .chip')]
    .filter((e) => e.offsetParent)
    .map((e) => ({ r: box(e.getBoundingClientRect()), radius: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 }))
    .filter(({ r }) => meets(r, her))
    .flatMap(({ r, radius }) => rounded(r, radius));
}
const tellStage = () => {
  const her = stageRect();
  desktop?.stage(her, stageView(), overHer(her));
};
let inside = false;
function showAvatar() {
  $('away').hidden = inside;
  $('avatarIcon').setAttribute('href', inside ? '#i-open' : '#i-enter');
  $('avatarText').textContent = inside ? W.putOutside : W.bringIn;
  $('avatarSub').textContent = inside ? W.outsideSub : W.insideSub;
}
if (desktop) {
  const watch = new ResizeObserver(tellStage);
  watch.observe($('stage'));
  watch.observe(document.querySelector('.said')!);
  watch.observe(document.querySelector('.side')!);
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
  $('avatarTile').addEventListener('click', () => (inside ? desktop.undock() : desktop.dock()));
  showAvatar();
} else {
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
  void core.run(`${mode === 'dm' ? 'dm' : 'chat'} ${text}`).then((r) => {
    if (r.code !== 0) $('homeNote').textContent = `${W.failed} (${r.lines.at(-1) ?? r.code})`;
  });
});
setMode(mode);

core.on('brain.said', (d) => {
  const e = d as { said?: string; via?: string };
  if (!e.said) return;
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
  $('callLabel').textContent = call ? W.callLive : W.callJoin;
  $('callTimer').textContent = call ? clock((Date.now() - callSince) / 1000) : '00:00';
}
setInterval(() => call && showCall(), 1000);
$('callTile').addEventListener('click', () => void runButton(call ? 'leave' : 'join', $('homeNote')));
showCall();

// sleep: one tile, sleep while she is up and wake while she is not; her state in the pill at the top
let sleeping = false;
$('sleepTile').addEventListener('click', () => void runButton(sleeping ? 'sleep wake' : 'sleep now', $('homeNote')));
async function refreshState() {
  const r = await core.run('sleep');
  const state = /^(awake|bed|asleep|groggy|dozing)\b/.exec(r.lines[0] ?? '')?.[1] as keyof Words | undefined;
  $('stateText').textContent = state ? W[state] : (r.lines[0] ?? '…');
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

async function refreshCharacter() {
  const [cfg, icon] = [await core.run('config get persona'), await core.run('icon')];
  const dir = String(configValue(cfg.lines, 'persona.dir') ?? '');
  herName = String(configValue(cfg.lines, 'persona.name') ?? '') || coreName;
  $('cName').textContent = herName;
  $('charName').textContent = herName;
  $('cPersona').textContent = dir;
  $('cLang').textContent = dir.split(/[\\/]/).filter(Boolean).pop() ?? '—';
  $('cIcon').textContent = icon.code === 0 ? (icon.lines[0] ?? '') : W.none;
}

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
  const v = Math.round(Number($<HTMLInputElement>('vVoice').value));
  const q = Math.round(Number($<HTMLInputElement>('vQuiet').value));
  if (!Number.isFinite(v) || !Number.isFinite(q) || v > 0 || q > 0) return void ($('vNote').textContent = W.failed);
  void runButton(`vol ${v} ${q}`, $('vNote'));
});
$('vAuto').addEventListener('click', () => void runButton('vol auto', $('vNote')));

async function refresh() {
  await refreshState();
  if (panel === 'voice') await refreshFloors();
  else if (panel === 'character') await refreshCharacter();
  else if (panel === 'logs') showLogs();
}

let coreName = 'nimbi';
async function connect(): Promise<void> {
  $('conn').className = 'dot wait';
  $('statePill').title = W.connecting;
  for (;;) {
    try {
      const w = await core.connect();
      coreName = w.core;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  $('conn').className = 'dot';
  $('statePill').title = W.connected;
  $('homeNote').textContent = '';
  core.subscribe();
  followLogs();
  await refreshCharacter();
  await refresh();
}
core.onLost = () => {
  $('conn').className = 'dot bad';
  $('statePill').title = W.connecting;
  $('homeNote').textContent = W.lost;
  following = null;
  void connect();
};
setInterval(() => void (panel === 'voice' ? refreshFloors() : undefined), 5000);
void connect();
