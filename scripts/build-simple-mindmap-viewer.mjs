import { build } from 'esbuild';

await build({
  entryPoints: ['scripts/simple-mindmap-viewer-entry.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: 'site/assets/simple-mindmap-viewer.js',
  legalComments: 'external'
});
