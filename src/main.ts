/**
 * The GUI page (docs/DESIGN.md §10). The desktop opens it with the window's address and a token after #, and
 * offers a small bridge (window.nimbiDesktop) for what only the desktop can do: moving her avatar in and out.
 * Opened elsewhere (a browser), it works without the bridge, the avatar buttons hidden.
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
  /** She is dragged over the GUI (dropped now she would come in). */
  onOver(cb: (over: boolean) => void): void;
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

// pages
let page = 'home';
const showPage = (name: string) => {
  page = name;
  for (const t of document.querySelectorAll<HTMLElement>('.tab')) t.classList.toggle('on', t.dataset.page === name);
  for (const p of document.querySelectorAll<HTMLElement>('.page')) p.classList.toggle('on', p.id === `page-${name}`);
  void refresh();
};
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

// her avatar: in her stage on the left while she is inside; dragged out she goes on the desktop, dragged back
// onto the GUI she comes in (the desktop does the dragging). Where she was last is kept for the next start.
function stageRect(): Rect {
  const r = $('stage').getBoundingClientRect();
  // the hint under her stays visible
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height - 26) };
}
if (desktop) {
  new ResizeObserver(() => desktop.stage(stageRect())).observe($('stage'));
  desktop.stage(stageRect());
  if (localStorage.getItem('avatar') !== 'outside') desktop.dock();
  let first = true;
  desktop.onDocked((inside) => {
    document.body.classList.toggle('away', !inside);
    $('away').hidden = inside;
    // her place for next time: not the answer at the start (before she is in)
    if (!first) localStorage.setItem('avatar', inside ? 'inside' : 'outside');
    first = false;
  });
  desktop.onOver((over) => document.body.classList.toggle('over', over));
} else {
  document.body.classList.add('away');
  $('away').hidden = false;
}

// the core
const hash = new URLSearchParams(location.hash.slice(1));
const core = new Core(hash.get('url') ?? 'ws://127.0.0.1:7461', hash.get('token') ?? '');
history.replaceState(null, '', location.pathname); // the token out of the address bar
let replies = 0;

core.on('brain.said', (d) => {
  const said = (d as { said?: string }).said;
  if (!said) return;
  replies++;
  $('replies').textContent = String(replies);
  $('lastSaid').textContent = said;
});
core.on('brain.sleep', () => void refreshState());
core.on('voice.joined', () => setCall(true));
core.on('voice.left', () => setCall(false));
let call: boolean | null = null;
function setCall(v: boolean) {
  call = v;
  void refreshState();
}

async function refreshState() {
  const r = await core.run('sleep');
  const state = /^(awake|bed|asleep|groggy|dozing)\b/.exec(r.lines[0] ?? '')?.[1] as keyof Words | undefined;
  $('state').textContent = state ? W[state] : (r.lines[0] ?? '…');
  const chips: HTMLElement[] = [];
  if (call !== null) {
    const c = document.createElement('span');
    c.className = call ? 'chip live' : 'chip off';
    c.textContent = call ? W.inCall : W.notInCall;
    chips.push(c);
  }
  $('chips').replaceChildren(...chips);
}

async function refreshFloors() {
  const r = await core.run('vol');
  const f = parseFloors(r.lines[0] ?? '');
  $('floor').textContent = f ? String(f.voice) : '—';
  // the floor on a scale from -80 dB (hears everything) to 0
  $('floorBar').style.width = f ? `${Math.max(0, Math.min(100, ((f.voice + 80) / 80) * 100))}%` : '0';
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

// the buttons that run one command
async function runButton(line: string, note: HTMLElement) {
  const r = await core.run(line);
  note.textContent = `${line}: ${r.code === 0 ? W.done : `${W.failed} (${r.lines.at(-1) ?? r.code})`}`;
  void refresh();
}
for (const b of document.querySelectorAll<HTMLElement>('[data-run]')) b.addEventListener('click', () => void runButton(b.dataset.run!, $('homeNote')));
$('vSet').addEventListener('click', () => {
  const v = Math.round(Number($<HTMLInputElement>('vVoice').value));
  const q = Math.round(Number($<HTMLInputElement>('vQuiet').value));
  if (!Number.isFinite(v) || !Number.isFinite(q) || v > 0 || q > 0) return void ($('vNote').textContent = W.failed);
  void runButton(`vol ${v} ${q}`, $('vNote'));
});
$('vAuto').addEventListener('click', () => void runButton('vol auto', $('vNote')));

async function refresh() {
  if (page === 'home') await Promise.all([refreshState(), refreshFloors()]);
  else if (page === 'voice') await refreshFloors();
  else if (page === 'character') await refreshCharacter();
  else if (page === 'logs') showLogs();
}

let coreName = 'nimbi';
async function connect(): Promise<void> {
  $('conn').className = 'dot';
  $('connText').textContent = W.connecting;
  $('state').textContent = W.connecting;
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
setInterval(() => void (page === 'home' || page === 'voice' ? refreshFloors() : undefined), 5000);
void connect();
