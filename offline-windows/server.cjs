const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xls': 'application/vnd.ms-excel',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp4': 'video/mp4',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webm': 'video/webm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};
const MAX_BODY_BYTES = 6 * 1024 * 1024;
const MAX_MARKDOWN_LENGTH = 5 * 1024 * 1024;
const MEDIA_TYPES = {
  '.avif': { contentType: 'image/avif', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.doc': { contentType: 'application/msword', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.docx': { contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.gif': { contentType: 'image/gif', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.jpeg': { contentType: 'image/jpeg', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.jpg': { contentType: 'image/jpeg', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.m4v': { contentType: 'video/x-m4v', kind: 'video', maxBytes: 300 * 1024 * 1024 },
  '.mov': { contentType: 'video/quicktime', kind: 'video', maxBytes: 300 * 1024 * 1024 },
  '.mp4': { contentType: 'video/mp4', kind: 'video', maxBytes: 300 * 1024 * 1024 },
  '.pdf': { contentType: 'application/pdf', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.ppt': { contentType: 'application/vnd.ms-powerpoint', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.pptx': { contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.png': { contentType: 'image/png', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.webm': { contentType: 'video/webm', kind: 'video', maxBytes: 300 * 1024 * 1024 },
  '.webp': { contentType: 'image/webp', kind: 'image', maxBytes: 50 * 1024 * 1024 },
  '.xls': { contentType: 'application/vnd.ms-excel', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.xlsx': { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.txt': { contentType: 'text/plain', kind: 'file', maxBytes: 100 * 1024 * 1024 },
  '.zip': { contentType: 'application/zip', kind: 'file', maxBytes: 100 * 1024 * 1024 }
};

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('请求内容过大'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('请求必须是有效 JSON'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function loadStore(storeFile, seedFile) {
  if (fs.existsSync(storeFile)) {
    const store = JSON.parse(fs.readFileSync(storeFile, 'utf8'));
    if (!store || !Array.isArray(store.posts)) {
      throw new Error(`本地文章数据库格式无效：${storeFile}`);
    }
    return store;
  }

  const source = JSON.parse(fs.readFileSync(seedFile, 'utf8'));
  if (!source || !Array.isArray(source.posts)) {
    throw new Error(`内置文章快照格式无效：${seedFile}`);
  }
  const seeded = { posts: source.posts.map(post => ({ ...post })) };
  writeStore(storeFile, seeded);
  return seeded;
}

function writeStore(storeFile, store) {
  fs.mkdirSync(path.dirname(storeFile), { recursive: true });
  const tempFile = `${storeFile}.${process.pid}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempFile, `${JSON.stringify(store, null, 2)}\n`, { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tempFile, storeFile);
}

function slugOf(post) {
  return (post.slug && String(post.slug).trim()) || String(post.id || '').split('_').pop();
}

function publicPost(post) {
  return {
    id: post.id,
    slug: slugOf(post),
    title: post.title || '',
    date: post.date || null,
    category: post.category || '未分类',
    excerpt: post.excerpt || '',
    views: Number(post.views) || 0,
    cover: post.cover || null,
    thumb: post.thumb || null,
    tags: Array.isArray(post.tags) ? post.tags : [],
    format: post.format === 'xmind' ? 'xmind' : post.format === 'canvas' ? 'canvas' : 'markdown'
  };
}

function findPost(posts, query) {
  if (query.id) return posts.find(post => post.id === query.id);
  const slug = query.slug || '';
  return posts.find(post => {
    const id = String(post.id || '');
    return post.slug === slug || slugOf(post) === slug || id === slug ||
      id.endsWith(`_${slug}`) || id.endsWith(`-${slug}`);
  });
}

function validatePost(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw Object.assign(new Error('文章内容必须是 JSON 对象'), { status: 400 });
  }
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const markdown = typeof body.markdown === 'string' ? body.markdown : '';
  const format = body.format === 'xmind' ? 'xmind' : body.format === 'canvas' ? 'canvas' : 'markdown';
  const xmindData = body.xmindData;
  const canvasData = body.canvasData;
  if (!title) throw Object.assign(new Error('标题不能为空'), { status: 400 });
  if (title.length > 300) throw Object.assign(new Error('标题不能超过 300 个字符'), { status: 400 });
  if (markdown.length > MAX_MARKDOWN_LENGTH) {
    throw Object.assign(new Error('正文不能超过 5 MB'), { status: 413 });
  }
  if (format === 'xmind') {
    if (!xmindData || typeof xmindData !== 'object' || Array.isArray(xmindData) ||
        (!xmindData.nodeData && !xmindData.root)) {
      throw Object.assign(new Error('思维导图数据无效'), { status: 400 });
    }
    if (Buffer.byteLength(JSON.stringify(xmindData), 'utf8') > MAX_MARKDOWN_LENGTH) {
      throw Object.assign(new Error('思维导图不能超过 5 MB'), { status: 413 });
    }
  }
  if (format === 'canvas') {
    if (!canvasData || typeof canvasData !== 'object' || Array.isArray(canvasData) ||
        !Array.isArray(canvasData.items) || !Array.isArray(canvasData.connections)) {
      throw Object.assign(new Error('无限画布数据无效'), { status: 400 });
    }
    if (canvasData.items.length > 500 || canvasData.connections.length > 1500 ||
        Buffer.byteLength(JSON.stringify(canvasData), 'utf8') > 4 * 1024 * 1024) {
      throw Object.assign(new Error('无限画布数据超过本机存储限制'), { status: 413 });
    }
  }
  if (body.status != null && !['published', 'draft'].includes(body.status)) {
    throw Object.assign(new Error('文章状态无效'), { status: 400 });
  }
  if (body.tags != null && (!Array.isArray(body.tags) || body.tags.some(tag => typeof tag !== 'string'))) {
    throw Object.assign(new Error('标签格式无效'), { status: 400 });
  }
  return {
    id: typeof body.id === 'string' ? body.id.trim() : '',
    title,
    category: typeof body.category === 'string' ? body.category.trim().slice(0, 100) : '',
    excerpt: typeof body.excerpt === 'string' ? body.excerpt.trim().slice(0, 2000) : '',
    cover: typeof body.cover === 'string' ? body.cover.trim().slice(0, 2000) : '',
    thumb: typeof body.thumb === 'string' ? body.thumb.trim().slice(0, 2000) : '',
    slug: typeof body.slug === 'string' ? body.slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '') : '',
    date: typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date)
      ? body.date
      : new Date().toISOString().slice(0, 10),
    tags: body.tags ? [...new Set(body.tags.map(tag => tag.trim()).filter(Boolean))] : [],
    markdown,
    format,
    xmindData: format === 'xmind' ? xmindData : null,
    canvasData: format === 'canvas' ? canvasData : null,
    status: body.status === 'draft' ? 'draft' : 'published'
  };
}

function mediaLibrary(store, siteDir, mediaDir) {
  const images = new Map();
  const addImage = (rawUrl, postTitle) => {
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) return;
    let url;
    try {
      url = new URL(rawUrl.trim(), 'http://127.0.0.1/blog.html');
    } catch {
      return;
    }
    if (url.origin !== 'http://127.0.0.1') return;
    let pathname;
    try {
      pathname = decodeURIComponent(url.pathname);
    } catch {
      return;
    }
    let imageFile;
    if (pathname.startsWith('/offline-media/')) {
      const filename = path.basename(pathname);
      if (!/^[\da-f-]{36}\.(?:avif|gif|jpe?g|png|webp)$/i.test(filename)) return;
      imageFile = path.join(mediaDir, filename);
    } else if (pathname.startsWith('/images/posts/')) {
      imageFile = path.resolve(siteDir, `.${pathname}`);
      const postsRoot = path.resolve(siteDir, 'images', 'posts');
      if (!imageFile.startsWith(`${postsRoot}${path.sep}`)) return;
    } else {
      return;
    }
    try {
      if (!fs.statSync(imageFile).isFile()) return;
    } catch {
      return;
    }
    const key = pathname;
    const image = images.get(key) || { url: pathname, name: path.basename(pathname), usedBy: [] };
    if (postTitle && !image.usedBy.includes(postTitle)) image.usedBy.push(postTitle);
    images.set(key, image);
  };

  for (const post of store.posts) {
    const title = post.title || '无标题';
    addImage(post.cover, title);
    addImage(post.thumb, title);
    if (Array.isArray(post.canvasData?.items)) {
      for (const item of post.canvasData.items) {
        if (item?.type === 'image') addImage(item.url, title);
      }
    }
    const markdown = String(post.markdown || '');
    for (const match of markdown.matchAll(/!\[[^\]]*\]\((?:<([^>]+)>|([^\s)]+))[^)]*\)/g)) {
      addImage(match[1] || match[2], title);
    }
    for (const match of markdown.matchAll(/<img\b[^>]*\bsrc=["']([^"']+)["']/gi)) {
      addImage(match[1], title);
    }
  }

  try {
    for (const filename of fs.readdirSync(mediaDir)) {
      if (!/^[\da-f-]{36}\.(?:avif|gif|jpe?g|png|webp)$/i.test(filename)) continue;
      addImage(`/offline-media/${filename}`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return [...images.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
}

function createOfflineServer({ siteDir, dataDir, seedFile = path.join(siteDir, 'data', 'posts.json') }) {
  const storeFile = path.join(dataDir, 'posts.json');
  const mediaDir = path.join(dataDir, 'media');
  let server;

  async function handleApi(req, res, url) {
    if (req.method === 'GET' && url.pathname === '/api/posts') {
      const { posts } = loadStore(storeFile, seedFile);
      const published = posts.filter(post => post.status === 'published')
        .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))
        .map(publicPost);
      if (url.searchParams.get('format') === 'rss') {
        const esc = value => String(value || '').replace(/[&<>"']/g, char => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
        })[char]);
        const items = published.map(post =>
          `<item><title>${esc(post.title)}</title><link>http://127.0.0.1/p/${encodeURIComponent(post.slug)}</link><description>${esc(post.excerpt)}</description></item>`
        ).join('');
        const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>Callmiruko Offline</title><link>http://127.0.0.1/blog.html</link><description>本地博客</description>${items}</channel></rss>`;
        res.writeHead(200, { 'Content-Type': 'application/rss+xml; charset=utf-8', 'Cache-Control': 'no-store' });
        return res.end(xml);
      }
      return sendJson(res, 200, { ok: true, posts: published });
    }

    if (req.method === 'GET' && url.pathname === '/api/post') {
      const { posts } = loadStore(storeFile, seedFile);
      const post = findPost(posts, { id: url.searchParams.get('id'), slug: url.searchParams.get('slug') });
      if (!post) return sendJson(res, 404, { ok: false, error: '文章不存在' });
      return sendJson(res, 200, {
        ok: true,
        post: {
          ...post,
          slug: slugOf(post),
          annotations: Array.isArray(post.annotations) ? post.annotations : []
        }
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/admin/posts') {
      const { posts } = loadStore(storeFile, seedFile);
      return sendJson(res, 200, { ok: true, posts: posts.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))) });
    }

    if (req.method === 'GET' && url.pathname === '/api/media/library') {
      const store = loadStore(storeFile, seedFile);
      return sendJson(res, 200, { ok: true, images: mediaLibrary(store, siteDir, mediaDir) });
    }

    if (req.method === 'GET' && url.pathname === '/api/layout/config') {
      return sendJson(res, 200, { ok: true, config: null });
    }
    if (url.pathname === '/api/layout/config' && req.method === 'POST') {
      return sendJson(res, 405, { ok: false, error: '离线版不支持修改站点布局' });
    }

    if (!['POST'].includes(req.method)) return sendJson(res, 405, { ok: false, error: '不支持的请求方法' });
    const origin = req.headers.origin;
    if (origin && origin !== `http://${req.headers.host}`) {
      return sendJson(res, 403, { ok: false, error: '跨来源请求被拒绝' });
    }

    if (url.pathname === '/api/media/upload') {
      const originalName = path.basename(url.searchParams.get('name') || '');
      const extension = path.extname(originalName).toLowerCase();
      const mediaType = MEDIA_TYPES[extension];
      if (!originalName || !mediaType) {
        return sendJson(res, 415, { ok: false, error: '仅支持常见图片及 MP4、WebM、MOV 视频' });
      }
      const declaredType = String(req.headers['content-type'] || '').split(';')[0].toLowerCase();
      if (declaredType && declaredType !== 'application/octet-stream' && declaredType !== mediaType.contentType) {
        return sendJson(res, 415, { ok: false, error: '文件扩展名与媒体类型不匹配' });
      }
      const tempPath = path.join(mediaDir, `${crypto.randomUUID()}.upload`);
      fs.mkdirSync(mediaDir, { recursive: true });
      let size = 0;
      try {
        await pipeline(
          req,
          new Transform({
            transform(chunk, encoding, callback) {
              size += chunk.length;
              if (size > mediaType.maxBytes) {
                callback(Object.assign(new Error('文件超过允许大小'), { status: 413 }));
                return;
              }
              callback(null, chunk);
            }
          }),
          fs.createWriteStream(tempPath, { flags: 'wx', mode: 0o600 })
        );
      } catch (error) {
        fs.rmSync(tempPath, { force: true });
        if (error.status === 413) return sendJson(res, 413, { ok: false, error: `${mediaType.kind === 'image' ? '图片' : '视频'}过大` });
        throw error;
      }
      if (!size) {
        fs.rmSync(tempPath, { force: true });
        return sendJson(res, 400, { ok: false, error: '文件内容为空' });
      }
      const filename = `${crypto.randomUUID()}${extension}`;
      fs.renameSync(tempPath, path.join(mediaDir, filename));
      return sendJson(res, 201, {
        ok: true,
        url: `/offline-media/${filename}`,
        kind: mediaType.kind,
        name: originalName,
        size
      });
    }

    if (!String(req.headers['content-type'] || '').startsWith('application/json')) {
      return sendJson(res, 415, { ok: false, error: '请求必须使用 application/json' });
    }

    const body = await readJson(req);
    const store = loadStore(storeFile, seedFile);
    if (url.pathname === '/api/view') {
      const post = store.posts.find(item => item.id === body.id);
      if (!post) return sendJson(res, 404, { ok: false, error: '文章不存在' });
      post.views = (Number(post.views) || 0) + 1;
      writeStore(storeFile, store);
      return sendJson(res, 200, { ok: true, views: post.views });
    }

    if (url.pathname === '/api/post/save') {
      const input = validatePost(body);
      let post = input.id ? store.posts.find(item => item.id === input.id) : null;
      if (input.id && !post) return sendJson(res, 404, { ok: false, error: '本地文章不存在' });
      if (!post) {
        const base = input.slug || input.title.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-').replace(/^-+|-+$/g, '') || 'post';
        const id = `${base}_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
        post = { id, views: 0, createdAt: new Date().toISOString() };
        store.posts.push(post);
      }

      if (input.slug && store.posts.some(item => item.id !== post.id && slugOf(item) === input.slug)) {
        return sendJson(res, 409, { ok: false, error: `短链 ${input.slug} 已被使用` });
      }
      Object.assign(post, input, { id: post.id, updatedAt: new Date().toISOString() });
      if (!input.slug) delete post.slug;
      writeStore(storeFile, store);
      return sendJson(res, 200, { ok: true, id: post.id, status: post.status });
    }

    if (url.pathname === '/api/post/delete') {
      if (typeof body.id !== 'string' || !body.id) {
        return sendJson(res, 400, { ok: false, error: '缺少文章 id' });
      }
      const kept = store.posts.filter(post => post.id !== body.id);
      if (kept.length === store.posts.length) return sendJson(res, 404, { ok: false, error: '本地文章不存在' });
      store.posts = kept;
      writeStore(storeFile, store);
      return sendJson(res, 200, { ok: true });
    }

    return sendJson(res, 404, { ok: false, error: '离线接口不存在' });
  }

  async function handleRequest(req, res) {
    const host = String(req.headers.host || '');
    if (!/^127\.0\.0\.1:\d+$/.test(host)) return sendJson(res, 403, { ok: false, error: '仅允许本机访问' });

    let url;
    try {
      url = new URL(req.url, `http://${host}`);
    } catch {
      return sendJson(res, 400, { ok: false, error: '请求地址无效' });
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(req, res, url);
      } catch (error) {
        return sendJson(res, error.status || 500, { ok: false, error: error.message || '本地服务错误' });
      }
    }

    if (url.pathname.startsWith('/offline-media/')) {
      const filename = path.basename(url.pathname);
      if (!/^[\da-f-]{36}\.(?:avif|docx?|gif|jpe?g|m4v|mov|mp4|pdf|png|pptx?|webm|webp|xlsx?|txt|zip)$/i.test(filename)) {
        return sendJson(res, 400, { ok: false, error: '本地媒体地址无效' });
      }
      const filePath = path.join(mediaDir, filename);
      let stat;
      try {
        stat = fs.statSync(filePath);
      } catch {
        return sendJson(res, 404, { ok: false, error: '本地媒体不存在' });
      }
      if (!stat.isFile()) return sendJson(res, 404, { ok: false, error: '本地媒体不存在' });
      const contentType = MEDIA_TYPES[path.extname(filename).toLowerCase()].contentType;
      const headers = {
        'Cache-Control': 'no-store',
        'Content-Length': stat.size,
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; media-src 'self';",
        'Content-Type': contentType,
        'X-Content-Type-Options': 'nosniff'
      };
      if (MEDIA_TYPES[path.extname(filename).toLowerCase()].kind === 'file') {
        headers['Content-Disposition'] = 'attachment';
      }
      res.writeHead(200, headers);
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    let requestPath;
    try {
      requestPath = decodeURIComponent(url.pathname);
    } catch {
      return sendJson(res, 400, { ok: false, error: '路径编码无效' });
    }
    if (requestPath === '/') requestPath = '/blog.html';
    const shortLink = /^\/p\/([^/]+)$/.exec(requestPath);
    if (shortLink) {
      res.writeHead(302, { Location: `/post.html?slug=${encodeURIComponent(shortLink[1])}` });
      return res.end();
    }

    const filePath = path.resolve(siteDir, `.${requestPath}`);
    if (filePath !== siteDir && !filePath.startsWith(`${path.resolve(siteDir)}${path.sep}`)) {
      return sendJson(res, 403, { ok: false, error: '禁止访问该路径' });
    }
    let stat;
    try {
      stat = fs.statSync(filePath);
    } catch {
      return sendJson(res, 404, { ok: false, error: '文件不存在' });
    }
    if (!stat.isFile()) return sendJson(res, 404, { ok: false, error: '文件不存在' });
    const contentType = MIME_TYPES[path.extname(filePath).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, {
      'Cache-Control': 'no-store',
      'Content-Length': stat.size,
      'Content-Security-Policy': "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; media-src 'self' data: blob:; frame-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN'
    });
    fs.createReadStream(filePath).pipe(res);
  }

  return {
    listen() {
      if (server) return Promise.reject(new Error('离线服务已经启动'));
      server = http.createServer((req, res) => {
        handleRequest(req, res).catch(error => {
          if (!res.headersSent) sendJson(res, 500, { ok: false, error: error.message || '本地服务错误' });
          else res.destroy(error);
        });
      });
      return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', () => {
          server.removeListener('error', reject);
          resolve(server.address());
        });
      });
    },
    close() {
      if (!server) return Promise.resolve();
      return new Promise((resolve, reject) => {
        server.close(error => error ? reject(error) : resolve());
      });
    },
    get storeFile() {
      return storeFile;
    }
  };
}

module.exports = { createOfflineServer };
