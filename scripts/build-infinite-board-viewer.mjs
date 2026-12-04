import { build } from 'esbuild';

await build({
  entryPoints: ['scripts/infinite-board-entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: 'site/assets/infinite-board-viewer.js',
  legalComments: 'external'
});
