// Builds the GUI page into dist/: index.html, the theme and the styles as they are, the script bundled.
import { copyFileSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';

mkdirSync('dist', { recursive: true });
await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  platform: 'browser',
  format: 'esm',
  target: 'chrome130',
  outfile: 'dist/main.js',
  sourcemap: true,
  logLevel: 'warning',
});
for (const f of ['index.html', 'theme.css', 'style.css']) copyFileSync(`src/${f}`, `dist/${f}`);
console.log('built dist/');
