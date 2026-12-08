/**
 * The persona editor: a persona.json shown as folding sections of rows (the same rows as every panel), each value
 * in a field of its kind: text, a number, on/off, a list. Edits go into the draft object in place.
 */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };

/** Short names for the persona's sections (the key shows too). */
export const SECTION_JA: Record<string, string> = {
  lang: '言語',
  header: '動きと気分の一覧',
  repeat: '口癖',
  mood: '気分',
  liveliness: '盛り上がり',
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

type Words = { add: string; remove: string };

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
export function renderTree(box: HTMLElement, value: Json, w: Words, depth = 0): void {
  box.replaceChildren();
  if (Array.isArray(value)) {
    value.forEach((item, i) => box.append(row(String(i + 1), item, (n) => (value[i] = n), w, depth, () => {
      value.splice(i, 1);
      renderTree(box, value, w, depth);
    })));
    const add = el('button', 'btn small', `+ ${w.add}`);
    add.type = 'button';
    add.addEventListener('click', () => {
      const like = value.at(-1);
      value.push(typeof like === 'number' ? 0 : typeof like === 'boolean' ? false : like && typeof like === 'object' ? structuredClone(like) : '');
      renderTree(box, value, w, depth);
    });
    box.append(add);
    return;
  }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) box.append(row(k, value[k]!, (n) => (value[k] = n), w, depth));
  }
}

function row(name: string, v: Json, set: (n: Json) => void, w: Words, depth: number, remove?: () => void): HTMLElement {
  if (v && typeof v === 'object') {
    const d = el('details', 'node');
    const s = el('summary', 'item');
    const tx = el('span', 'tx');
    tx.append(el('span', 't', depth === 0 ? (SECTION_JA[name] ?? name) : name));
    if (depth === 0 && SECTION_JA[name]) tx.append(el('span', 's mono', name));
    s.append(tx, el('span', 'count mono soft', summary(v)));
    if (remove) s.append(removeButton(remove, w));
    d.append(s);
    const inner = el('div', 'kids');
    d.append(inner);
    // drawn when opened: a persona has hundreds of fields
    d.addEventListener('toggle', () => {
      if (d.open && !inner.childElementCount) renderTree(inner, v, w, depth + 1);
    });
    return d;
  }
  const r = el('div', 'leaf');
  r.append(el('span', depth === 0 ? 'k' : 'k mono', depth === 0 ? (SECTION_JA[name] ?? name) : name), field(v, set));
  if (remove) r.append(removeButton(remove, w));
  return r;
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
