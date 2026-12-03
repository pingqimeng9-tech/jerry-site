import { build } from 'esbuild';

await build({
  entryPoints: ['scripts/xmind-viewer-entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: 'site/assets/xmind-viewer.js',
  legalComments: 'external'
});
