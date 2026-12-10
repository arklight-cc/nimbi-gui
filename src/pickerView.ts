/**
 * The start's character picker (the owner's Stitch design, 2026-12-10), like a browser's profile picker: when the
 * app starts with two or more characters, which one to talk with. The core has already started the last one; picking
 * it just closes the picker, picking another switches to it. 「新しく作る」 opens the new character screen.
 * The switch at the bottom right (also in the character panel) turns the picker off for the next starts.
 */
import type { Words } from './i18n.ts';

export type Card = { name: string; last: boolean; exists: boolean; current: boolean; lang: string; persona: string; icon: string | null };

export type PickerBridge = {
  characterCards?(): Promise<Card[]>;
  switchTo?(name: string): Promise<string>;
  minimize(): void;
  maximize(): void;
  close(): void;
};

const KEY = 'pickAtStart';
/** Whether the picker shows at the start (on unless turned off). */
export const pickAtStart = () => localStorage.getItem(KEY) !== '0';
export const setPickAtStart = (on: boolean) => localStorage.setItem(KEY, on ? '1' : '0');

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function pickerScreen(W: Words, desktop: PickerBridge | undefined, onNew: () => void, onError: (why: string) => void) {
  const root = $('picker');
  let cards: HTMLElement[] = [];
  let at = 0;
  // the lime frame shows once the keys are used (a mouse needs none)
  let keyed = false;
  let ticking = false;
  const t0 = performance.now();
  function tick(now: number) {
    if (root.hidden) return void (ticking = false);
    $('pkStripes').style.transform = `translate3d(${((((now - t0) % 1100) / 1100) * 56.5685).toFixed(2)}px, 0, 0)`;
    requestAnimationFrame(tick);
  }

  function select(i: number) {
    if (!cards.length) return;
    at = (i + cards.length) % cards.length;
    cards.forEach((c, j) => {
      c.classList.toggle('on', keyed && j === at);
      c.setAttribute('aria-selected', String(j === at));
    });
    cards[at]!.focus();
  }

  function face(c: Card): HTMLElement {
    const f = document.createElement('span');
    f.className = 'pkFace';
    if (c.icon) {
      const img = document.createElement('img');
      img.src = c.icon;
      img.alt = '';
      f.append(img);
    } else f.innerHTML = '<svg viewBox="0 0 512 512" fill="none" aria-hidden="true"><use href="#nimbi-face"/></svg>';
    return f;
  }

  async function pick(c: Card) {
    close();
    if (c.current || !desktop?.switchTo) return;
    const why = await desktop.switchTo(c.name);
    if (why) onError(why);
  }

  function draw(list: Card[]) {
    const grid = $('pkGrid');
    grid.replaceChildren();
    cards = [];
    for (const c of list) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'pkCard' + (c.exists ? '' : ' missing');
      b.setAttribute('role', 'option');
      b.disabled = !c.exists;
      if (c.last && c.exists) {
        const tag = document.createElement('span');
        tag.className = 'pkLast';
        tag.textContent = W.pkLast;
        b.append(tag);
      }
      const nm = document.createElement('span');
      nm.className = 'pkName';
      nm.innerHTML = '<b></b><small></small>';
      nm.querySelector('b')!.textContent = c.name;
      nm.querySelector('small')!.textContent = !c.exists ? W.pkMissing : [c.lang, c.persona].filter(Boolean).join(' · ');
      b.append(face(c), nm);
      if (c.exists) {
        const i = cards.length;
        b.addEventListener('click', () => {
          at = i;
          void pick(c);
        });
        cards.push(b);
      }
      grid.append(b);
    }
    const n = document.createElement('button');
    n.type = 'button';
    n.className = 'pkCard new';
    n.setAttribute('role', 'option');
    n.innerHTML = '<span class="pkFace">+</span><span></span>';
    n.querySelector('span:last-child')!.textContent = W.pkNew;
    const i = cards.length;
    n.addEventListener('click', () => {
      at = i;
      close();
      onNew();
    });
    cards.push(n);
    grid.append(n);
    // the one running (the last used) first
    select(Math.max(0, list.filter((c) => c.exists).findIndex((c) => c.current)));
  }

  root.addEventListener('keydown', (e) => {
    if (root.hidden || document.querySelector('.dlgBack')) return;
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (step) {
      e.preventDefault();
      // the first key shows the frame where it is (the one running), the next ones move it
      select(keyed ? at + step : at);
      keyed = true;
      select(at);
    } else if (e.key === 'Enter' && e.target !== $('pkAtStart')) {
      e.preventDefault();
      // Enter before any arrow shows the frame first
      if (!keyed) {
        keyed = true;
        select(at);
      } else cards[at]?.click();
    }
  });
  const toggle = $<HTMLInputElement>('pkAtStart');
  toggle.addEventListener('change', () => setPickAtStart(toggle.checked));
  $('pkMin').addEventListener('click', () => desktop?.minimize());
  $('pkMax').addEventListener('click', () => desktop?.maximize());
  // closing the picker at the start quits, as closing the window does
  $('pkClose').addEventListener('click', () => desktop?.close());

  function close() {
    root.hidden = true;
  }

  return {
    /** Shows the picker when there are two or more characters; false when it was not shown. */
    async open(): Promise<boolean> {
      const list = desktop?.characterCards ? await desktop.characterCards().catch(() => [] as Card[]) : [];
      if (list.length < 2) return false;
      toggle.checked = pickAtStart();
      root.hidden = false;
      keyed = false;
      draw(list);
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(tick);
      }
      return true;
    },
  };
}
