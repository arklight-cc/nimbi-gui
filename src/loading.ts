/**
 * The loading screen (the owner's design, 2026-12-09): over the whole GUI while the core is not connected, at the
 * start, while switching characters and when the connection is lost. The icon's corners part and meet, the stripes
 * move, and the bar is how many of the core's modules have started (the desktop counts them); it fills up and the
 * screen fades once the core answers. The animation runs only while it shows.
 */
type Words = { loadStarting: string; loadReady: string };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Where the bar goes: a little at first, the modules' share up to 95%, all of it once connected. */
export function loadTarget(p: { done: number; total: number } | null, connected: boolean): number {
  if (connected) return 100;
  if (!p || !p.total) return 6;
  return 6 + (Math.min(p.done, p.total) / p.total) * 89;
}

export function createLoading(w: Words) {
  const $ = (id: string) => document.getElementById(id)!;
  const box = $('load');
  const stripes = $('loadStripes');
  const parts = { tl: $('ldTl'), tr: $('ldTr'), bl: $('ldBl'), br: $('ldBr'), face: $('ldFace'), eyes: $('ldEyes'), sparkle: $('ldSparkle'), ticks: $('ldTicks') };
  const bar = $('loadBar');
  const text = $('loadPercent');
  const track = $('loadTrack');
  const label = $('loadLabel');
  const spinner = $('loadSpinner');
  const dotsWrap = $('loadDots');
  const dots = [...dotsWrap.querySelectorAll('span')];

  let shown = false;
  let frame = 0;
  let start = 0;
  let current = 0;
  let target = 0;
  let progress: { done: number; total: number } | null = null;
  let connected = false;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;

  const render = (pct: number) => {
    const exact = Math.max(0, Math.min(100, pct));
    const rounded = Math.round(exact);
    bar.style.transform = `scaleX(${(exact / 100).toFixed(4)})`;
    text.textContent = `${rounded}%`;
    track.setAttribute('aria-valuenow', String(rounded));
    const done = rounded >= 100;
    label.textContent = done ? w.loadReady : w.loadStarting;
    dotsWrap.style.display = done ? 'none' : 'inline-flex';
  };

  const tick = (now: number) => {
    const t = now - start;
    // the stripes move one period (68 px across, 96.167 px along the row) every 1.8 s
    stripes.style.transform = `translate3d(${(((t % 1800) / 1800) * 96.167).toFixed(2)}px, 0, 0)`;
    // the corners part and meet every 1.8 s, the face giving a little as they meet
    const phase = (t % 1800) / 1800;
    const half = phase < 0.5 ? easeInOut(phase * 2) : easeInOut((1 - phase) * 2);
    const d = -22 + half * 32;
    parts.tl.setAttribute('transform', `translate(${d.toFixed(2)}, ${d.toFixed(2)})`);
    parts.tr.setAttribute('transform', `translate(${(-d).toFixed(2)}, ${d.toFixed(2)})`);
    parts.bl.setAttribute('transform', `translate(${d.toFixed(2)}, ${(-d).toFixed(2)})`);
    parts.br.setAttribute('transform', `translate(${(-d).toFixed(2)}, ${(-d).toFixed(2)})`);
    parts.face.setAttribute('transform', `translate(256,240) scale(${(1 - half * 0.06).toFixed(4)}) translate(-256,-240)`);
    // a blink every 3.6 s
    const blink = (t % 3600) / 3600;
    parts.eyes.setAttribute('transform', `translate(256, 240) scale(1, ${blink > 0.92 && blink < 0.96 ? 0.15 : 1}) translate(-256, -240)`);
    parts.sparkle.setAttribute('transform', `translate(76, 237) rotate(${(half * 12).toFixed(1)}) scale(${(0.92 + half * 0.16).toFixed(3)}) translate(-76, -237)`);
    parts.ticks.setAttribute('transform', `translate(${(-d * 0.55).toFixed(2)}, ${(d * 0.55).toFixed(2)})`);
    spinner.style.transform = `rotate(${(((t % 900) / 900) * 360).toFixed(1)}deg)`;
    const step = Math.floor((t % 1600) / 400);
    dots.forEach((s, i) => s.classList.toggle('on', i < step));
    current += (target - current) * 0.14;
    if (Math.abs(target - current) < 0.05) current = target;
    render(current);
    frame = requestAnimationFrame(tick);
  };

  const update = () => {
    target = Math.max(target, loadTarget(progress, connected));
  };

  return {
    /** Shows it (not connected): from the start of the bar again. */
    show() {
      if (hideTimer) clearTimeout(hideTimer);
      hideTimer = null;
      connected = false;
      if (shown) return;
      shown = true;
      current = 0;
      target = 0;
      progress = null;
      update();
      // fades in (not all at once): shown as clear first, then made solid in the next frame
      box.classList.add('gone');
      box.hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => box.classList.remove('gone')));
      start = performance.now();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(tick);
    },
    /** How far the core's start is. */
    progress(p: { done: number; total: number }) {
      // a new core starting: its count from the beginning
      if (progress && p.done < progress.done) current = target = 0;
      progress = p;
      update();
    },
    /** Connected: the bar fills, "ready" a moment, then it fades. */
    connected() {
      if (!shown) return;
      connected = true;
      update();
      hideTimer = setTimeout(() => {
        box.classList.add('gone');
        hideTimer = setTimeout(() => {
          shown = false;
          progress = null;
          box.hidden = true;
          cancelAnimationFrame(frame);
        }, 950);
      }, 700);
    },
  };
}
