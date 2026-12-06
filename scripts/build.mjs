// Builds the GUI page into dist/: index.html (with the icons it uses put in), the theme and the styles as they
// are, the script bundled, her room's pictures and the fonts.
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

/** The icons the page uses (Material Symbols, Outlined, Apache-2.0, in icons/): its id -> the icon's name. */
const ICONS = {
  settings: 'settings', logs: 'bug_report', mail: 'mail', calendar: 'calendar_today', min: 'remove', max: 'crop_square',
  restore: 'filter_none', close: 'close', call: 'call', 'call-end': 'call_end', chat: 'chat_bubble', person: 'face_3',
  wave: 'graphic_eq', moon: 'bedtime', sun: 'light_mode', open: 'open_in_new', enter: 'login', send: 'send',
  stop: 'stop_circle', restart: 'restart_alt', speaker: 'volume_up',
};

mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'chrome130',
  outfile: 'dist/main.js',
  sourcemap: true,
  legalComments: 'eof',
  logLevel: 'warning',
});
const symbols = Object.entries(ICONS).map(([id, file]) => {
  const svg = readFileSync(`icons/${file}.svg`, 'utf8');
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<symbol id="i-${id}" viewBox="0 -960 960 960">${inner}</symbol>`;
});
const page = readFileSync('src/index.html', 'utf8').replace('<!--icons-->', `<svg class="defs" aria-hidden="true">${symbols.join('')}</svg>`);
writeFileSync('dist/index.html', page);
for (const f of ['theme.css', 'style.css']) copyFileSync(`src/${f}`, `dist/${f}`);
// her room's pictures and the fonts, when they are there (assets/: room-light.jpg, room-dark.jpg, fonts/*.woff2)
if (existsSync('assets')) cpSync('assets', 'dist', { recursive: true });
console.log('built dist/');
