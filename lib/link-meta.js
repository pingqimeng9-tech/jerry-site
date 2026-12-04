// lib/link-meta.js — 网站链接元数据提取（SSRF 防护版）
// 供本地 server.js 与 Vercel /api/assist?do=linkmeta 共用。
// 零第三方依赖，仅用 Node 内置 http/https/dns。
const http = require('http');
const https = require('https');
const dns = require('dns');

const MAX_BYTES = 1.5 * 1024 * 1024; // 响应体上限 1.5MB
const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 8000;
const USER_AGENT = 'Mozilla/5.0 (compatible; JerryLinkPreview/1.0; +https://callmiruko.cc)';

function isPrivateAddress(address) {
  const ip = String(address || '').replace(/^::ffff:/, '');
  if (!ip) return true;
  if (ip === '0.0.0.0' || ip === '::' || ip === '::1') return true;
  if (ip === '127.0.0.1' || ip.startsWith('127.')) return true;
  if (ip === '255.255.255.255') return true;
  if (ip.startsWith('10.')) return true;
  if (ip.startsWith('192.168.')) return true;
  if (ip.startsWith('169.254.')) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\./.test(ip)) return true;
  // CGNAT 100.64.0.0/10
  if (/^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(ip)) return true;
  // IPv6 唯一本地 fc00::/7、链路本地 fe80::/10
  if (/^f[cd][0-9a-f]{2}:/i.test(ip)) return true;
  if (/^fe[89ab][0-9a-f]:/i.test(ip)) return true;
  return false;
}

function resolveHost(hostname) {
  return new Promise((resolve, reject) => {
    dns.lookup(hostname, { all: true, verbatim: true }, (err, addresses) => {
      if (err || !addresses || !addresses.length) return reject(new Error('域名无法解析'));
      const list = addresses.map(a => a.address);
      if (list.some(isPrivateAddress)) return reject(new Error('不允许访问内网或保留地址'));
      resolve(list);
    });
  });
}

function parseUrl(value) {
  try { return new URL(value); } catch (e) { return null; }
}

function validateBaseUrl(url) {
  if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    throw new Error('仅支持 http/https 链接');
  }
  if (url.username || url.password) throw new Error('不支持带用户名或密码的网址');
  return url;
}

function requestOnce(urlStr) {
  return new Promise((resolve, reject) => {
    const url = parseUrl(urlStr);
    if (!url) return reject(new Error('网址格式无效'));
    const mod = url.protocol === 'http:' ? http : https;
    let settled = false;
    const finish = (fn, value) => { if (!settled) { settled = true; fn(value); } };
    const req = mod.request({
      hostname: url.hostname,
      port: url.port || (url.protocol === 'http:' ? 80 : 443),
      path: url.pathname + url.search,
      method: 'GET',
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8'
      }
    }, res => {
      const status = res.statusCode || 0;
      const location = res.headers.location;
      if ([301, 302, 303, 307, 308].includes(status) && location) {
        res.resume();
        return finish(resolve, { redirect: new URL(location, url).toString(), status });
      }
      if (status < 200 || status >= 300) {
        res.resume();
        return finish(reject, new Error(`网站返回状态码 ${status}`));
      }
      const contentType = res.headers['content-type'] || '';
      if (contentType && !/text\/html|application\/xhtml|\/xml|text\/plain/i.test(contentType)) {
        res.resume();
        return finish(reject, new Error('该链接不是网页（' + (contentType.split(';')[0] || '未知类型') + '）'));
      }
      const chunks = [];
      let size = 0;
      res.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BYTES) {
          req.destroy();
          return finish(reject, new Error('网页内容超过大小限制'));
        }
        chunks.push(chunk);
      });
      res.on('end', () => finish(resolve, { body: Buffer.concat(chunks), contentType, finalUrl: urlStr }));
      res.on('error', err => finish(reject, new Error('读取网页失败：' + (err.message || '网络错误'))));
    });
    req.on('error', err => finish(reject, new Error('请求失败：' + (err.message || '网络错误'))));
    req.setTimeout(TIMEOUT_MS, () => req.destroy(new Error('请求超时')));
    req.end();
  });
}

async function fetchWithRedirects(urlStr) {
  let current = urlStr;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const url = validateBaseUrl(parseUrl(current));
    await resolveHost(url.hostname);
    const result = await requestOnce(url.toString());
    if (result.redirect) {
      current = result.redirect;
      continue;
    }
    return result;
  }
  throw new Error('重定向次数过多');
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => { try { return String.fromCodePoint(parseInt(hex, 16)); } catch (e) { return ''; } })
    .replace(/&#(\d+);/g, (_, dec) => { try { return String.fromCodePoint(parseInt(dec, 10)); } catch (e) { return ''; } })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
}

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function metaContent(html, key) {
  const attr = escapeRegExp(key);
  const patterns = [
    new RegExp(`<meta[^>]+(?:name|property)=["']${attr}["'][^>]+content=["']([^"']*)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${attr}["']`, 'i')
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return decodeEntities(match[1]).trim();
  }
  return '';
}

function absoluteUrl(base, value) {
  if (!value) return '';
  try { return new URL(value, base).toString(); } catch (e) { return ''; }
}

function decodeBuffer(buffer, contentType, htmlHead) {
  let charset = (contentType.match(/charset=["']?([\w-]+)/i) || [])[1];
  if (!charset) charset = (htmlHead.match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1];
  if (charset && !/^utf-?8$/i.test(charset)) {
    try { return new TextDecoder(charset).decode(buffer); } catch (e) { /* 回退 utf-8 */ }
  }
  return buffer.toString('utf8');
}

function safeText(value) {
  return String(value || '').trim().replace(/\s+/g, ' ').slice(0, 600);
}

function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch (e) { return ''; }
}

async function fetchLinkMeta(rawUrl) {
  const input = validateBaseUrl(parseUrl(String(rawUrl || '').trim()));
  const { body, contentType, finalUrl } = await fetchWithRedirects(input.toString());
  const head = body.slice(0, 4096).toString('utf8');
  const html = decodeBuffer(body, contentType, head);
  const base = finalUrl || input.toString();

  const title = safeText(metaContent(html, 'og:title')) || safeText((html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]) || '';
  const description = safeText(metaContent(html, 'og:description')) || safeText(metaContent(html, 'description'));
  const image = safeUrl(absoluteUrl(base, metaContent(html, 'og:image') || metaContent(html, 'twitter:image')));
  let favicon = '';
  const iconMatch = html.match(/<link[^>]+rel=["'][^"']*(?:icon|shortcut icon|apple-touch-icon)[^"']*["'][^>]*>/i) || html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon/i);
  if (iconMatch) {
    const hrefMatch = iconMatch[0].match(/href=["']([^"']+)["']/i);
    if (hrefMatch) favicon = absoluteUrl(base, decodeEntities(hrefMatch[1]));
  }
  if (!favicon) favicon = absoluteUrl(base, '/favicon.ico');
  const host = (() => { try { return new URL(base).hostname; } catch (e) { return ''; } })();

  return {
    ok: true,
    url: base,
    host,
    title,
    description,
    image,
    favicon,
    fetchedAt: new Date().toISOString()
  };
}

module.exports = { fetchLinkMeta, isPrivateAddress, safeUrl };
