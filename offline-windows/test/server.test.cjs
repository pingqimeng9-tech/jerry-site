const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createOfflineServer } = require('../server.cjs');

test('local article and media data survive restarts without changing the seed snapshot', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'callmiruko-offline-'));
  const siteDir = path.join(root, 'site');
  const dataDir = path.join(root, 'user-data');
  fs.mkdirSync(path.join(siteDir, 'data'), { recursive: true });
  const seed = {
    posts: [
      { id: 'public-1', title: '公开文章', status: 'published', date: '2026-01-02', markdown: '正文' },
      { id: 'draft-1', title: '种子草稿', status: 'draft', date: '2026-01-01', markdown: '草稿' }
    ]
  };
  const seedFile = path.join(siteDir, 'data', 'posts.json');
  fs.writeFileSync(seedFile, JSON.stringify(seed));
  const originalSeed = fs.readFileSync(seedFile, 'utf8');

  let app = createOfflineServer({ siteDir, dataDir, seedFile });
  let address = await app.listen();
  let origin = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const firstList = await fetch(`${origin}/api/posts`).then(response => response.json());
  assert.deepEqual(firstList.posts.map(post => post.id), ['public-1']);
  const allPosts = await fetch(`${origin}/api/admin/posts`).then(response => response.json());
  assert.deepEqual(allPosts.posts.map(post => post.id).sort(), ['draft-1', 'public-1']);

  const created = await fetch(`${origin}/api/post/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '本地写作',
      category: '随笔',
      date: '2026-12-03',
      excerpt: '只保存在本机',
      tags: ['本地'],
      markdown: '第一版',
      status: 'draft'
    })
  }).then(response => response.json());
  assert.equal(created.ok, true);

  const mediaBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const media = await fetch(`${origin}/api/media/upload?name=${encodeURIComponent('封面.png')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'image/png' },
    body: mediaBytes
  }).then(response => response.json());
  assert.equal(media.ok, true);
  assert.equal(media.kind, 'image');
  assert.deepEqual(
    Buffer.from(await fetch(`${origin}${media.url}`).then(response => response.arrayBuffer())),
    mediaBytes
  );
  const videoBytes = Buffer.from('local-video');
  const video = await fetch(`${origin}/api/media/upload?name=${encodeURIComponent('clip.mp4')}`, {
    method: 'POST',
    headers: { 'Content-Type': 'video/mp4' },
    body: videoBytes
  }).then(response => response.json());
  assert.equal(video.kind, 'video');
  const videoResponse = await fetch(`${origin}${video.url}`);
  assert.equal(videoResponse.headers.get('content-type'), 'video/mp4');
  assert.deepEqual(Buffer.from(await videoResponse.arrayBuffer()), videoBytes);

  await app.close();
  app = createOfflineServer({ siteDir, dataDir, seedFile });
  address = await app.listen();
  origin = `http://127.0.0.1:${address.port}`;
  const persisted = await fetch(`${origin}/api/admin/posts`).then(response => response.json());
  const localPost = persisted.posts.find(post => post.id === created.id);
  assert.equal(localPost.markdown, '第一版');
  assert.equal(localPost.status, 'draft');
  assert.deepEqual(fs.readFileSync(seedFile, 'utf8'), originalSeed);

  const published = await fetch(`${origin}/api/post/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...localPost, markdown: '修改后', status: 'published' })
  }).then(response => response.json());
  assert.equal(published.ok, true);
  const publishedList = await fetch(`${origin}/api/posts`).then(response => response.json());
  assert.ok(publishedList.posts.some(post => post.id === created.id));

  const deleted = await fetch(`${origin}/api/post/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: created.id })
  }).then(response => response.json());
  assert.equal(deleted.ok, true);
  const missing = await fetch(`${origin}/api/post?id=${encodeURIComponent(created.id)}`);
  assert.equal(missing.status, 404);
});

test('local visual article formats persist and reject invalid canvas data', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'callmiruko-visual-offline-'));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(path.join(siteDir, 'data'), { recursive: true });
  const seedFile = path.join(siteDir, 'data', 'posts.json');
  fs.writeFileSync(seedFile, JSON.stringify({ posts: [] }));
  const app = createOfflineServer({ siteDir, dataDir: path.join(root, 'data'), seedFile });
  const address = await app.listen();
  const origin = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const canvas = await fetch(`${origin}/api/post/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '本地无限画布',
      format: 'canvas',
      canvasData: { version: 1, items: [{ id: 'a', type: 'note', x: 0, y: 0, width: 220, height: 145, text: '本地想法', color: '#fff5b8' }], connections: [] },
      status: 'published'
    })
  }).then(response => response.json());
  assert.equal(canvas.ok, true);

  const xmind = await fetch(`${origin}/api/post/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: '本地思维导图',
      format: 'xmind',
      xmindData: { nodeData: { id: 'root', topic: '中心主题', root: true, children: [] } },
      status: 'published'
    })
  }).then(response => response.json());
  assert.equal(xmind.ok, true);

  const invalid = await fetch(`${origin}/api/post/save`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: '非法画布', format: 'canvas', canvasData: { items: [] }, status: 'draft' })
  });
  assert.equal(invalid.status, 400);

  const detail = await fetch(`${origin}/api/post?id=${encodeURIComponent(canvas.id)}`).then(response => response.json());
  assert.equal(detail.post.format, 'canvas');
  assert.equal(detail.post.canvasData.items[0].text, '本地想法');
  const publicPosts = await fetch(`${origin}/api/posts`).then(response => response.json());
  assert.ok(publicPosts.posts.some(post => post.id === canvas.id && post.format === 'canvas'));
  assert.ok(publicPosts.posts.some(post => post.id === xmind.id && post.format === 'xmind'));
});

test('local write endpoints reject cross-origin requests and unknown media types', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'callmiruko-offline-'));
  const siteDir = path.join(root, 'site');
  fs.mkdirSync(path.join(siteDir, 'data'), { recursive: true });
  const seedFile = path.join(siteDir, 'data', 'posts.json');
  fs.writeFileSync(seedFile, JSON.stringify({ posts: [] }));
  const app = createOfflineServer({ siteDir, dataDir: path.join(root, 'data'), seedFile });
  const address = await app.listen();
  const origin = `http://127.0.0.1:${address.port}`;
  t.after(async () => {
    await app.close();
    fs.rmSync(root, { recursive: true, force: true });
  });

  const crossOrigin = await fetch(`${origin}/api/post/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://callmiruko.cc' },
    body: JSON.stringify({ id: 'any' })
  });
  assert.equal(crossOrigin.status, 403);

  const unsupported = await fetch(`${origin}/api/media/upload?name=payload.exe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream' },
    body: Buffer.from('not a media file')
  });
  assert.equal(unsupported.status, 415);

  const localDocument = await fetch(`${origin}/api/media/upload?name=reference.pdf`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/pdf' },
    body: Buffer.from('%PDF local fixture')
  }).then(response => response.json());
  assert.equal(localDocument.ok, true);
  assert.equal(localDocument.kind, 'file');
  const downloadedDocument = await fetch(`${origin}${localDocument.url}`);
  assert.equal(downloadedDocument.headers.get('content-type'), 'application/pdf');
  assert.equal(downloadedDocument.headers.get('content-disposition'), 'attachment');
});
