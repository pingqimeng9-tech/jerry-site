// /api/linkmeta.js — 网站链接元数据提取（SSRF 防护版，公开接口）
//   GET /api/linkmeta?url=https://example.com
// 返回：{ ok, url, host, title, description, image, favicon, fetchedAt }
const { fetchLinkMeta } = require('../lib/link-meta');

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

module.exports = async (req, res) => {
  cors(res);
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ ok: false, error: '仅支持 GET 请求' });
  try {
    const query = new URL(req.url, 'http://localhost').searchParams;
    const target = (query.get('url') || '').trim();
    if (!target) return res.status(400).json({ ok: false, error: '缺少 url 参数' });
    const meta = await fetchLinkMeta(target);
    res.status(200).json(meta);
  } catch (e) {
    res.status(200).json({ ok: false, error: e.message || '无法读取该网站信息' });
  }
};
