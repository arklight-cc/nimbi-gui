// Builds the GUI page into dist/: index.html (with the icons it uses put in), the theme and the styles as they
// are, the script bundled (Fluent UI Web Components with it).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';

/** The Fluent System Icons the page uses: its id -> the icon's file name (20 px, regular). */
const ICONS = {
  home: 'home', chat: 'chat', call: 'call', 'call-end': 'call_end', person: 'person', speaker: 'speaker_2',
  logs: 'document_text', moon: 'weather_moon', sun: 'weather_sunny', stop: 'stop', out: 'arrow_download',
  in: 'arrow_upload', send: 'send', min: 'subtract', max: 'maximize', restore: 'square_multiple', close: 'dismiss',
  restart: 'arrow_clockwise', sound: 'speaker_2', warning: 'warning',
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
  const svg = readFileSync(`node_modules/@fluentui/svg-icons/icons/${file}_20_regular.svg`, 'utf8');
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<symbol id="i-${id}" viewBox="0 0 20 20">${inner}</symbol>`;
});
const page = readFileSync('src/index.html', 'utf8').replace('<!--icons-->', `<svg class="defs" aria-hidden="true">${symbols.join('')}</svg>`);
writeFileSync('dist/index.html', page);
for (const f of ['theme.css', 'style.css']) copyFileSync(`src/${f}`, `dist/${f}`);
console.log('built dist/');
