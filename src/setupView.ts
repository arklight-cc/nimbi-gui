/**
 * The first setup's screen (src/setup.ts holds what it writes). Step 1 is the welcome on the stripes; steps 2 to 7
 * are one card with the steps along the top and back / later / next under it.
 */
import { ask } from './dialog.ts';
import type { Json } from './editor.ts';
import type { Words } from './i18n.ts';
import { type Choices, downloads, emptyChoices, envEntries, features, localConfig, NAME, sizeText, STT_MODELS } from './setup.ts';

export type SetupBridge = {
  characters?(): Promise<{ name: string; exists: boolean }[]>;
  newChoices?(): Promise<{ langs: string[]; personas: { name: string; langs: string[] }[] }>;
  newCharacter?(o: { name: string; lang?: string; persona?: string }): Promise<string>;
  readEnv?(name: string): Promise<{ entries?: { key: string; value: string; note: string }[]; error?: string }>;
  writeEnv?(name: string, entries: { key: string; value: string }[]): Promise<string>;
  readConfig?(name: string): Promise<{ default?: Record<string, Json>; error?: string }>;
  writeConfig?(name: string, local: Record<string, Json>): Promise<string>;
  switchTo?(name: string): Promise<string>;
  testLlm?(o: { url: string; key: string }): Promise<{ ok: boolean; models?: string[]; error?: string }>;
  modelsHave?(): Promise<string[]>;
  discordCheck?(token: string): Promise<DiscordCheck>;
  discordInvite?(id: string): Promise<string>;
  minimize(): void;
  maximize(): void;
  close(): void;
};

export type DiscordCheck = {
  ok: boolean;
  error?: string;
  id?: string;
  name?: string;
  intent?: boolean;
  guilds?: { id: string; name: string; owner: string }[];
};

const LAST = 7;
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function setupScreen(W: Words, desktop: SetupBridge | undefined, uiLang: string) {
  const root = $('setup');
  let step = 1;
  let c: Choices = emptyChoices(uiLang);
  let choices: { langs: string[]; personas: { name: string; langs: string[] }[] } = { langs: [], personas: [] };
  let taken: string[] = [];
  let busy = false;
  // 'first': the first start, from the welcome; 'new': another character, from the character panel (no welcome,
  // the download step only when something is still to fetch, closing leaves the app open)
  let mode: 'first' | 'new' = 'first';
  let have: string[] = [];
  // called when the new character screen is given up (the start's picker shows again)
  let onGiveUp: (() => void) | undefined;
  const names = W.suStepNames.split(',');

  // ---- the welcome's logo: the stripes move, the eyes glance and blink, the bubble and the sparkle breathe
  // (the owner's Stitch page)
  const t0 = performance.now();
  function tick(now: number) {
    if (root.hidden) return void (ticking = false);
    const t = now - t0;
    $('suStripes').style.transform = `translate3d(${(((t % 1100) / 1100) * 56.5685).toFixed(2)}px, 0, 0)`;
    if (step === 1) {
      const em = t % 8500;
      const ease = (x: number) => 1 - (1 - x) ** 3;
      let gx = 0;
      if (em >= 2800 && em < 2960) gx = 14 * ease((em - 2800) / 160);
      else if (em >= 2960 && em < 4100) gx = 14;
      else if (em >= 4100 && em < 4260) gx = 14 * (1 - ease((em - 4100) / 160));
      else if (em >= 6300 && em < 6460) gx = -14 * ease((em - 6300) / 160);
      else if (em >= 6460 && em < 7600) gx = -14;
      else if (em >= 7600 && em < 7760) gx = -14 * (1 - ease((em - 7600) / 160));
      let sy = 1;
      if (em >= 1600 && em < 1740) sy = Math.max(0.12, Math.abs(em - 1600 - 70) / 70);
      else if (em >= 5300 && em < 5440) sy = Math.max(0.12, Math.abs(em - 5300 - 70) / 70);
      $('suEyes').setAttribute('transform', `translate(${(256 + gx).toFixed(2)}, 240) scale(1, ${sy.toFixed(3)}) translate(-256, -240)`);
      const b = 1 + 0.055 * Math.sin((t / 1900) * Math.PI * 2);
      $('suBubble').setAttribute('transform', `translate(414, 356) scale(${b.toFixed(4)}) translate(-414, -356)`);
      const sp = 0.88 + 0.2 * Math.sin((t / 1600) * Math.PI * 2);
      const sr = Math.sin((t / 3200) * Math.PI * 2) * 14;
      $('suSparkle').setAttribute('transform', `translate(76, 237) rotate(${sr.toFixed(2)}) scale(${sp.toFixed(3)}) translate(-76, -237)`);
      const tk = 0.92 + 0.12 * Math.cos((t / 1400) * Math.PI * 2);
      $('suTicks').setAttribute('transform', `translate(420, 90) scale(${tk.toFixed(3)}) translate(-420, -90)`);
    }
    requestAnimationFrame(tick);
  }
  let ticking = false;

  // ---- the steps: which are shown, numbered from 1 in that order
  function order(): number[] {
    const all = [1, 2, 3, 4, 5, 6, 7];
    if (mode === 'first') return all;
    return all.filter((s) => s !== 1 && (s !== 5 || downloads(c, have).length > 0));
  }
  const first = () => order()[0]!;
  const next = () => order().find((s) => s > step) ?? LAST;
  const prev = () => [...order()].reverse().find((s) => s < step) ?? first();
  function drawSteps() {
    const nav = $('suSteps');
    nav.replaceChildren();
    order().forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'suStep' + (s < step ? ' done' : s === step ? ' now' : '');
      b.innerHTML = '<span class="bar"></span><span class="nm"></span>';
      b.querySelector('.nm')!.textContent = `${i + 1}. ${names[s - 1]}`;
      b.addEventListener('click', () => s < step && go(s));
      nav.append(b);
    });
  }
  // the pages' "STEP 0n" follow the numbering shown
  function numberPages() {
    const o = order();
    for (const p of root.querySelectorAll<HTMLElement>('.suPage')) {
      const e = p.querySelector<HTMLElement>('.suEyebrow');
      if (!e) continue;
      e.dataset.text ??= e.textContent ?? '';
      const i = o.indexOf(Number(p.dataset.step));
      e.textContent = e.dataset.text.replace(/STEP \d+/, `STEP ${String(i + 1).padStart(2, '0')}`);
    }
  }
  function go(n: number) {
    step = Math.max(first(), Math.min(LAST, n));
    root.classList.toggle('welcome', step === 1);
    $('su1').hidden = step !== 1;
    $('suMain').hidden = step === 1;
    for (const p of root.querySelectorAll<HTMLElement>('.suPage')) p.hidden = Number(p.dataset.step) !== step;
    $('suSkip').hidden = step === 2 || step === LAST;
    $('suBack').hidden = step === first();
    $('suNextLabel').textContent = step === LAST ? W.suLaunch : W.suNext;
    $('suNote').textContent = '';
    if (step === 5) drawDownloads();
    if (step === LAST) drawSummary();
    numberPages();
    drawSteps();
    (step === 1 ? $('suStart') : $('suNext')).focus();
  }

  // ---- 1: the display language (the GUI's own; the page is loaded again in it)
  for (const b of root.querySelectorAll<HTMLElement>('#suLang button')) {
    b.classList.toggle('on', b.dataset.lang === uiLang);
    b.addEventListener('click', () => {
      if (b.dataset.lang === uiLang) return;
      localStorage.setItem('uiLang', b.dataset.lang!);
      sessionStorage.setItem('setupOpen', '1');
      location.reload();
    });
  }
  $('suStart').addEventListener('click', () => go(2));

  // ---- 2: name, language, persona
  function drawLangs() {
    const sel = $<HTMLSelectElement>('suCharLang');
    sel.replaceChildren(...choices.langs.map((l) => new Option(l === 'ja' ? '日本語' : l === 'en' ? 'English' : l, l)));
    if (!choices.langs.includes(c.lang)) c.lang = choices.langs[0] ?? c.lang;
    sel.value = c.lang;
    drawPersonas();
  }
  function drawPersonas() {
    const box = $('suPersonas');
    const list = choices.personas.filter((p) => p.langs.includes(c.lang));
    if (!list.some((p) => p.name === c.persona)) c.persona = list.find((p) => p.name === 'nimbi-persona-default')?.name ?? list[0]?.name ?? '';
    box.replaceChildren();
    if (!list.length) {
      const p = document.createElement('p');
      p.className = 'suHint';
      p.textContent = W.suPersonaNone;
      box.append(p);
    }
    for (const p of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'suChoice' + (p.name === c.persona ? ' on' : '');
      b.innerHTML = '<span class="t"></span><span class="s mono"></span>';
      b.querySelector('.t')!.textContent = p.name.replace(/^nimbi-persona-/, '');
      b.querySelector('.s')!.textContent = p.langs.join(' · ');
      b.addEventListener('click', () => {
        c.persona = p.name;
        drawPersonas();
      });
      box.append(b);
    }
  }
  $('suCharLang').addEventListener('change', () => {
    c.lang = $<HTMLSelectElement>('suCharLang').value;
    for (const r of ['fast', 'accurate'] as const) if (!STT_MODELS.find((m) => m.id === c.stt[r])?.langs.includes(c.lang)) c.stt[r] = '';
    drawPersonas();
    drawStt();
  });
  $('suName').addEventListener('input', () => {
    c.name = $<HTMLInputElement>('suName').value.trim();
    $('suName').classList.remove('bad');
    $('suNameErr').hidden = true;
  });
  function checkName(): boolean {
    const bad = !NAME.test(c.name) ? W.suNameErr : taken.includes(c.name) ? W.suNameTaken : '';
    $('suName').classList.toggle('bad', !!bad);
    $('suNameErr').textContent = bad;
    $('suNameErr').hidden = !bad;
    if (bad) $('suName').focus();
    return !bad;
  }

  // ---- 3: the conversation model
  function pick(seg: string, v: string) {
    for (const b of root.querySelectorAll<HTMLElement>(`#${seg} button`)) b.classList.toggle('on', b.dataset.v === v);
  }
  function drawModel() {
    const m = c.model;
    pick('suModelSeg', m.kind);
    pick('suLocalApp', m.app);
    $('suModelForm').hidden = m.kind === 'none';
    $('suModelNone').hidden = m.kind !== 'none';
    $('suLocalApp').hidden = m.kind !== 'local';
    $('suUrlRow').hidden = m.kind !== 'cloud';
    $('suKeyRow').hidden = m.kind !== 'cloud';
    $('suLocalHint').hidden = m.kind !== 'local';
    $<HTMLInputElement>('suUrl').value = m.url;
    $<HTMLInputElement>('suKey').value = m.key;
    $<HTMLInputElement>('suModel').value = m.model;
  }
  for (const b of root.querySelectorAll<HTMLElement>('#suModelSeg button')) {
    b.addEventListener('click', () => {
      c.model.kind = b.dataset.v as Choices['model']['kind'];
      testShown('', '');
      drawModel();
    });
  }
  for (const b of root.querySelectorAll<HTMLElement>('#suLocalApp button')) {
    b.addEventListener('click', () => {
      c.model.app = b.dataset.v === 'ollama' ? 'ollama' : 'lmstudio';
      testShown('', '');
      drawModel();
    });
  }
  $('suUrl').addEventListener('input', () => (c.model.url = $<HTMLInputElement>('suUrl').value));
  $('suKey').addEventListener('input', () => (c.model.key = $<HTMLInputElement>('suKey').value));
  $('suModel').addEventListener('input', () => (c.model.model = $<HTMLInputElement>('suModel').value));
  function testShown(ok: string, err: string) {
    $('suTestOk').textContent = ok;
    $('suTestOk').hidden = !ok;
    $('suTestErr').textContent = err;
    $('suTestErr').hidden = !err;
    $('suUrl').classList.toggle('bad', !!err && c.model.kind === 'cloud');
    $('suKey').classList.toggle('bad', !!err && c.model.kind === 'cloud');
  }
  $('suTest').hidden = !desktop?.testLlm;
  $('suTest').addEventListener('click', async () => {
    if (!desktop?.testLlm) return;
    const m = c.model;
    const url = m.kind === 'cloud' ? m.url.trim() : m.app === 'ollama' ? 'http://127.0.0.1:11434/v1' : 'http://127.0.0.1:1234/v1';
    testShown('', '');
    $('suTestOk').textContent = W.suTesting;
    $('suTestOk').hidden = false;
    const r = await desktop.testLlm({ url, key: m.kind === 'cloud' ? m.key.trim() : '' });
    if (!r.ok) return testShown('', `${W.failed} (${r.error ?? '?'})`);
    const models = r.models ?? [];
    $('suModelList').replaceChildren(...models.map((x) => new Option(x, x)));
    if (!c.model.model && models.length === 1) {
      c.model.model = models[0]!;
      $<HTMLInputElement>('suModel').value = c.model.model;
    }
    testShown(models.length ? W.suTestOkModels.replace('{n}', String(models.length)) : W.suTestOk, '');
  });

  // ---- 4: voice and hearing
  for (const b of root.querySelectorAll<HTMLElement>('#suTts button')) {
    b.addEventListener('click', () => {
      c.tts = (b.dataset.v ?? '') as Choices['tts'];
      pick('suTts', c.tts);
    });
  }
  const sttSel = { fast: 'suSttFast', accurate: 'suSttSure' } as const;
  function drawStt() {
    for (const r of ['fast', 'accurate'] as const) {
      const sel = $<HTMLSelectElement>(sttSel[r]);
      sel.replaceChildren(
        new Option(W.suNone, ''),
        ...STT_MODELS.filter((m) => m.langs.includes(c.lang)).map((m) => new Option(`${m.label} — ${sizeText(m.mb)}`, m.id)),
      );
      sel.value = c.stt[r];
    }
  }
  for (const r of ['fast', 'accurate'] as const) {
    $(sttSel[r]).addEventListener('change', () => (c.stt[r] = $<HTMLSelectElement>(sttSel[r]).value));
  }

  // ---- 5: what the first start fetches
  function drawDownloads() {
    const list = downloads(c, have);
    const label = { embed: W.suDlEmbed, turn: W.suDlTurn, stt: W.suDlStt };
    $('suDlList').replaceChildren(
      ...list.map((d) => {
        const row = document.createElement('div');
        row.className = 'suDl';
        row.innerHTML = '<span class="tx"><b></b><small></small></span><span class="mono"></span>';
        row.querySelector('b')!.textContent = `${label[d.what]} — ${d.label}`;
        row.querySelector('small')!.textContent = d.what === 'embed' ? W.suDlEmbedNote : '';
        row.querySelector('.mono')!.textContent = sizeText(d.mb);
        return row;
      }),
    );
    $('suDlSum').textContent = sizeText(list.reduce((a, d) => a + d.mb, 0));
  }

  // ---- 6: Discord
  const discordOn = $<HTMLInputElement>('suDiscordOn');
  function drawDiscord() {
    discordOn.checked = c.discord.on;
    $('suDiscordForm').classList.toggle('off', !c.discord.on);
  }
  discordOn.addEventListener('change', () => {
    c.discord.on = discordOn.checked;
    drawDiscord();
  });
  $('suToken').addEventListener('input', () => {
    c.discord.token = $<HTMLInputElement>('suToken').value;
    dcReset();
  });
  $('suGuild').addEventListener('input', () => (c.discord.guild = $<HTMLInputElement>('suGuild').value));
  $('suOwner').addEventListener('input', () => {
    c.discord.owner = $<HTMLInputElement>('suOwner').value;
    $('suDcOwnerNote').hidden = true;
  });

  // with the token alone: who the bot is, the intent it needs, the invite, and the server and owner filled in
  let dcBot = '';
  let dcGuilds: { id: string; name: string; owner: string }[] = [];
  let dcInviting = false;
  let dcAsked = 0;
  $('suDcCheckRow').hidden = !desktop?.discordCheck;
  function dcShown(ok: string, err: string) {
    $('suDcOk').textContent = ok;
    $('suDcOk').hidden = !ok;
    $('suDcErr').textContent = err;
    $('suDcErr').hidden = !err;
    $('suToken').classList.toggle('bad', !!err);
  }
  function dcReset() {
    dcBot = '';
    dcGuilds = [];
    dcInviting = false;
    dcAsked++;
    dcShown('', '');
    for (const id of ['suDcIntent', 'suDcInviteRow', 'suDcPickRow', 'suDcOwnerNote']) $(id).hidden = true;
  }
  function useGuild(g: { id: string; owner: string }) {
    c.discord.guild = g.id;
    $<HTMLInputElement>('suGuild').value = g.id;
    if (g.owner) {
      c.discord.owner = g.owner;
      $<HTMLInputElement>('suOwner').value = g.owner;
      $('suDcOwnerNote').hidden = false;
    }
  }
  async function dcCheck() {
    const token = c.discord.token.trim();
    if (!desktop?.discordCheck || !token) return;
    const asked = ++dcAsked;
    dcShown(W.suDcChecking, '');
    const r = await desktop.discordCheck(token).catch((x: unknown) => ({ ok: false, error: String(x) }) as DiscordCheck);
    if (asked !== dcAsked) return; // the token changed meanwhile
    if (!r.ok) return dcShown('', r.error === 'token' ? W.suDcBadToken : `${W.failed} (${r.error ?? '?'})`);
    dcBot = r.id ?? '';
    dcGuilds = r.guilds ?? [];
    const where = dcGuilds.length ? W.suDcInGuilds.replace('{n}', String(dcGuilds.length)) : W.suDcNoGuild;
    dcShown(W.suDcBot.replace('{name}', r.name || dcBot), '');
    $('suDcErr').textContent = dcGuilds.length ? '' : where;
    $('suDcErr').hidden = !!dcGuilds.length;
    $('suDcIntent').hidden = !!r.intent;
    $('suDcInviteRow').hidden = !dcBot || !desktop.discordInvite;
    $('suDcInviteNote').textContent = dcInviting ? W.suDcInviteNote : '';
    const pick = $<HTMLSelectElement>('suDcPick');
    pick.replaceChildren(...dcGuilds.map((g) => new Option(g.name, g.id)));
    $('suDcPickRow').hidden = dcGuilds.length < 2;
    const now = dcGuilds.find((g) => g.id === c.discord.guild.trim());
    if (now) pick.value = now.id;
    else if (dcGuilds[0]) useGuild(dcGuilds[0]);
  }
  $('suDcCheck').addEventListener('click', () => void dcCheck());
  $('suToken').addEventListener('change', () => void dcCheck());
  $('suDcPick').addEventListener('change', () => {
    const g = dcGuilds.find((x) => x.id === $<HTMLSelectElement>('suDcPick').value);
    if (g) useGuild(g);
  });
  $('suDcInvite').addEventListener('click', async () => {
    if (!dcBot || !desktop?.discordInvite) return;
    dcInviting = true;
    $('suDcInviteNote').textContent = W.suDcInviteNote;
    await desktop.discordInvite(dcBot);
  });
  // back from the browser after the invite: look again
  window.addEventListener('focus', () => {
    if (dcInviting && !root.hidden && step === 6) void dcCheck();
  });

  // ---- the hidden keys: shown while asked
  for (const b of root.querySelectorAll<HTMLElement>('.suEye')) {
    b.innerHTML = EYE;
    b.title = W.show;
    b.addEventListener('click', () => {
      const i = $<HTMLInputElement>(b.dataset.for!);
      const shown = i.type === 'text';
      i.type = shown ? 'password' : 'text';
      b.innerHTML = shown ? EYE : EYE_OFF;
      b.title = shown ? W.show : W.hide;
    });
  }

  // ---- 7: what is on and off, and where she stands
  function drawSummary() {
    $('suReadyName').textContent = c.name;
    const f = features(c);
    const rows: [string, boolean, number][] = [
      [W.suTalk, f.talk, 3],
      [W.suVoiceRow, f.voice, 4],
      [W.suHearRow, f.hearing, 4],
      ['Discord', f.discord, 6],
    ];
    $('suSummary').replaceChildren(
      ...rows.map(([name, on, at]) => {
        const r = document.createElement('div');
        r.className = 'suRow' + (on ? '' : ' off');
        r.innerHTML = '<b></b>';
        r.querySelector('b')!.textContent = name;
        if (on) {
          const t = document.createElement('span');
          t.className = 'tag';
          t.textContent = W.suOn;
          r.append(t);
        } else {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'btn small';
          b.textContent = W.suSetNow;
          b.addEventListener('click', () => go(at));
          r.append(b);
        }
        return r;
      }),
    );
    $<HTMLInputElement>('suOutside').checked = c.outside;
  }
  $('suOutside').addEventListener('change', () => (c.outside = $<HTMLInputElement>('suOutside').checked));

  // ---- making it: the character, its .env, its local.toml; then the desktop starts it
  async function make() {
    if (busy || !desktop?.newCharacter || !desktop.switchTo) return;
    busy = true;
    $('suNote').textContent = W.suMaking;
    try {
      let why = await desktop.newCharacter({ name: c.name, lang: c.lang, persona: c.persona || undefined });
      if (!why && desktop.readEnv && desktop.writeEnv) {
        const e = await desktop.readEnv(c.name);
        why = e.error ?? (await desktop.writeEnv(c.name, envEntries(c, e.entries ?? [])));
      }
      if (!why && desktop.readConfig && desktop.writeConfig) {
        const cfg = await desktop.readConfig(c.name);
        const kernel = cfg.default?.kernel as { packages?: unknown } | undefined;
        const packages = Array.isArray(kernel?.packages) ? kernel.packages.map(String) : [];
        why = cfg.error ?? (await desktop.writeConfig(c.name, localConfig(c, packages)));
      }
      if (!why) {
        localStorage.setItem('avatar', c.outside ? 'outside' : 'inside');
        why = await desktop.switchTo(c.name);
      }
      if (why) {
        $('suNote').textContent = `${W.failed} (${why})`;
        return;
      }
      close();
    } finally {
      busy = false;
    }
  }

  // ---- the foot and the keys
  $('suBack').addEventListener('click', () => go(prev()));
  $('suSkip').addEventListener('click', () => go(next()));
  $('suNext').addEventListener('click', () => {
    if (step === 2 && !checkName()) return;
    if (step === LAST) return void make();
    go(next());
  });
  root.addEventListener('keydown', (e) => {
    if (root.hidden || document.querySelector('.dlgBack')) return;
    const typing = e.target instanceof HTMLTextAreaElement;
    if (e.key === 'Enter' && !typing && !(e.target instanceof HTMLButtonElement)) {
      e.preventDefault();
      (step === 1 ? $('suStart') : $('suNext')).click();
    } else if (e.key === 'Escape' && step > first()) {
      e.preventDefault();
      $('suBack').click();
    }
  });
  $('suMin').addEventListener('click', () => desktop?.minimize());
  $('suMax').addEventListener('click', () => desktop?.maximize());
  // closing asks first; on the first start (no character to go back to) it quits the app
  $('suClose').addEventListener('click', async () => {
    // Esc or a click outside goes on with the setup
    const isFirst = mode === 'first';
    const stop = await ask({
      eyebrow: isFirst ? 'SETUP' : 'NEW CHARACTER',
      title: isFirst ? W.suAbortTitle : W.suAbortNewTitle,
      text: W.suAbortText,
      ok: W.suAbort,
      cancel: W.suContinue,
      danger: true,
    });
    if (!stop) return;
    if (!isFirst || taken.length) {
      close();
      onGiveUp?.();
    } else desktop?.close();
  });

  function close() {
    root.hidden = true;
    sessionStorage.removeItem('setupOpen');
  }

  return {
    async open(how: 'first' | 'new' = 'first', giveUp?: () => void) {
      mode = how;
      onGiveUp = giveUp;
      $('suCharTitle').textContent = how === 'new' ? W.suCharTitleNew : W.suCharTitle;
      have = desktop?.modelsHave ? await desktop.modelsHave().catch(() => []) : [];
      if (desktop?.newChoices) choices = await desktop.newChoices().catch(() => choices);
      taken = desktop?.characters ? (await desktop.characters().catch(() => [])).map((x) => x.name) : [];
      c = emptyChoices(choices.langs.includes(uiLang) ? uiLang : (choices.langs[0] ?? uiLang));
      $<HTMLInputElement>('suName').value = '';
      for (const id of ['suUrl', 'suKey', 'suModel', 'suToken', 'suGuild', 'suOwner']) $<HTMLInputElement>(id).value = '';
      drawLangs();
      drawModel();
      pick('suTts', c.tts);
      drawStt();
      drawDiscord();
      dcReset();
      testShown('', '');
      root.hidden = false;
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(tick);
      }
      go(first());
    },
  };
}

// the eye, open and struck through (drawn here: the page's icon set has none)
const EYE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7c2 0 3.7.6 5.1 1.5M22 12s-3.6 7-10 7c-2 0-3.7-.6-5.1-1.5"/><path d="M3 3l18 18"/></svg>';
