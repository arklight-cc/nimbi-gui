import type { Json } from './editor.ts';

/**
 * The editor's model tab: the [llm] section as a list of models (add with +) and, for each job, which model does
 * it. Works on the config being edited (its llm part); saving goes through the config tab's diff like any value.
 */
type Plain = { [k: string]: Json };
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The jobs, by group; the order they are shown in. Matches LLM_JOBS in the kernel. */
export const JOBS = {
  dialogue: ['talk', 'text', 'initiative', 'judge', 'alone', 'dream'],
  extract: ['memory', 'diary'],
} as const;

/** Where a model runs: a known service fills in the URL. */
const PLACES: { id: string; preset: string; baseUrl: string }[] = [
  { id: 'openrouter', preset: 'custom', baseUrl: 'https://openrouter.ai/api/v1' },
  { id: 'lmstudio', preset: 'lmstudio', baseUrl: '' },
  { id: 'ollama', preset: 'ollama', baseUrl: '' },
  { id: 'other', preset: 'custom', baseUrl: '' },
];
function placeOf(p: Plain): string {
  const preset = String(p.preset ?? 'custom');
  const url = String(p.baseUrl ?? '').replace(/\/+$/, '');
  if (preset !== 'custom') return url ? 'other' : preset;
  return PLACES.find((x) => x.baseUrl && x.baseUrl === url)?.id ?? 'other';
}

export type ModelWords = {
  mdModels: string;
  mdAdd: string;
  mdPlace: string;
  mdPlaces: Record<string, string>;
  mdUrl: string;
  mdKey: string;
  mdNoKey: string;
  mdModel: string;
  mdTemp: string;
  mdTempDefault: string;
  mdThink: string;
  mdThinks: Record<string, string>;
  mdName: string;
  mdUsedBy: string;
  mdUnused: string;
  mdJobs: string;
  mdGroups: Record<'dialogue' | 'extract' | 'fallback', string>;
  mdJobNames: Record<string, string>;
  mdSame: string;
  mdNone: string;
  mdKeyHint: string;
  mdPeople: string;
  mdOwner: string;
  mdOthers: string;
  mdAsOthers: string;
  mdByJob: string;
  mdAddPerson: string;
  mdNoPeople: string;
  mdPeopleHint: string;
  remove: string;
};

/** Someone she has met: a stable id and the name shown last. */
export type Person = { id: string; name: string };
/** The lines of `log people` (id, tab, name). */
export const peopleOf = (lines: string[]): Person[] =>
  lines.flatMap((l) => {
    const i = l.indexOf('\t');
    return i > 0 ? [{ id: l.slice(0, i), name: l.slice(i + 1) || l.slice(0, i) }] : [];
  });

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}
function row(label: string, ...field: HTMLElement[]): HTMLElement {
  const d = el('div');
  const dd = el('dd');
  dd.append(...field);
  d.append(el('dt', '', label), dd);
  return d;
}
function select(options: [string, string][], value: string, on: (v: string) => void): HTMLSelectElement {
  const s = el('select');
  for (const [v, t] of options) s.append(new Option(t, v));
  if (!options.some(([v]) => v === value)) s.append(new Option(value, value));
  s.value = value;
  s.addEventListener('change', () => on(s.value));
  return s;
}
function input(value: string, on: (v: string) => void, attrs: Partial<HTMLInputElement> = {}): HTMLInputElement {
  const i = el('input');
  Object.assign(i, attrs);
  i.value = value;
  i.autocomplete = 'off';
  i.spellcheck = false;
  i.addEventListener('change', () => on(i.value));
  return i;
}

/** The llm section of the draft, made when missing. */
type Llm = Plain & { providers: Plain; jobs: Plain; people: Plain };
export function llmOf(draft: Plain): Llm {
  const l = (isPlain(draft.llm) ? draft.llm : (draft.llm = {})) as Plain;
  if (!isPlain(l.providers)) l.providers = {};
  if (!isPlain(l.jobs)) l.jobs = {};
  if (!isPlain(l.people)) l.people = {};
  return l as Llm;
}

/** A local.toml's values without the empty tables llmOf makes while the tab is drawn (looking is no change). */
export function withoutEmptyLlm(local: Plain): Plain {
  if (!isPlain(local.llm)) return local;
  const llm: Plain = { ...local.llm };
  for (const k of ['providers', 'jobs', 'people']) if (isPlain(llm[k]) && !Object.keys(llm[k]).length) delete llm[k];
  const out: Plain = { ...local, llm };
  if (!Object.keys(llm).length) delete out.llm;
  return out;
}

/** A name for a new model not yet used. */
export function freshName(providers: Plain): string {
  for (let i = 1; ; i++) if (!(`model${i}` in providers)) return `model${i}`;
}

/** Gives a model another name, and every job and person pointing at it follows. False when the name is taken or not valid. */
export function rename(l: Llm, from: string, to: string): boolean {
  if (!/^[A-Za-z0-9_-]+$/.test(to) || to in l.providers) return false;
  const out: Plain = {};
  for (const [k, v] of Object.entries(l.providers)) out[k === from ? to : k] = v;
  l.providers = out;
  for (const k of ['dialogue', 'extract', 'fallback']) if (l[k] === from) l[k] = to;
  for (const [j, v] of Object.entries(l.jobs)) if (v === from) l.jobs[j] = to;
  for (const [p, v] of Object.entries(l.people)) if (v === from) l.people[p] = to;
  return true;
}

/** Takes a model away; jobs that used it go back to their group (a group that used it is left empty). */
export function removeModel(l: Llm, name: string): void {
  delete l.providers[name];
  for (const k of ['dialogue', 'extract', 'fallback']) if (l[k] === name) l[k] = '';
  for (const [j, v] of Object.entries(l.jobs)) if (v === name) delete l.jobs[j];
  for (const [p, v] of Object.entries(l.people)) if (v === name) delete l.people[p];
}

/** How a person in [llm] people is shown: their name when known, else the id. */
export const personLabel = (who: string, w: ModelWords, known: Person[] = []): string =>
  who === 'owner' ? w.mdOwner : who === 'others' ? w.mdOthers : (known.find((p) => p.id === who)?.name ?? who);

/** What each model does now, in words (for its card). */
export function usedBy(l: Llm, name: string, w: ModelWords, known: Person[] = []): string[] {
  const out: string[] = [];
  for (const g of ['dialogue', 'extract'] as const) {
    if (l[g] === name) out.push(w.mdGroups[g]);
    for (const j of JOBS[g]) {
      const own = l.jobs[j];
      if (own === name && l[g] !== name) out.push(w.mdJobNames[j] ?? j);
    }
  }
  for (const [p, v] of Object.entries(l.people)) if (v === name) out.push(personLabel(p, w, known));
  if (l.fallback === name) out.push(w.mdGroups.fallback);
  return out;
}

export function drawModels(box: HTMLElement, draft: Plain, envKeys: string[], w: ModelWords, redraw: () => void, known: Person[] = []): void {
  const l = llmOf(draft);
  box.replaceChildren();
  const names = Object.keys(l.providers);

  // ---- which model does each job ----
  const jobs = el('section', 'sec');
  jobs.append(el('span', 'label', w.mdJobs));
  const models: [string, string][] = names.map((n) => [n, `${n}${isPlain(l.providers[n]) && l.providers[n].model ? ` (${String(l.providers[n].model)})` : ''}`]);
  for (const g of ['dialogue', 'extract'] as const) {
    const list = el('dl', 'list modelJobs');
    list.append(row(w.mdGroups[g], select([['', w.mdNone], ...models], String(l[g] ?? ''), (v) => ((l[g] = v), redraw()))));
    for (const j of JOBS[g]) {
      const own = String(l.jobs[j] ?? '');
      const r = row(`　${w.mdJobNames[j] ?? j}`, select([['', w.mdSame], ...models], own, (v) => {
        if (v) l.jobs[j] = v;
        else delete l.jobs[j];
        redraw();
      }));
      r.classList.add('sub');
      list.append(r);
    }
    jobs.append(list);
  }
  const fb = el('dl', 'list modelJobs');
  fb.append(row(w.mdGroups.fallback, select([['', w.mdNone], ...models], String(l.fallback ?? ''), (v) => ((l.fallback = v), redraw()))));
  jobs.append(fb);

  // ---- which model answers whom (wins over the job's) ----
  const people = el('section', 'sec');
  people.append(el('span', 'label', w.mdPeople));
  const pl = el('dl', 'list modelJobs');
  const byId = Object.keys(l.people).filter((k) => k !== 'owner' && k !== 'others');
  for (const who of ['owner', ...byId, 'others']) {
    const named = who !== 'owner' && who !== 'others';
    const field: HTMLElement[] = [
      select([['', named ? w.mdAsOthers : w.mdByJob], ...models], String(l.people[who] ?? ''), (v) => {
        // someone added by name stays listed (as the others) until taken away with ×
        if (v || named) l.people[who] = v;
        else delete l.people[who];
        redraw();
      }),
    ];
    if (named) {
      const x = el('button', 'mini', '×');
      x.type = 'button';
      x.title = w.remove;
      x.addEventListener('click', () => (delete l.people[who], redraw()));
      field.push(x);
    }
    const r = row(personLabel(who, w, known), ...field);
    if (named) r.title = who;
    pl.append(r);
  }
  const free = known.filter((p) => !(p.id in l.people));
  if (free.length) {
    pl.append(row(w.mdAddPerson, select([['', '—'], ...free.map((p): [string, string] => [p.id, p.name])], '', (v) => {
      if (v) l.people[v] = '';
      redraw();
    })));
  }
  people.append(pl, el('p', 'soft small', `${w.mdPeopleHint}${free.length || byId.length ? '' : w.mdNoPeople}`));

  // ---- the models ----
  const list = el('section', 'sec');
  list.append(el('span', 'label', w.mdModels));
  for (const name of names) {
    const p = (isPlain(l.providers[name]) ? l.providers[name] : (l.providers[name] = {})) as Plain;
    const card = el('div', 'modelCard');
    const head = el('div', 'modelHead');
    const nm = input(name, (v) => {
      if (v !== name && rename(l, name, v.trim())) redraw();
      else nm.value = name;
    }, { className: 'mono modelName', title: w.mdName });
    const used = usedBy(l, name, w, known);
    const tag = el('span', 'soft small', used.length ? `${w.mdUsedBy}: ${used.join('・')}` : w.mdUnused);
    const x = el('button', 'mini', '×');
    x.type = 'button';
    x.title = w.remove;
    x.addEventListener('click', () => (removeModel(l, name), redraw()));
    head.append(nm, tag, x);

    const dl = el('dl', 'list');
    const place = placeOf(p);
    dl.append(
      row(w.mdPlace, select(PLACES.map((x) => [x.id, w.mdPlaces[x.id] ?? x.id]), place, (v) => {
        const to = PLACES.find((x) => x.id === v)!;
        p.preset = to.preset;
        p.baseUrl = to.baseUrl;
        if (to.preset !== 'custom') p.apiKeyEnv = '';
        redraw();
      })),
    );
    if (place === 'other') dl.append(row(w.mdUrl, input(String(p.baseUrl ?? ''), (v) => (p.baseUrl = v.trim()), { placeholder: 'https://…/v1' })));
    if (place === 'openrouter' || place === 'other') {
      const key = String(p.apiKeyEnv ?? '');
      dl.append(row(w.mdKey, select([['', w.mdNoKey], ...envKeys.map((k): [string, string] => [k, k])], key, (v) => (p.apiKeyEnv = v))));
    }
    dl.append(row(w.mdModel, input(String(p.model ?? ''), (v) => ((p.model = v.trim()), redraw()), { placeholder: place === 'openrouter' ? 'qwen/qwen3.8-27b' : '' })));
    const t = input(p.temperature === undefined ? '' : String(p.temperature), (v) => {
      const n = Number(v);
      if (v.trim() === '') delete p.temperature;
      else if (Number.isFinite(n) && n >= 0 && n <= 2) p.temperature = n;
      else t.value = p.temperature === undefined ? '' : String(p.temperature);
    }, { type: 'number', min: '0', max: '2', step: '0.1', placeholder: w.mdTempDefault });
    dl.append(row(w.mdTemp, t));
    dl.append(row(w.mdThink, select(['off', 'on', 'model'].map((k): [string, string] => [k, w.mdThinks[k] ?? k]), String(p.thinking ?? 'off'), (v) => (p.thinking = v))));
    card.append(head, dl);
    list.append(card);
  }
  const add = el('button', 'item');
  add.type = 'button';
  const tx = el('span', 'tx');
  tx.append(el('span', 't', w.mdAdd));
  add.append(el('span', 'plus', '+'), tx);
  add.addEventListener('click', () => {
    const n = freshName(l.providers);
    l.providers[n] = { preset: 'custom', baseUrl: PLACES[0]!.baseUrl, apiKeyEnv: envKeys.find((k) => /KEY/i.test(k)) ?? '', model: '', thinking: 'off' };
    redraw();
  });
  list.append(add, el('p', 'soft small', w.mdKeyHint));

  box.append(jobs, people, list);
}

export const MODEL_WORDS: Record<'ja' | 'en', Omit<ModelWords, 'remove'>> = {
  ja: {
    mdModels: 'モデル',
    mdAdd: 'モデルを足す',
    mdPlace: '使う場所',
    mdPlaces: { openrouter: 'OpenRouter', lmstudio: 'LM Studio', ollama: 'Ollama', other: 'そのほか（URL を入れる）' },
    mdUrl: 'URL',
    mdKey: '鍵',
    mdNoKey: '（なし）',
    mdModel: 'モデル名',
    mdTemp: '温度',
    mdTempDefault: '既定',
    mdThink: '考える',
    mdThinks: { off: 'しない（速い）', on: 'する', model: 'モデルに任せる' },
    mdName: '名前（仕事の割り当てで使います）',
    mdUsedBy: '担当',
    mdUnused: 'まだ担当なし',
    mdJobs: '仕事の担当',
    mdGroups: { dialogue: '会話', extract: '裏の仕事', fallback: '予備（落ちたとき）' },
    mdJobNames: {
      talk: '通話の返事',
      text: '文字の返事',
      initiative: '自分から話す',
      judge: '話すかの判断',
      alone: 'ひとりの時間',
      dream: '夢',
      memory: '記憶',
      diary: '日記',
    },
    mdPeople: '相手ごとのモデル',
    mdOwner: 'あなた',
    mdOthers: 'ほかの人',
    mdAsOthers: '（ほかの人と同じ）',
    mdByJob: '（仕事の担当のまま）',
    mdAddPerson: '人を足す',
    mdNoPeople: 'nimbi が話したことのある人を、ここに足せます。',
    mdPeopleHint: '返事をするとき、相手に決めたモデルを仕事の担当より先に使います。何人かにまとめて返すときは「ほかの人」になります。',
    mdSame: '（上と同じ）',
    mdNone: '（なし）',
    mdKeyHint: '鍵は .env タブで足すと、ここで選べます。温度は空なら既定、低いほど落ち着き、高いほど自由になります。',
  },
  en: {
    mdModels: 'Models',
    mdAdd: 'Add a model',
    mdPlace: 'Runs on',
    mdPlaces: { openrouter: 'OpenRouter', lmstudio: 'LM Studio', ollama: 'Ollama', other: 'Other (enter a URL)' },
    mdUrl: 'URL',
    mdKey: 'Key',
    mdNoKey: '(none)',
    mdModel: 'Model',
    mdTemp: 'Temperature',
    mdTempDefault: 'default',
    mdThink: 'Thinking',
    mdThinks: { off: 'Off (faster)', on: 'On', model: "Model's default" },
    mdName: 'Name (used to assign jobs)',
    mdUsedBy: 'Does',
    mdUnused: 'No job yet',
    mdJobs: 'Who does what',
    mdGroups: { dialogue: 'Talking', extract: 'Background', fallback: 'Fallback (when one is down)' },
    mdJobNames: {
      talk: 'Replies in a call',
      text: 'Replies in text',
      initiative: 'Speaking first',
      judge: 'Whether to speak',
      alone: 'Time alone',
      dream: 'Dreams',
      memory: 'Memory',
      diary: 'Diary',
    },
    mdPeople: 'Model by person',
    mdOwner: 'You',
    mdOthers: 'Everyone else',
    mdAsOthers: '(same as everyone else)',
    mdByJob: '(by the job)',
    mdAddPerson: 'Add a person',
    mdNoPeople: ' People she has talked with can be added here.',
    mdPeopleHint: 'A model set for the person she answers is used before the one for the job. Answering several people at once counts as everyone else.',
    mdSame: '(same as above)',
    mdNone: '(none)',
    mdKeyHint: 'Add a key in the .env tab and it can be picked here. Leave the temperature empty for the default; lower is steadier, higher freer.',
  },
};
