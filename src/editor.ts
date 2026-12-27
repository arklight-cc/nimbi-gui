/**
 * The persona and config editors: a persona.json, or a character's config, shown as folding sections of rows (the
 * same rows as every panel), each value in a field of its kind: text, a number, on/off, a list. Edits go into the
 * draft object in place. The config is shown merged (default.toml with local.toml on top); a value that differs
 * from default.toml is marked and can be put back, and what differs is saved as local.toml.
 */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Short names for the persona's sections (the key shows too). */
export const SECTION_JA: Record<string, string> = {
  lang: '言語',
  header: '動きと気分の一覧',
  repeat: '口癖',
  mood: '気分',
  liveliness: '盛り上がり',
  voice: '声',
  delivery: '話し方（声）',
  prompt: 'プロンプト',
  dialogue: '会話',
  initiative: '自分から話す',
  alone: 'ひとりの時間',
  sleep: '眠り',
  presence: '通話への出入り',
  text: '文字のチャット',
  dm: 'DM',
  memory: '記憶',
  check: '確認',
  texts: '指示文',
};

/** A field is long text when it has a line break or is longer than this. */
const LONG = 30;

export function isLong(s: string): boolean {
  return s.includes('\n') || s.length > LONG;
}

/** A one-line summary of a value, for a folded section. */
export function summary(v: Json): string {
  if (Array.isArray(v)) return `${v.length}`;
  if (v && typeof v === 'object') return `${Object.keys(v).length}`;
  if (typeof v === 'string') return v.length > 40 ? `${v.slice(0, 40)}…` : v;
  return String(v);
}

/** Short names for the config's sections (the key shows too). */
export const CONFIG_JA: Record<string, string> = {
  kernel: 'コア',
  packages: '部品のパッケージ',
  modules: '部品の設定',
  window: 'ウィンドウ',
  persona: '性格と言語',
  llm: '会話のモデル',
  embed: '記憶の埋め込み',
  tts: '話す声',
  stt: '聞き取り',
  turn: '話の区切り',
  audio: '音',
  discord: 'Discord',
  presence: '通話への出入り',
  talk: '会話',
  text: '文字のチャット',
  dm: 'DM',
  memory: '記憶',
  brain: '頭',
  body: '体',
};

type Plain = { [k: string]: Json };
const isPlain = (v: unknown): v is Plain => typeof v === 'object' && v !== null && !Array.isArray(v);

/** The core's merge: objects merge key by key, anything else (lists too) is replaced by the later one. */
export function merge(base: Plain, over: Plain): Plain {
  const out: Plain = structuredClone(base);
  for (const [k, v] of Object.entries(over)) {
    const b = out[k];
    out[k] = isPlain(b) && isPlain(v) ? merge(b, v) : structuredClone(v);
  }
  return out;
}

export function same(a: Json | undefined, b: Json | undefined): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** What in edited differs from base: the local.toml that, merged on base, gives edited. */
export function diffFrom(edited: Plain, base: Plain): Plain {
  const out: Plain = {};
  for (const [k, v] of Object.entries(edited)) {
    const b = base[k];
    if (isPlain(v) && isPlain(b)) {
      const d = diffFrom(v, b);
      if (Object.keys(d).length) out[k] = d;
    } else if (!same(v, b)) out[k] = v;
  }
  return out;
}

type EnvPair = { key: string; value: string };
/** Whether the .env must be written: only when it was read (null: not read, or it failed) and something changed. */
export function envChanged(was: EnvPair[] | null, now: EnvPair[] | null): boolean {
  if (!was || !now) return false;
  return was.length !== now.length || was.some((e, i) => e.key !== now[i]!.key || e.value !== now[i]!.value);
}

/** A typed-in value for a new key: true/false, a number, {} for a section, [] for a list, else text. A long id stays text. */
export function typed(s: string): Json {
  const t = s.trim();
  if (t === 'true' || t === 'false') return t === 'true';
  if (t === '{}') return {};
  if (t === '[]') return [];
  // a Discord id has more digits than a number keeps
  if (/^-?\d+$/.test(t) && !Number.isSafeInteger(Number(t))) return t;
  if (t !== '' && Number.isFinite(Number(t))) return Number(t);
  return s;
}

type Words = { add: string; remove: string; reset?: string; newKey?: string; newValue?: string };

/** names: the top sections' short names; base: the values it is compared with (marks and puts back); addKeys: new keys in sections. */
export type TreeOpts = { names?: Record<string, string>; base?: Json; addKeys?: boolean };

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function grow(t: HTMLTextAreaElement) {
  t.style.height = 'auto';
  t.style.height = `${Math.min(t.scrollHeight + 2, 480)}px`;
}

/** A field for a value that is not an object or list; set() puts the new value in its place. */
function field(v: Json, set: (n: Json) => void): HTMLElement {
  if (typeof v === 'boolean') {
    const c = el('input');
    c.type = 'checkbox';
    c.checked = v;
    c.addEventListener('change', () => set(c.checked));
    return c;
  }
  if (typeof v === 'number') {
    const n = el('input', 'num');
    n.type = 'number';
    n.step = 'any';
    n.value = String(v);
    n.addEventListener('input', () => {
      if (n.value !== '' && Number.isFinite(Number(n.value))) set(Number(n.value));
    });
    return n;
  }
  const s = v === null ? '' : String(v);
  if (isLong(s)) {
    const t = el('textarea');
    t.value = s;
    t.spellcheck = false;
    t.addEventListener('input', () => {
      set(t.value);
      grow(t);
    });
    requestAnimationFrame(() => grow(t));
    return t;
  }
  const i = el('input');
  i.value = s;
  i.spellcheck = false;
  i.addEventListener('input', () => set(i.value));
  return i;
}

/** Rows for an object's keys, or a list's items, inside box. */
export function renderTree(box: HTMLElement, value: Json, w: Words, depth = 0, o: TreeOpts = {}): void {
  box.replaceChildren();
  const again = () => renderTree(box, value, w, depth, o);
  if (Array.isArray(value)) {
    value.forEach((item, i) => box.append(row(String(i + 1), item, (n) => (value[i] = n), w, depth, { ...o, base: undefined }, again, () => {
      value.splice(i, 1);
      again();
    })));
    const add = el('button', 'btn small', `+ ${w.add}`);
    add.type = 'button';
    add.addEventListener('click', () => {
      const like = value.at(-1);
      value.push(typeof like === 'number' ? 0 : typeof like === 'boolean' ? false : like && typeof like === 'object' ? structuredClone(like) : '');
      again();
    });
    box.append(add);
    return;
  }
  if (value && typeof value === 'object') {
    const base = isPlain(o.base) ? o.base : undefined;
    for (const k of Object.keys(value)) {
      // a key the base has not can be taken away; one it has is put back to the base's value instead
      const remove = o.base !== undefined && !(base && k in base) ? () => {
        delete value[k];
        again();
      } : undefined;
      box.append(row(k, value[k]!, (n) => (value[k] = n), w, depth, { ...o, base: base?.[k] }, again, remove));
    }
    if (o.addKeys) box.append(addKeyForm(value, w, again));
  }
}

function addKeyForm(value: Plain, w: Words, again: () => void): HTMLElement {
  const f = el('form', 'leaf addKey');
  const k = el('input', 'mono');
  k.placeholder = w.newKey ?? 'key';
  k.spellcheck = false;
  const v = el('input', 'mono');
  v.placeholder = w.newValue ?? 'value';
  v.spellcheck = false;
  const b = el('button', 'btn small', `+ ${w.add}`);
  b.type = 'submit';
  f.append(k, v, b);
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = k.value.trim();
    if (!key || key in value) return k.focus();
    value[key] = typed(v.value);
    again();
  });
  return f;
}

function row(name: string, v: Json, set: (n: Json) => void, w: Words, depth: number, o: TreeOpts, again: () => void, remove?: () => void): HTMLElement {
  const label = depth === 0 ? (o.names ?? SECTION_JA)[name] : undefined;
  if (v && typeof v === 'object') {
    const d = el('details', 'node');
    const s = el('summary', 'item');
    const tx = el('span', 'tx');
    tx.append(el('span', 't', label ?? name));
    if (label) tx.append(el('span', 's mono', name));
    s.append(tx, el('span', 'count mono soft', summary(v)));
    if (o.base !== undefined && !Array.isArray(v) && !same(v, o.base ?? undefined)) s.classList.add('changed');
    if (remove) s.append(removeButton(remove, w));
    else if (Array.isArray(v) && o.base !== undefined && !same(v, o.base)) s.append(resetButton(() => (set(structuredClone(o.base!)), again()), w));
    d.append(s);
    const inner = el('div', 'kids');
    d.append(inner);
    // drawn when opened: a persona has hundreds of fields
    d.addEventListener('toggle', () => {
      if (d.open && !inner.childElementCount) renderTree(inner, v, w, depth + 1, o);
    });
    return d;
  }
  const r = el('div', 'leaf');
  const changed = () => o.base !== undefined && !same(v, o.base);
  r.append(el('span', label ? 'k' : 'k mono', label ?? name), field(v, (n) => {
    v = n;
    set(n);
    r.classList.toggle('changed', changed());
  }));
  r.classList.toggle('changed', changed());
  if (remove) r.append(removeButton(remove, w));
  else if (o.base !== undefined) r.append(resetButton(() => (set(structuredClone(o.base!)), again()), w));
  return r;
}

function resetButton(reset: () => void, w: Words): HTMLElement {
  const b = el('button', 'mini reset', '↺');
  b.type = 'button';
  b.title = w.reset ?? 'reset';
  b.setAttribute('aria-label', b.title);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    reset();
  });
  return b;
}

function removeButton(remove: () => void, w: Words): HTMLElement {
  const b = el('button', 'mini', '×');
  b.type = 'button';
  b.title = w.remove;
  b.setAttribute('aria-label', w.remove);
  b.addEventListener('click', (e) => {
    e.preventDefault();
    remove();
  });
  return b;
}
