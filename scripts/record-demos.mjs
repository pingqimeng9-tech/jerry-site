// ============================================================
// record-demos.mjs — 录制首页模板演示动画 → WebM(VP9) + 首帧海报
// 然后上传 GitHub Release，并生成 site/data/template-videos.json
//
// 用法：
//   node scripts/record-demos.mjs                        # 录制全部（默认 http://localhost:5858）
//   node scripts/record-demos.mjs --only=cursors          # 只录一个模板（试点）
//   node scripts/record-demos.mjs --upload                # 录制全部并上传 Release
//   node scripts/record-demos.mjs --only=cursors --upload # 只录并上传一个模板
//
// 要求：
//   1. 本地服务已启动（录制对象就是本地首页）
//   2. gh CLI 已登录（仅 --upload 时需要，需 repo 权限）
//   3. （可选）本机有 ffmpeg，用于把 Playwright 的 VP8 转成 VP9，进一步减小体积
// ============================================================
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, statSync, existsSync, renameSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';

const argv = process.argv.slice(2);
const pick = (flag, fallback) => {
  const hit = argv.find(a => a.startsWith(flag));
  return hit ? hit.split('=')[1] : fallback;
};
// 默认使用 server.js 的内部服务端口（server.js 监听 0.0.0.0:5858）。
// 在 GitHub Codespaces 内直接命中 http://localhost:<port>，无需公网转发即可录制。
const LOCAL_PORT = process.env.PORT || 5858;
const HOST = pick('--host=', `http://localhost:${LOCAL_PORT}`).replace(/\/$/, '');
const OUT = resolve(pick('--out=', 'scripts/demos-out'));
const UPLOAD = argv.includes('--upload');
const ONLY = pick('--only=', '');
const SECONDS = 4;
const VIEW_W = 1000, VIEW_H = 625; // 与运行时 FRAME_W / iframe 高度一致
const RELEASE_TAG = pick('--tag=', 'demos/v1');

const hasFfmpeg = (() => {
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true; }
  catch { return false; }
})();

function sh(cmd, args) { return execFileSync(cmd, args, { encoding: 'utf8' }).trim(); }

function repoInfo() {
  const url = sh('git', ['config', '--get', 'remote.origin.url']);
  const m = url.match(/github\.com[:/]([^/]+)\/([^/]+?)(?:\.git)?$/);
  if (!m) throw new Error('无法从 git remote 解析 GitHub 仓库：' + url);
  return { owner: m[1], repo: m[2] };
}

function encodeVp9(src, dst) {
  if (!hasFfmpeg) {
    console.warn('  ⚠ 未检测到 ffmpeg，直接保留 Playwright 的 VP8 WebM（体积略大，仍可用）。');
    renameSync(src, dst);
    return;
  }
  execFileSync('ffmpeg', [
    '-y', '-i', src,
    '-c:v', 'libvpx-vp9', '-crf', '34', '-b:v', '0',
    '-deadline', 'good', '-cpu-used', '4', '-row-mt', '1', '-an',
    dst
  ], { stdio: 'inherit' });
}

async function main() {
  mkdirSync(join(OUT, 'raw'), { recursive: true });
  const browser = await chromium.launch();

  // 1) 读取模板 id 清单
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.goto(HOST + '/', { waitUntil: 'networkidle' });
  const ids = await page.evaluate(() => (window.__JERRY_TEMPLATES || []).map(t => t.id));
  await page.close();
  if (!ids.length) throw new Error('未读取到模板清单：请确认服务已启动且模板脚本已加载');
  if (ONLY && !ids.includes(ONLY)) throw new Error(`模板 ${ONLY} 不存在于注册表中，可用：${ids.join(', ')}`);

  console.log(`共 ${ids.length} 个模板，每个录 ${SECONDS} 秒${ONLY ? `（仅录制 ${ONLY}）` : ''}。`);

  const files = {};
  for (const id of ids) {
    if (ONLY && id !== ONLY) continue;
    console.log(`▶ 录制 ${id}`);
    const rawDir = join(OUT, 'raw');
    const context = await browser.newContext({
      viewport: { width: VIEW_W, height: VIEW_H },
      recordVideo: { dir: rawDir, size: { width: VIEW_W, height: VIEW_H } }
    });
    const p = await context.newPage();
    const video = p.video();
    await p.addInitScript(tplId => { window.__EMBED = { id: tplId, auto: true }; }, id);
    await p.goto(HOST + '/', { waitUntil: 'load' });
    await p.waitForTimeout(2200); // 等模板渲染 + 进入循环
    await p.locator('#stage').screenshot({ path: join(OUT, id + '.jpg'), type: 'jpeg', quality: 82 });
    await p.waitForTimeout(SECONDS * 1000);
    await context.close();

    const rawVideo = await video.path(); // Playwright 生成的原始 WebM(VP8)
    const target = join(OUT, id + '.webm');
    encodeVp9(rawVideo, target);
    files[id] = { video: '', poster: id + '.jpg' };
    console.log(`  ✓ ${id}.webm (${Math.round(statSync(target).size / 1024)} KB) + ${id}.jpg`);
  }

  await browser.close();

  // 2) 上传 Release（可选）
  let baseUrl = '';
  if (UPLOAD) {
    const { owner, repo } = repoInfo();
    const artifacts = [];
    for (const id of Object.keys(files)) artifacts.push(join(OUT, id + '.webm'), join(OUT, id + '.jpg'));
    let exists = false;
    try { execFileSync('gh', ['release', 'view', RELEASE_TAG], { stdio: 'ignore' }); exists = true; } catch { exists = false; }
    if (exists) {
      console.log(`Release ${RELEASE_TAG} 已存在，追加附件。`);
      execFileSync('gh', ['release', 'upload', RELEASE_TAG, '--clobber', ...artifacts], { stdio: 'inherit' });
    } else {
      execFileSync('gh', ['release', 'create', RELEASE_TAG, ...artifacts, '--title', '模板演示视频 ' + RELEASE_TAG, '--notes', '首页画廊预览视频（WebM + 首帧图），由 scripts/record-demos.mjs 生成。'], { stdio: 'inherit' });
    }
    baseUrl = `https://github.com/${owner}/${repo}/releases/download/${RELEASE_TAG}/`;
  } else {
    const { owner, repo } = repoInfo();
    baseUrl = `https://github.com/${owner}/${repo}/releases/download/${RELEASE_TAG}/`;
    console.log('\n未上传。请手动执行：');
    console.log(`  gh release create ${RELEASE_TAG} scripts/demos-out/*.webm scripts/demos-out/*.jpg --title "模板演示视频 ${RELEASE_TAG}"`);
    console.log('  然后 URL 将按下方 manifest 结构解析。');
  }

  // 3) 生成 manifest
  const manifest = {
    version: 1,
    releaseTag: RELEASE_TAG,
    note: '模板画廊预览视频清单。video/poster 指向 GitHub Release 附件，二进制绝不入库，仅提交本 JSON。由 scripts/record-demos.mjs 生成。',
    files: {}
  };
  for (const [id, f] of Object.entries(files)) {
    manifest.files[id] = {
      video: baseUrl + id + '.webm',
      poster: baseUrl + id + '.jpg'
    };
  }
  const manifestPath = join(process.cwd(), 'site/data/template-videos.json');
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`\n✓ 已写入 ${manifestPath}`);
  console.log('  → git 只需提交该 JSON，WebM/JPG 文件绝不入库。');
}

main().catch(err => { console.error(err); process.exit(1); });
