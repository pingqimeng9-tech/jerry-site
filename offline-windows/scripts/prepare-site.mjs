import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const offlineDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(offlineDir, '..');
const sourceSite = path.join(repoDir, 'site');
const outputSite = path.join(offlineDir, '.prepared-site');

const copyPaths = [
  'blog.html',
  'post.html',
  'manifest.json',
  'assets',
  'icons',
  'images/bg',
  'images/posts',
  'images/demos',
  'files/posts',
  'videos/demos',
  'data/posts.json'
];

fs.rmSync(outputSite, { recursive: true, force: true });
fs.mkdirSync(outputSite, { recursive: true });
for (const relativePath of copyPaths) {
  const source = path.join(sourceSite, relativePath);
  if (!fs.existsSync(source)) {
    if (relativePath === 'images/demos' || relativePath === 'videos/demos') continue;
    throw new Error(`缺少所需站点资源：${relativePath}`);
  }
  const destination = path.join(outputSite, relativePath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.cpSync(source, destination, { recursive: true });
}

function makeOfflineSafe(html, pageName) {
  let authBlockFound = false;
  html = html.replace(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi, (tag, attributes, body) => {
    if (body.includes('SUPABASE_ANON_KEY') || body.includes('const JerrySite =')) {
      authBlockFound = true;
      return '';
    }
    if (/src=["']https?:\/\//i.test(attributes)) return '';
    if (/src=["']\/assets\/(?:pwa-install|pet|site-kit)\.js["']/i.test(attributes)) return '';
    if (/src=["']\/admin\/studio\/bridge\.js["']/i.test(attributes)) return '';
    return tag;
  });
  html = html.replace(/<link\b[^>]*href=["']https?:\/\/[^>]*>/gi, '');
  html = html.replace(/<link\b[^>]*rel=["'](?:preconnect|dns-prefetch)["'][^>]*>/gi, '');
  if (!authBlockFound) throw new Error(`没有找到 ${pageName} 的用户系统脚本，拒绝打包`);

  const csp = '<meta http-equiv="Content-Security-Policy" content="default-src \'self\' data: blob:; script-src \'self\' \'unsafe-inline\'; style-src \'self\' \'unsafe-inline\'; img-src \'self\' data: blob:; font-src \'self\' data:; connect-src \'self\'; media-src \'self\' data: blob:; frame-src \'self\'; object-src \'none\'; base-uri \'self\'; form-action \'self\';">';
  html = html.replace(/<head\b[^>]*>/i, match => `${match}\n${csp}\n<script src="/offline/offline-runtime.js"></script>`);
  return html;
}

for (const pageName of ['blog.html', 'post.html']) {
  const pagePath = path.join(outputSite, pageName);
  fs.writeFileSync(pagePath, makeOfflineSafe(fs.readFileSync(pagePath, 'utf8'), pageName), 'utf8');
}

const rendererDir = path.join(offlineDir, 'renderer');
const offlineAssets = path.join(outputSite, 'offline');
fs.mkdirSync(offlineAssets, { recursive: true });
for (const file of ['editor.html', 'editor.css', 'editor.js', 'offline-runtime.js']) {
  const destination = file === 'offline-runtime.js'
    ? path.join(offlineAssets, file)
    : path.join(offlineAssets, file);
  fs.copyFileSync(path.join(rendererDir, file), destination);
}

await build({
  entryPoints: [path.join(repoDir, 'scripts', 'infinite-board-entry.js')],
  bundle: true,
  minify: true,
  format: 'iife',
  platform: 'browser',
  target: ['es2020'],
  outfile: path.join(outputSite, 'assets', 'infinite-board-viewer.js'),
  legalComments: 'external'
});

const generatedFiles = [];
function scan(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) scan(target);
    else generatedFiles.push(target);
  }
}
scan(outputSite);
const forbiddenPatterns = [/sb_publishable_[A-Za-z0-9_-]+/, /zwgfuvqeypzrqguphyzt\.supabase\.co/i];
for (const file of generatedFiles) {
  const content = fs.readFileSync(file);
  if (forbiddenPatterns.some(pattern => pattern.test(content.toString('utf8')))) {
    throw new Error(`生成的离线包仍含线上 Supabase 凭据或地址：${path.relative(outputSite, file)}`);
  }
}

console.log(`离线站点已准备：${path.relative(repoDir, outputSite)}（${generatedFiles.length} 个文件）`);
