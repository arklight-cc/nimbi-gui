/**
 * The GUI's own dialog (the owner's UI kit, 2026-12-09): a card over a dimmed window, with a small label, a title,
 * a few words and the buttons in a foot. Never the browser's confirm(): it looks like nothing else here.
 * Enter is the main button, Esc and a click outside are cancel.
 */
export type Ask = {
  eyebrow?: string;
  title: string;
  text?: string;
  ok: string;
  cancel: string;
  /** The main button red: it takes something away. */
  danger?: boolean;
};

/** nimbi's face, as in the kit's dialog badge. */
const FACE =
  '<svg width="22" height="22" viewBox="0 0 512 512" fill="none" aria-hidden="true">' +
  '<path d="M106 134C106 119.641 117.641 108 132 108H214C222.837 108 230 115.163 230 124V138C230 146.837 222.837 154 214 154H152V204C152 212.837 144.837 220 136 220H122C113.163 220 106 212.837 106 204V134Z" fill="#F2F4F8"/>' +
  '<path d="M406 134C406 119.641 394.359 108 380 108H298C289.163 108 282 115.163 282 124V138C282 146.837 289.163 154 298 154H360V204C360 212.837 367.163 220 376 220H390C398.837 220 406 212.837 406 204V134Z" fill="#F2F4F8"/>' +
  '<path d="M106 346C106 360.359 117.641 372 132 372H214C222.837 372 230 364.837 230 356V342C230 333.163 222.837 326 214 326H152V276C152 267.163 144.837 260 136 260H122C113.163 260 106 267.163 106 276V346Z" fill="#F2F4F8"/>' +
  '<path d="M406 346C406 360.359 394.359 372 380 372H298C289.163 372 282 364.837 282 356V342C282 333.163 289.163 326 298 326H360V276C360 267.163 367.163 260 376 260H390C398.837 260 406 267.163 406 276V346Z" fill="#F2F4F8"/>' +
  '<rect x="166" y="172" width="180" height="136" rx="34" fill="#F2F4F8"/>' +
  '<rect x="210" y="208" width="28" height="64" rx="14" fill="#242D3D"/><rect x="274" y="208" width="28" height="64" rx="14" fill="#242D3D"/></svg>';

export function ask(o: Ask): Promise<boolean> {
  const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls: string, text?: string) => {
    const e = document.createElement(tag);
    e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const back = el('div', 'dlgBack');
  const box = el('section', 'dlg');
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  const head = el('header', 'dlgHead');
  const badge = el('span', 'dlgBadge');
  badge.innerHTML = FACE;
  const titles = el('div', '');
  if (o.eyebrow) titles.append(el('div', 'dlgEyebrow', o.eyebrow));
  const h = el('h2', 'dlgTitle', o.title);
  h.id = 'dlgTitle';
  box.setAttribute('aria-labelledby', h.id);
  titles.append(h);
  const x = el('button', 'mini');
  x.type = 'button';
  x.dataset.close = '';
  x.setAttribute('aria-label', o.cancel);
  x.innerHTML = '<svg class="ic"><use href="#i-close"/></svg>';
  const group = el('div', 'dlgTitleGroup');
  group.append(badge, titles);
  head.append(group, x);
  box.append(head);
  if (o.text) {
    const body = el('div', 'dlgBody');
    body.append(el('p', 'dlgText', o.text));
    box.append(body);
  }
  const foot = el('footer', 'dlgFoot');
  const no = el('button', 'btn', o.cancel);
  no.type = 'button';
  no.append(el('span', 'kbd', 'Esc'));
  const yes = el('button', o.danger ? 'btn danger' : 'btn primary', o.ok);
  yes.type = 'button';
  yes.append(el('span', 'kbd', 'Enter'));
  const acts = el('div', 'dlgActs');
  acts.append(no, yes);
  foot.append(acts);
  box.append(foot);
  back.append(box);
  document.body.append(back);
  const before = document.activeElement as HTMLElement | null;
  yes.focus();

  return new Promise((done) => {
    const end = (v: boolean) => {
      document.removeEventListener('keydown', key, true);
      back.classList.add('out');
      setTimeout(() => back.remove(), 160);
      before?.focus?.();
      done(v);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        end(false);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        end(true);
      }
    };
    document.addEventListener('keydown', key, true);
    yes.addEventListener('click', () => end(true));
    no.addEventListener('click', () => end(false));
    x.addEventListener('click', () => end(false));
    back.addEventListener('mousedown', (e) => {
      if (e.target === back) end(false);
    });
  });
}
