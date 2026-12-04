import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import { convertXmindToMindElixir, importXMindFile } from '@mind-elixir/import-xmind';

const require = createRequire(import.meta.url);

async function xmindFile(filename, contents) {
  const zip = new JSZip();
  zip.file(filename, contents);
  return new Blob([await zip.generateAsync({ type: 'uint8array' })]);
}

test('CMS serverless function loads with its declared runtime dependencies', () => {
  const previousEmail = process.env.ADMIN_EMAIL;
  process.env.ADMIN_EMAIL = 'admin@example.test';
  try {
    assert.equal(typeof require('../api/cms.js'), 'function');
  } finally {
    if (previousEmail === undefined) delete process.env.ADMIN_EMAIL;
    else process.env.ADMIN_EMAIL = previousEmail;
  }
});

test('online CMS saves XMind metadata through mocked GitHub commits', async () => {
  const oldEnv = {
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
    GITHUB_TOKEN: process.env.GITHUB_TOKEN
  };
  const originalFetch = globalThis.fetch;
  const storedPosts = { posts: [] };
  const sessionAuth = require('../lib/admin-auth');
  process.env.ADMIN_EMAIL = 'admin@example.test';
  process.env.ADMIN_SESSION_SECRET = 'test-session-secret';
  process.env.GITHUB_TOKEN = 'test-github-token';
  const token = sessionAuth.issueSession('admin@example.test');
  globalThis.fetch = async (input, options = {}) => {
    const url = String(input);
    if (url.includes('/contents/site/data/posts.json')) {
      return Response.json({ content: Buffer.from(JSON.stringify(storedPosts)).toString('base64'), sha: 'posts-sha' });
    }
    if (url.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: 'base-commit' } });
    if (url.endsWith('/git/commits/base-commit')) return Response.json({ tree: { sha: 'base-tree' } });
    if (url.endsWith('/git/blobs')) {
      const request = JSON.parse(options.body);
      Object.assign(storedPosts, JSON.parse(Buffer.from(request.content, 'base64').toString('utf8')));
      return Response.json({ sha: 'new-blob' });
    }
    if (url.endsWith('/git/trees')) return Response.json({ sha: 'new-tree' });
    if (url.endsWith('/git/commits')) return Response.json({ sha: 'new-commit' });
    if (url.endsWith('/git/refs/heads/main')) return Response.json({ ref: 'refs/heads/main' });
    throw new Error('Unexpected mocked GitHub request: ' + url);
  };
  try {
    const handler = require('../api/cms.js');
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        title: 'XMind 测试',
        slug: 'xmind-test',
        format: 'xmind',
        xmindUrl: 'https://storage.example/map.xmind',
        xmindName: 'map.xmind',
        status: 'published'
      }
    }, response);

    assert.equal(response.body.ok, true, JSON.stringify(response.body));
    assert.equal(storedPosts.posts[0].format, 'xmind');
    assert.equal(storedPosts.posts[0].xmindUrl, 'https://storage.example/map.xmind');
    assert.equal(storedPosts.posts[0].slug, 'xmind-test');

    const mapData = {
      nodeData: { id: 'root', topic: '中心主题', children: [{ id: 'child', topic: '分支' }] },
      direction: 2
    };
    const updateResponse = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        id: storedPosts.posts[0].id,
        title: 'XMind 测试',
        format: 'xmind',
        xmindData: mapData,
        status: 'published'
      }
    }, updateResponse);
    assert.equal(updateResponse.body.ok, true, JSON.stringify(updateResponse.body));
    assert.deepEqual(storedPosts.posts[0].xmindData, mapData);
    assert.equal(storedPosts.posts[0].xmindUrl, undefined);
    assert.equal(storedPosts.posts[0].xmindEngine, 'mind-elixir');

    const simpleMindMapData = {
      root: {
        data: { text: '项目规划' },
        children: [{ data: { text: '里程碑' }, children: [] }]
      },
      layout: 'mindMap',
      theme: { template: 'default', config: {} }
    };
    const modernResponse = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        id: storedPosts.posts[0].id,
        title: 'XMind 测试',
        format: 'xmind',
        xmindData: simpleMindMapData,
        status: 'published'
      }
    }, modernResponse);
    assert.equal(modernResponse.body.ok, true, JSON.stringify(modernResponse.body));
    assert.deepEqual(storedPosts.posts[0].xmindData, simpleMindMapData);
    assert.equal(storedPosts.posts[0].xmindEngine, 'simple-mind-map');

    const canvasData = {
      version: 1,
      background: '#f2edff',
      items: [
        { id: 'goal', type: 'note', x: -180, y: 0, width: 220, height: 145, color: '#e7f5ff', text: '事业目标' },
        { id: 'next', type: 'todo', x: 180, y: 0, width: 240, height: 175, color: '#ffffff', text: '下一步', tasks: [{ text: '制定计划', done: false }] }
      ],
      connections: [{ id: 'goal-next', from: 'goal', to: 'next', label: '' }]
    };
    const canvasResponse = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        id: storedPosts.posts[0].id,
        title: '无限画布测试',
        format: 'canvas',
        canvasData,
        markdown: '# 不应残留',
        status: 'published'
      }
    }, canvasResponse);
    assert.equal(canvasResponse.body.ok, true, JSON.stringify(canvasResponse.body));
    assert.equal(storedPosts.posts[0].format, 'canvas');
    assert.deepEqual(storedPosts.posts[0].canvasData, canvasData);
    assert.equal(storedPosts.posts[0].canvasData.background, '#f2edff');
    assert.equal(storedPosts.posts[0].xmindData, undefined);
    assert.equal(storedPosts.posts[0].markdown, '');

    const invalidCanvasResponse = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        id: storedPosts.posts[0].id,
        title: '无效画布测试',
        format: 'canvas',
        canvasData: { version: 1, items: [{ id: 'bad', type: 'script', x: 0, y: 0, width: 220, height: 145 }], connections: [] },
        status: 'published'
      }
    }, invalidCanvasResponse);
    assert.equal(invalidCanvasResponse.body.ok, false);
    assert.equal(storedPosts.posts[0].title, '无限画布测试');

    const invalidBackgroundResponse = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({
      method: 'POST',
      query: { do: 'post-save' },
      headers: { authorization: 'Bearer ' + token },
      body: {
        id: storedPosts.posts[0].id,
        title: '无效背景颜色',
        format: 'canvas',
        canvasData: { version: 1, background: 'white', items: [], connections: [] },
        status: 'published'
      }
    }, invalidBackgroundResponse);
    assert.equal(invalidBackgroundResponse.body.ok, false);
    assert.equal(storedPosts.posts[0].title, '无限画布测试');
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('online CMS returns reusable website image assets without exposing write operations', async () => {
  const oldEnv = {
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    ADMIN_SESSION_SECRET: process.env.ADMIN_SESSION_SECRET,
    GITHUB_TOKEN: process.env.GITHUB_TOKEN,
    SUPABASE_URL: process.env.SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY
  };
  const originalFetch = globalThis.fetch;
  process.env.ADMIN_EMAIL = 'admin@example.test';
  process.env.ADMIN_SESSION_SECRET = 'test-session-secret';
  process.env.GITHUB_TOKEN = 'test-github-token';
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  const token = require('../lib/admin-auth').issueSession('admin@example.test');
  globalThis.fetch = async input => {
    assert.match(String(input), /\/git\/trees\/main\?recursive=1$/);
    return Response.json({ tree: [
      { type: 'blob', path: 'site/images/posts/cover.png' },
      { type: 'blob', path: 'site/images/posts/thumbs/cover.webp' },
      { type: 'blob', path: 'site/assets/icon.svg' },
      { type: 'blob', path: 'site/data/posts.json' }
    ] });
  };
  try {
    const handler = require('../api/cms.js');
    const response = {
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    };
    await handler({ method: 'POST', query: { do: 'media-list' }, headers: { authorization: 'Bearer ' + token }, body: {} }, response);
    assert.equal(response.body.ok, true, JSON.stringify(response.body));
    assert.deepEqual(response.body.images.map(image => image.url).sort(), ['/assets/icon.svg', '/images/posts/cover.png']);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('imports legacy XML workbooks with multiple sheets and nested topics', async () => {
  const file = await xmindFile('content.xml', `
    <xmap-content>
      <sheet id="s1"><title>主图</title>
        <topic id="root"><title>中心主题</title>
          <children><topics type="attached">
            <topic id="a"><title>第一分支</title>
              <children><topics type="attached"><topic id="a1"><title>多层节点</title></topic></topics></children>
            </topic>
            <topic id="b"><title>第二分支</title></topic>
          </topics></children>
        </topic>
      </sheet>
      <sheet id="s2"><title>第二页</title><topic id="root2"><title>第二张图</title></topic></sheet>
    </xmap-content>
  `);
  const sheets = await importXMindFile(file);
  const map = convertXmindToMindElixir(sheets[0]);

  assert.deepEqual(sheets.map(sheet => sheet.title), ['主图', '第二页']);
  assert.equal(map.nodeData.topic, '中心主题');
  assert.equal(map.nodeData.children[0].children[0].topic, '多层节点');
});

test('imports modern JSON workbooks and nested topics', async () => {
  const file = await xmindFile('content.json', JSON.stringify([{
    id: 'modern-sheet',
    title: '新版工作表',
    rootTopic: {
      id: 'modern-root',
      title: '现代根节点',
      children: {
        attached: [{
          id: 'modern-child',
          title: '现代分支',
          children: { attached: [{ id: 'modern-leaf', title: '现代深层' }] }
        }]
      }
    }
  }]));
  const sheets = await importXMindFile(file);
  const map = convertXmindToMindElixir(sheets[0]);

  assert.equal(sheets[0].title, '新版工作表');
  assert.equal(map.nodeData.children[0].children[0].topic, '现代深层');
});

test('article APIs preserve Markdown defaults and expose XMind and canvas data', async () => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'jerry-cms-xmind-'));
  const previousCwd = process.cwd();
  const posts = [
    { id: 'markdown_1', title: '旧文章', status: 'published', markdown: '# 保持原样' },
    { id: 'map_2', title: '导图文章', status: 'published', format: 'xmind', xmindUrl: 'https://storage.example/map.xmind', xmindName: 'map.xmind' },
    { id: 'map_3', title: '新建导图', status: 'published', format: 'xmind', xmindData: { nodeData: { id: 'root', topic: '中心主题', children: [] } } },
    { id: 'map_4', title: '高级导图', status: 'published', format: 'xmind', xmindEngine: 'simple-mind-map', xmindData: { root: { data: { text: '高级中心' }, children: [] }, layout: 'mindMap', theme: { template: 'default', config: {} } } },
    { id: 'canvas_5', title: '无限画布演示', slug: 'canvas-demo', status: 'published', format: 'canvas', canvasData: { version: 1, background: '#f2edff', items: [], connections: [] } }
  ];
  try {
    fs.mkdirSync(path.join(temp, 'site', 'data'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'site', 'data', 'posts.json'), JSON.stringify({ posts }));
    process.chdir(temp);
    const single = require('../api/post.js');
    const list = require('../api/posts.js');
    const response = () => ({
      headers: {},
      setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.statusCode = code; return this; },
      json(body) { this.body = body; return this; }
    });

    const oldPostResponse = response();
    await single({ query: { id: 'markdown_1' } }, oldPostResponse);
    assert.equal(oldPostResponse.body.post.format, 'markdown');
    assert.equal(oldPostResponse.body.post.markdown, '# 保持原样');

    const mapResponse = response();
    await single({ query: { id: 'map_2' } }, mapResponse);
    assert.equal(mapResponse.body.post.format, 'xmind');
    assert.equal(mapResponse.body.post.xmindUrl, 'https://storage.example/map.xmind');
    const mapDataResponse = response();
    await single({ query: { id: 'map_3' } }, mapDataResponse);
    assert.equal(mapDataResponse.body.post.xmindData.nodeData.topic, '中心主题');
    const simpleMapResponse = response();
    await single({ query: { id: 'map_4' } }, simpleMapResponse);
    assert.equal(simpleMapResponse.body.post.xmindEngine, 'simple-mind-map');
    assert.equal(simpleMapResponse.body.post.xmindData.root.data.text, '高级中心');
    const canvasResponse = response();
    await single({ query: { slug: 'canvas-demo' } }, canvasResponse);
    assert.equal(canvasResponse.body.post.format, 'canvas');
    assert.equal(canvasResponse.body.post.canvasData.background, '#f2edff');

    const listResponse = response();
    await list({ query: {} }, listResponse);
    assert.equal(listResponse.body.posts.find(post => post.id === 'map_2').format, 'xmind');
    assert.equal(listResponse.body.posts.find(post => post.id === 'canvas_5').format, 'canvas');
  } finally {
    process.chdir(previousCwd);
    fs.rmSync(temp, { recursive: true, force: true });
  }
});
