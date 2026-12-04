// /api/assist.js — 站点辅助能力聚合（合并部署以节省函数名额）
//   GET  /api/assist?do=music&ids=1,2,3    网易云歌曲元数据代理（无密钥）
//   POST /api/assist?do=chat               AI 猫对话（GEMINI_API_KEY / OPENAI_API_KEY）
//   GET  /api/assist?do=ping               能力探测
//   POST /api/assist?do=send-code {email}  管理员邮箱登录发码（白名单）
//   POST /api/assist?do=verify-code {email,code,token}  校验验证码并签发后台会话
//
// 登录所需环境变量：RESEND_API_KEY、ADMIN_EMAIL
// 可选：ADMIN_SESSION_SECRET（未配置时从 GITHUB_TOKEN / RESEND_API_KEY 派生）
const { adminEmails, authSecret, authReady, issueOtp, readOtp, issueSession, isAdmin } = require('../lib/admin-auth');
const { fetchLinkMeta } = require('../lib/link-meta');

const RESEND_COOLDOWN_SECONDS = 60;
const MAX_ATTEMPTS = 5;
const lastSent = new Map();
const failedAttempts = new Map();

function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}
function readBody(req) {
  if (req.body && typeof req.body === 'object') return Promise.resolve(req.body);
  if (typeof req.body === 'string') { try { return Promise.resolve(JSON.parse(req.body)); } catch (e) { return Promise.resolve({}); } }
  return new Promise((resolve) => {
    let b = '';
    req.on('data', c => { b += c; });
    req.on('end', () => { try { resolve(b ? JSON.parse(b) : {}); } catch (e) { resolve({}); } });
    req.on('error', () => resolve({}));
  });
}
async function handleMusic(req, res) {
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate');
  const ids = ((req.query && req.query.ids) || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!ids.length) return res.status(200).json({ ok: true, songs: [] });
  const url = 'https://music.163.com/api/song/detail/?id=' + ids[0] + '&ids=' + encodeURIComponent('[' + ids.join(',') + ']');
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com' } });
  const j = await r.json();
  const songs = (j.songs || []).map(s => ({
    id: s.id, name: s.name,
    artists: (s.artists || []).map(a => a.name).join(' / '),
    album: s.album && s.album.name || '',
    pic: (s.album && (s.album.blurPicUrl || s.album.picUrl)) || '',
    duration: s.dt || s.duration || 0,
    url: 'https://music.163.com/song/media/outer/url?id=' + s.id + '.mp3'
  }));
  res.status(200).json({ ok: true, songs });
}

const NETEASE_HEADERS = { 'User-Agent': 'Mozilla/5.0', Referer: 'https://music.163.com/' };

function mapSong(s) {
  const artists = (s.artists || s.ar || []).map(a => a.name).join(' / ');
  const album = s.album || s.al || {};
  const duration = s.duration || s.dt || 0;
  return {
    id: String(s.id),
    name: s.name || '',
    artists: artists,
    album: album.name || '',
    cover: album.picUrl || '',
    duration: duration,
    url: 'https://music.163.com/song/media/outer/url?id=' + s.id + '.mp3'
  };
}

async function handleSearch(req, res) {
  const q = ((req.query && req.query.q) || '').trim();
  if (!q) return res.status(400).json({ ok: false, error: '缺少搜索关键词' });
  const url = 'https://music.163.com/api/search/get?s=' + encodeURIComponent(q) + '&type=1&limit=12&offset=0';
  const r = await fetch(url, { headers: NETEASE_HEADERS });
  const j = await r.json();
  const songs = ((j.result && j.result.songs) || []).map(mapSong);
  res.status(200).json({ ok: true, songs: songs });
}

async function handlePlaylist(req, res) {
  const id = ((req.query && req.query.id) || '').trim();
  if (!id) return res.status(400).json({ ok: false, error: '缺少歌单 ID' });
  const detail = await fetch('https://music.163.com/api/v6/playlist/detail?id=' + encodeURIComponent(id), { headers: NETEASE_HEADERS }).then(r => r.json());
  if (!detail.playlist) return res.status(404).json({ ok: false, error: '歌单不存在或不可访问' });
  const playlist = detail.playlist;
  const ids = (playlist.trackIds || []).map(x => x.id).filter(Boolean);
  const tracks = [];
  for (let i = 0; i < ids.length; i += 100) {
    const chunk = ids.slice(i, i + 100);
    const data = await fetch('https://music.163.com/api/song/detail/?ids=' + encodeURIComponent(JSON.stringify(chunk)), { headers: NETEASE_HEADERS }).then(r => r.json());
    (data.songs || []).forEach(s => tracks.push(mapSong(s)));
  }
  const byId = new Map(tracks.map(t => [t.id, t]));
  const ordered = ids.map(tid => byId.get(String(tid))).filter(Boolean);
  res.status(200).json({
    ok: true,
    playlist: {
      id: String(playlist.id),
      name: playlist.name || '网易云歌单',
      cover: playlist.coverImgUrl || '',
      userId: String(playlist.userId || ''),
      trackCount: ordered.length
    },
    tracks: ordered
  });
}

async function handleLyric(req, res) {
  const id = ((req.query && req.query.id) || '').trim();
  if (!id) return res.status(400).json({ ok: false, error: '缺少歌曲 ID' });
  const r = await fetch('https://music.163.com/api/song/lyric?id=' + encodeURIComponent(id) + '&lv=1&kv=1&tv=-1', { headers: NETEASE_HEADERS });
  const j = await r.json();
  res.status(200).json({
    ok: true,
    lyric: (j.lrc && j.lrc.lyric) || '',
    translation: (j.tlyric && j.tlyric.lyric) || ''
  });
}

async function handleChat(req, res) {
  const body = await readBody(req);
  const msgs = Array.isArray(body.messages) ? body.messages.slice(-10) : [];
  const sys = body.systemPrompt || '你是博主的猫娘助理，回答亲切可爱。';
  const provider = body.provider || 'gemini';

  let reply = '';
  if (provider === 'openai') {
    const key = process.env.OPENAI_API_KEY;
    if (!key) return res.status(200).json({ ok: false, error: '线上未配置 OPENAI_API_KEY 环境变量' });
    const base = (process.env.OPENAI_BASE || 'https://api.openai.com/v1').replace(/\/$/, '');
    const r = await fetch(base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
      body: JSON.stringify({
        model: body.model || 'gpt-4o-mini',
        messages: [{ role: 'system', content: sys }, ...msgs.map(m => ({ role: m.role, content: String(m.content || '') }))]
      })
    });
    const j = await r.json();
    reply = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content || '';
    if (!reply) return res.status(200).json({ ok: false, error: (j.error && j.error.message) || '接口返回异常' });
  } else {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return res.status(200).json({ ok: false, error: '线上未配置 GEMINI_API_KEY 环境变量' });
    const model = body.model || 'gemini-2.0-flash';
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: sys }] },
        contents: msgs.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(m.content || '') }] }))
      })
    });
    const j = await r.json();
    reply = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts || []).map(p => p.text).join('');
    if (!reply) return res.status(200).json({ ok: false, error: (j.error && j.error.message) || 'Gemini 返回异常' });
  }
  res.status(200).json({ ok: true, reply });
}

async function handleSendCode(req, res) {
  const body = await readBody(req);
  const email = (body.email || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: '邮箱格式不对' });
  }
  if (!adminEmails().length) {
    return res.status(503).json({ ok: false, error: '登录服务尚未配置完成（缺少 ADMIN_EMAIL）' });
  }
  if (!isAdmin(email)) {
    return res.status(403).json({ ok: false, error: '该邮箱没有管理员权限' });
  }
  if (!process.env.RESEND_API_KEY) {
    return res.status(503).json({ ok: false, error: '登录服务尚未配置完成（缺少 RESEND_API_KEY）' });
  }
  if (!authSecret()) {
    return res.status(503).json({ ok: false, error: '登录服务尚未配置完成（缺少会话密钥）' });
  }
  const now = Date.now();
  const prev = lastSent.get(email) || 0;
  if (now - prev < RESEND_COOLDOWN_SECONDS * 1000) {
    return res.status(429).json({ ok: false, error: '请等 ' + Math.ceil((RESEND_COOLDOWN_SECONDS * 1000 - (now - prev)) / 1000) + ' 秒后再发送' });
  }
  lastSent.set(email, now);

  const otp = issueOtp(email);
  let rr;
  try {
    rr = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || 'Jerry.dev <onboarding@resend.dev>',
        to: [email],
        subject: '你的 Jerry.dev 管理员登录验证码：' + otp.code,
        html: '<div style="font-family:sans-serif;padding:24px;"><h2 style="margin:0 0 12px;">Jerry.dev 管理员登录</h2>'
          + '<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:16px 0;">' + otp.code + '</p>'
          + '<p style="color:#666;font-size:13px;">' + otp.ttlMinutes + ' 分钟内有效。如果不是你本人操作，请忽略并尽快检查账号安全。</p></div>'
      })
    });
  } catch (e) {
    lastSent.delete(email);
    throw new Error('无法连接 Resend 发信服务，请检查 RESEND_API_KEY 或网络');
  }
  if (!rr.ok) {
    lastSent.delete(email);
    throw new Error('Resend发送失败: ' + (await rr.text()).slice(0, 200));
  }
  res.status(200).json({ ok: true, ttl: otp.ttlMinutes, otp_token: otp.token });
}

async function handleVerifyCode(req, res) {
  const body = await readBody(req);
  const email = (body.email || '').trim().toLowerCase();
  const code = String(body.code || '').trim();
  const token = String(body.token || body.otp_token || '').trim();
  if (!email || !code || !token) return res.status(400).json({ ok: false, error: '缺少邮箱、验证码或校验令牌' });
  if (!adminEmails().length) return res.status(503).json({ ok: false, error: '登录服务尚未配置完成（缺少 ADMIN_EMAIL）' });
  if (!isAdmin(email)) return res.status(403).json({ ok: false, error: '该邮箱没有管理员权限' });

  const attemptKey = email + '|' + token.slice(-24);
  const attempts = failedAttempts.get(attemptKey) || 0;
  if (attempts >= MAX_ATTEMPTS) {
    return res.status(429).json({ ok: false, error: '尝试次数过多，请重新发送验证码' });
  }
  const otp = readOtp(token);
  if (!otp || otp.email !== email) {
    return res.status(400).json({ ok: false, error: '验证码已失效，请重新发送' });
  }
  if (otp.code !== code) {
    failedAttempts.set(attemptKey, attempts + 1);
    return res.status(400).json({ ok: false, error: '验证码不对' });
  }
  failedAttempts.delete(attemptKey);
  lastSent.delete(email);
  res.status(200).json({ ok: true, session: issueSession(email), email });
}

async function handleLinkMeta(req, res) {
  const url = ((req.query && req.query.url) || '').trim();
  if (!url) return res.status(400).json({ ok: false, error: '缺少 url 参数' });
  res.setHeader('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate');
  try {
    const meta = await fetchLinkMeta(url);
    res.status(200).json(meta);
  } catch (e) {
    res.status(200).json({ ok: false, error: e.message || '无法读取该网站信息' });
  }
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();
  try {
    const doWhat = (req.query && req.query.do) || (req.method === 'POST' ? 'chat' : '');
    if (doWhat === 'ping') {
      return res.status(200).json({
        ok: true,
        chatReady: !!(process.env.GEMINI_API_KEY || process.env.OPENAI_API_KEY),
        musicReady: true,
        authReady: authReady()
      });
    }
    if (doWhat === 'music' && req.method === 'GET') return await handleMusic(req, res);
    if (doWhat === 'search' && req.method === 'GET') return await handleSearch(req, res);
    if (doWhat === 'playlist' && req.method === 'GET') return await handlePlaylist(req, res);
    if (doWhat === 'lyric' && req.method === 'GET') return await handleLyric(req, res);
    if (doWhat === 'linkmeta' && req.method === 'GET') return await handleLinkMeta(req, res);
    if (doWhat === 'chat' && req.method === 'POST') return await handleChat(req, res);
    if (doWhat === 'send-code' && req.method === 'POST') return await handleSendCode(req, res);
    if (doWhat === 'verify-code' && req.method === 'POST') return await handleVerifyCode(req, res);
    res.status(404).json({ ok: false, error: '未知操作' });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
};
