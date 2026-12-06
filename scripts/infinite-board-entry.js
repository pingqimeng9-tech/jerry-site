import './infinite-board-viewer.css';
import {
  CANVAS_BACKGROUND_PALETTE,
  CARD_COLOR_PALETTE,
  DEFAULT_CANVAS_BACKGROUND,
  getCardTextColors,
  normalizeCanvasBackground
} from './infinite-board-colors.mjs';
import {
  STICKER_ASSETS,
  getStickerAsset,
  normalizeStickerTransform,
  stickerAssetUrl
} from './infinite-board-stickers.mjs';

(() => {
  const TYPES = new Set(['note', 'todo', 'image', 'link', 'video', 'file', 'sticker', 'gallery', 'reference', 'audio', 'article', 'group', 'chart', 'table', 'drawing', 'timeline', 'flow']);
  const PALETTE = CARD_COLOR_PALETTE.map(({ value }) => value);
  const CHART_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#ec4899', '#84cc16'];
  const EMOJIS = ['💡', '🎯', '✨', '🚀', '❤️', '🌱', '📌', '⭐'];
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const STICKER_DRAG_TYPE = 'application/x-jerry-sticker';
  let boardSequence = 0;

  const uid = () => `board-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const safeUrl = value => {
    try {
      const url = new URL(value, location.origin);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  };
  // 链接卡片里用户手动输入的网址：不能按站内相对路径处理，
  // 没写协议时自动补 https://，而不是拼上本站域名。
  const normalizeExternalUrl = value => {
    const input = String(value || '').trim();
    if (!input) return '';
    const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(input) ? input : `https://${input}`;
    try {
      const url = new URL(candidate);
      return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch {
      return '';
    }
  };
  const GRID_STYLES = ['dots', 'grid', 'none'];
  const normalizeGrid = value => {
    const grid = value && typeof value === 'object' ? value : {};
    const style = GRID_STYLES.includes(grid.style) ? grid.style : 'dots';
    const size = Number.isFinite(grid.size) ? Math.min(72, Math.max(12, grid.size)) : 24;
    return { style, size };
  };
  const clone = value => JSON.parse(JSON.stringify(value));

  function careerTemplate(title = '我的事业走向') {
    const items = [
      { id: uid(), type: 'note', x: -520, y: -70, width: 220, height: 150, color: '#e7f5ff', text: title },
      { id: uid(), type: 'note', x: -220, y: -70, width: 220, height: 150, color: '#ffffff', text: '现在的我\n经验、兴趣与资源' },
      { id: uid(), type: 'note', x: 90, y: -205, width: 220, height: 150, color: '#fff4cc', text: '想继续做的事\n让我有动力的方向' },
      { id: uid(), type: 'note', x: 90, y: 80, width: 220, height: 150, color: '#e9f8ef', text: '需要补足的能力\n学习与实践' },
      { id: uid(), type: 'note', x: 410, y: -70, width: 220, height: 150, color: '#f1eaff', text: '可能的机会\n行业、岗位、合作' },
      { id: uid(), type: 'todo', x: 730, y: -70, width: 240, height: 190, color: '#ffffff', text: '下一步行动', tasks: [{ text: '写下一个小目标', done: false }, { text: '找一个人聊聊', done: false }] },
      { id: uid(), type: 'sticker', x: 420, y: 185, width: 150, height: 140, color: '#fce7f3', emoji: '✨', text: '先试一小步' }
    ];
    const connections = [
      [0, 1], [1, 2], [1, 3], [2, 4], [3, 4], [4, 5]
    ].map(([from, to]) => ({ id: uid(), from: items[from].id, to: items[to].id, label: '' }));
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections };
  }

  const mk = (type, x, y, w, h, color, extra = {}) => ({ id: uid(), type, x, y, width: w, height: h, color, ...extra });
  const mkNote = (x, y, text, color = '#fff4cc', w = 220, h = 140) => mk('note', x, y, w, h, color, { text });
  const mkTodo = (x, y, text, tasks, color = '#ffffff', w = 250, h = 190) => mk('todo', x, y, w, h, color, { text, tasks });
  const mkGroup = (x, y, title, w, h, color = '#eef2f6') => mk('group', x, y, w, h, color, { title, collapsed: false });
  const mkLink = (from, to, label = '') => ({ id: uid(), from, to, label, style: 'bezier', arrow: 'end', color: '', width: 2.5, dash: false });

  function kickoffTemplate() {
    const items = [
      mkGroup(-500, -170, '✅ 开始做', 310, 250, '#e9f8ef'),
      mkNote(-470, -110, '每周一次团队同步', '#ffffff'),
      mkNote(-260, -100, '需求文档评审', '#ffffff'),
      mkGroup(-90, -170, '🔄 继续做', 310, 250, '#fff4cc'),
      mkNote(-60, -110, '保持代码评审', '#ffffff'),
      mkNote(150, -100, '及时更新文档', '#ffffff'),
      mkGroup(320, -170, '🛑 停止做', 310, 250, '#fce7f3'),
      mkNote(350, -110, '临时口头需求', '#ffffff'),
      mkNote(560, -100, '重复造轮子', '#ffffff'),
      mkTodo(380, 150, '会议行动项', [
        { text: '确定本周目标', done: true },
        { text: '分配责任人', done: false },
        { text: '定好下次会议时间', done: false }
      ], '#e7f5ff'),
      mk('sticker', 720, -60, 150, 140, '#fce7f3', { emoji: '🚀', text: '启动！' })
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function swotTemplate() {
    const items = [
      mkGroup(-500, -210, '💪 优势 Strengths', 300, 240, '#e9f8ef'),
      mkNote(-470, -150, '团队协作默契', '#ffffff'),
      mkNote(-260, -140, '技术积累深厚', '#ffffff'),
      mkGroup(-90, -210, '⚠️ 劣势 Weaknesses', 300, 240, '#fff4cc'),
      mkNote(-60, -150, '市场推广不足', '#ffffff'),
      mkNote(150, -140, '文档较分散', '#ffffff'),
      mkGroup(-500, 60, '🌟 机会 Opportunities', 300, 240, '#e7f5ff'),
      mkNote(-470, 120, '新市场增长', '#ffffff'),
      mkNote(-260, 130, '政策利好', '#ffffff'),
      mkGroup(-90, 60, '🔥 威胁 Threats', 300, 240, '#fce7f3'),
      mkNote(-60, 120, '竞品增多', '#ffffff'),
      mkNote(150, 130, '成本上升', '#ffffff')
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function launchTemplate() {
    const items = [
      mk('timeline', -520, -200, 560, 190, '#ffffff', {
        title: '发布里程碑',
        events: [
          { title: '需求冻结', date: '2026-03-01', color: '#3b82f6', description: '' },
          { title: '开发完成', date: '2026-04-15', color: '#8b5cf6', description: '' },
          { title: '灰度测试', date: '2026-05-01', color: '#f59e0b', description: '' },
          { title: '正式上线', date: '2026-05-20', color: '#10b981', description: '' }
        ]
      }),
      mk('table', -520, 60, 340, 220, '#ffffff', {
        title: '上线检查清单',
        rows: [
          [{ text: '检查项', color: '#eef2f6' }, { text: '状态', color: '#eef2f6' }],
          [{ text: '支付流程', color: '' }, { text: '通过', color: '' }],
          [{ text: '数据埋点', color: '' }, { text: '待测', color: '' }],
          [{ text: '客服话术', color: '' }, { text: '进行中', color: '' }]
        ]
      }),
      mkTodo(-100, 60, '上线前待办', [
        { text: '准备发布公告', done: true },
        { text: '回滚预案演练', done: false },
        { text: '监控告警配置', done: false }
      ], '#e7f5ff'),
      mkNote(210, 60, '核心卖点：一键协作，实时同步', '#fff4cc', 240, 140)
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function researchTemplate() {
    const items = [
      mk('chart', -500, -200, 360, 280, '#ffffff', {
        title: '用户满意度分布',
        chartType: 'pie',
        data: [
          { label: '非常满意', value: 45, color: '#10b981' },
          { label: '满意', value: 30, color: '#3b82f6' },
          { label: '一般', value: 15, color: '#f59e0b' },
          { label: '不满意', value: 10, color: '#ef4444' }
        ]
      }),
      mkGroup(-80, -200, '👍 正面反馈', 300, 240, '#e9f8ef'),
      mkNote(-50, -140, '上手很快，界面友好', '#ffffff'),
      mkNote(160, -130, '协作功能好用', '#ffffff'),
      mkGroup(-80, 60, '👎 负面反馈', 300, 240, '#fce7f3'),
      mkNote(-50, 120, '移动端偶尔卡顿', '#ffffff'),
      mkNote(160, 130, '导出格式不够多', '#ffffff'),
      mk('table', 320, 60, 360, 240, '#ffffff', {
        title: '用户画像',
        rows: [
          [{ text: '人群', color: '#eef2f6' }, { text: '占比', color: '#eef2f6' }, { text: '关注点', color: '#eef2f6' }],
          [{ text: '学生', color: '' }, { text: '40%', color: '' }, { text: '免费够用', color: '' }],
          [{ text: '职场人', color: '' }, { text: '45%', color: '' }, { text: '效率', color: '' }],
          [{ text: '团队', color: '' }, { text: '15%', color: '' }, { text: '权限', color: '' }]
        ]
      })
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function contentTemplate() {
    const items = [
      mk('article', -520, -200, 340, 260, '#ffffff', { title: '选题：如何高效远程协作', body: '1. 远程协作的痛点\n2. 常用工具对比\n3. 最佳实践清单\n4. 团队案例', collapsed: false }),
      mk('link', -520, 100, 340, 200, '#ffffff', { url: 'https://www.notion.so', host: 'notion.so', title: 'Notion — 协作知识库', description: '文档、项目、知识管理的一体化工具。', previewMode: 'info', previewStatus: 'idle' }),
      mk('link', -80, 100, 340, 200, '#ffffff', { url: 'https://www.figma.com', host: 'figma.com', title: 'Figma — 在线设计协作', description: '团队实时协作的界面设计工具。', previewMode: 'info', previewStatus: 'idle' }),
      mk('gallery', 340, -200, 320, 220, '#ffffff', { text: '配图素材', images: [{ url: '/images/cover.jpg', caption: '封面' }, { url: '/images/Welcome.png', caption: '欢迎图' }, { url: '/images/character.png', caption: '角色' }] }),
      mkTodo(340, 60, '写作清单', [
        { text: '列大纲', done: true },
        { text: '收集资料', done: true },
        { text: '写初稿', done: false },
        { text: '配图排版', done: false }
      ], '#fff4cc')
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function okrTemplate() {
    const items = [
      mkGroup(-520, -200, '🎯 目标1：提升用户留存', 330, 250, '#e7f5ff'),
      mkNote(-490, -140, 'KR1：次日留存提升到 40%', '#ffffff'),
      mkNote(-280, -130, 'KR2：周活跃提升 20%', '#ffffff'),
      mkGroup(-90, -200, '🎯 目标2：扩大品牌影响', 330, 250, '#e9f8ef'),
      mkNote(-60, -140, 'KR1：全网粉丝 10 万', '#ffffff'),
      mkNote(150, -130, 'KR2：内容发布 50 篇', '#ffffff'),
      mk('chart', -520, 90, 380, 260, '#ffffff', {
        title: '各团队目标进度',
        chartType: 'bar',
        data: [
          { label: '产品', value: 80, color: '#3b82f6' },
          { label: '研发', value: 65, color: '#8b5cf6' },
          { label: '市场', value: 50, color: '#f59e0b' },
          { label: '运营', value: 70, color: '#10b981' }
        ]
      }),
      mkTodo(-60, 100, '本月关键动作', [
        { text: '完成留存实验', done: false },
        { text: '发布品牌视频', done: false },
        { text: '复盘数据', done: true }
      ], '#ffffff')
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function studyTemplate() {
    const items = [
      mk('timeline', -520, -200, 560, 190, '#ffffff', {
        title: '学习里程碑',
        events: [
          { title: '基础语法', date: '2026-06-01', color: '#3b82f6', description: '' },
          { title: '实战项目', date: '2026-06-20', color: '#8b5cf6', description: '' },
          { title: '进阶优化', date: '2026-07-10', color: '#f59e0b', description: '' },
          { title: '作品集整理', date: '2026-07-30', color: '#10b981', description: '' }
        ]
      }),
      mkTodo(-520, 60, '本周任务', [
        { text: '看完第 3 章', done: true },
        { text: '完成课后练习', done: false },
        { text: '写学习笔记', done: false }
      ], '#e7f5ff'),
      mkNote(-250, 60, '要学的内容\n- 数据结构\n- 算法\n- 项目实战', '#fff4cc', 230, 150),
      mkNote(40, 60, '学习资源\n- 官方文档\n- 视频课程\n- 开源项目', '#e9f8ef', 230, 150)
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections: [] };
  }

  function retroTemplate() {
    const items = [
      mkGroup(-520, -180, '😊 做得好', 310, 260, '#e9f8ef'),
      mkNote(-490, -120, '准时交付', '#ffffff'),
      mkNote(-280, -110, '主动沟通', '#ffffff'),
      mkGroup(-90, -180, '🧭 待改进', 310, 260, '#fff4cc'),
      mkNote(-60, -120, '需求变更频繁', '#ffffff'),
      mkNote(150, -110, '会议偏多', '#ffffff'),
      mkGroup(320, -180, '✅ 行动项', 310, 260, '#e7f5ff'),
      mkNote(350, -120, '下周试点双周会', '#ffffff'),
      mkNote(560, -110, '明确需求冻结时间', '#ffffff')
    ];
    const connections = [
      mkLink(items[2].id, items[5].id, '改进'),
      mkLink(items[5].id, items[8].id, '行动')
    ];
    return { version: 1, background: DEFAULT_CANVAS_BACKGROUND, items, connections };
  }

  const templates = [
    { id: 'career', name: '事业路线图', description: '从现状、能力与机会，整理到下一步行动。', make: careerTemplate },
    {
      id: 'brainstorm',
      name: '灵感收集板',
      description: '把灵感、参考资料和待办自由铺在一起。',
      make: () => ({
        version: 1,
        items: [
          { id: uid(), type: 'note', x: -260, y: -80, width: 230, height: 145, color: '#fff4cc', text: '中心想法\n先把灵感放下来' },
          { id: uid(), type: 'note', x: 70, y: -220, width: 220, height: 145, color: '#e7f5ff', text: '参考与素材' },
          { id: uid(), type: 'note', x: 70, y: 45, width: 220, height: 145, color: '#fce7f3', text: '还想探索的问题' },
          { id: uid(), type: 'todo', x: 400, y: -80, width: 230, height: 170, color: '#e9f8ef', text: '接下来试试', tasks: [{ text: '挑一个方向', done: false }] },
          { id: uid(), type: 'sticker', x: 405, y: 145, width: 145, height: 130, color: '#fff4cc', emoji: '💡', text: '保持好奇' }
        ],
        connections: []
      })
    },
    {
      id: 'storyboard',
      name: '故事分镜',
      description: '用卡片排布场景、画面和情绪线索。',
      make: () => ({
        version: 1,
        items: [0, 1, 2, 3].map((number, index) => ({
          id: uid(), type: 'note', x: index * 300 - 420, y: -80, width: 230, height: 160,
          color: PALETTE[index % PALETTE.length], text: `场景 ${number + 1}\n画面、对白或动作`
        })),
        connections: []
      })
    },
    { id: 'kickoff', name: '项目启动会', description: '开始/继续/停止分组，梳理会议结论与行动项。', make: kickoffTemplate },
    { id: 'swot', name: 'SWOT 分析', description: '优势、劣势、机会、威胁四象限。', make: swotTemplate },
    { id: 'launch', name: '产品发布计划', description: '里程碑时间轴 + 检查清单 + 待办。', make: launchTemplate },
    { id: 'research', name: '用户调研看板', description: '满意度饼图 + 反馈分组 + 用户画像表格。', make: researchTemplate },
    { id: 'content', name: '内容创作策划', description: '文章选题 + 参考资料 + 配图素材。', make: contentTemplate },
    { id: 'okr', name: 'OKR 目标管理', description: '目标分组 + 关键结果 + 进度柱状图。', make: okrTemplate },
    { id: 'study', name: '学习计划', description: '学习里程碑 + 本周任务 + 学习笔记。', make: studyTemplate },
    { id: 'retro', name: '周会复盘', description: '做得好 / 待改进 / 行动项三栏。', make: retroTemplate }
  ];

  function control(label, title, action, className = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `jib-tool ${className}`.trim();
    element.textContent = label;
    element.title = title;
    element.setAttribute('aria-label', title);
    element.addEventListener('click', action);
    return element;
  }

  function normalizeData(data) {
    if (!data || data.version !== 1 || !Array.isArray(data.items) || !Array.isArray(data.connections)) {
      throw new Error('无限画布数据格式无效');
    }
    if (data.items.length > 500 || data.connections.length > 1500) throw new Error('画布内容数量超过限制');
    const ids = new Set();
    const items = data.items.map(item => {
      if (!item || typeof item !== 'object' || !TYPES.has(item.type) || typeof item.id !== 'string') {
        throw new Error('画布中包含无法识别的卡片');
      }
      if (!item.id || ids.has(item.id) || !Number.isFinite(item.x) || !Number.isFinite(item.y) ||
          !Number.isFinite(item.width) || !Number.isFinite(item.height)) {
        throw new Error('画布卡片的位置或尺寸无效');
      }
      ids.add(item.id);
      const color = item.color || '#ffffff';
      if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('画布卡片颜色无效');
      const next = {
        ...item,
        width: Math.min(1200, Math.max(150, item.width)),
        height: Math.min(1200, Math.max(90, item.height)),
        color,
        z: Number.isFinite(item.z) ? item.z : 0,
        locked: item.locked === true,
        hidden: item.hidden === true,
        rotation: Number.isFinite(item.rotation) ? item.rotation : 0
      };
      if (item.type === 'image' || item.type === 'video' || item.type === 'audio' || item.type === 'link' || item.type === 'file') {
        next.url = item.url ? safeUrl(item.url) : '';
        if (item.url && !next.url) throw new Error('画布包含无效的网址');
      }
      if (item.type === 'link') {
        next.favicon = item.favicon ? safeUrl(item.favicon) : '';
        next.previewImage = item.previewImage ? safeUrl(item.previewImage) : '';
        next.cover = item.cover ? safeUrl(item.cover) : '';
        next.host = typeof item.host === 'string' ? item.host.slice(0, 253) : '';
        next.previewMode = ['info', 'embed', 'screenshot'].includes(item.previewMode) ? item.previewMode : 'info';
        next.previewStatus = ['idle', 'loading', 'ready', 'blocked', 'error'].includes(item.previewStatus) ? item.previewStatus : 'idle';
        next.collapsed = item.collapsed === true;
        if (!next.host && next.url) { try { next.host = new URL(next.url).hostname; } catch {} }
      }
      if (item.type === 'todo') next.tasks = Array.isArray(item.tasks) ? item.tasks : [];
      if (item.type === 'note') next.html = typeof item.html === 'string' ? item.html : '';
      if (item.type === 'article') {
        next.title = typeof item.title === 'string' ? item.title : '';
        next.body = typeof item.body === 'string' ? item.body : '';
        next.collapsed = item.collapsed === true;
      }
      if (item.type === 'group') {
        next.title = typeof item.title === 'string' ? item.title : '分组';
        next.collapsed = item.collapsed === true;
      }
      if (item.type === 'chart') {
        next.title = typeof item.title === 'string' ? item.title : '';
        next.chartType = ['pie', 'bar', 'line'].includes(item.chartType) ? item.chartType : 'bar';
        next.data = Array.isArray(item.data) ? item.data.map(d => ({
          label: String(d?.label || ''),
          value: Number.isFinite(d?.value) ? d.value : 0,
          color: /^#[0-9a-f]{6}$/i.test(d?.color || '') ? d.color : ''
        })) : [];
      }
      if (item.type === 'table') {
        next.title = typeof item.title === 'string' ? item.title : '';
        next.rows = Array.isArray(item.rows) ? item.rows.map(row => Array.isArray(row) ? row.map(cell => ({
          text: String(cell?.text || ''),
          color: /^#[0-9a-f]{6}$/i.test(cell?.color || '') ? cell.color : ''
        })) : []) : [];
        if (next.rows.length < 1) next.rows = [[{ text: '', color: '' }, { text: '', color: '' }]];
        const cols = Math.max(1, ...next.rows.map(row => row.length));
        next.rows = next.rows.map(row => Array.from({ length: cols }, (_, i) => row[i] || { text: '', color: '' }));
      }
      if (item.type === 'drawing') {
        next.strokes = Array.isArray(item.strokes) ? item.strokes.map(s => ({
          points: Array.isArray(s?.points) ? s.points.filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1])) : [],
          color: /^#[0-9a-f]{6}$/i.test(s?.color || '') ? s.color : '#111827',
          width: Number.isFinite(s?.width) ? Math.min(24, Math.max(1, s.width)) : 3
        })).filter(s => s.points.length >= 2) : [];
        next.strokeColor = /^#[0-9a-f]{6}$/i.test(item.strokeColor || '') ? item.strokeColor : '#111827';
        next.strokeWidth = Number.isFinite(item.strokeWidth) ? Math.min(24, Math.max(1, item.strokeWidth)) : 3;
      }
      if (item.type === 'timeline') {
        next.title = typeof item.title === 'string' ? item.title : '';
        next.events = Array.isArray(item.events) ? item.events.map(e => ({
          title: String(e?.title || ''),
          date: String(e?.date || ''),
          description: String(e?.description || ''),
          color: /^#[0-9a-f]{6}$/i.test(e?.color || '') ? e.color : ''
        })).filter(e => e.title || e.date) : [];
      }
      if (item.type === 'flow') {
        next.shape = ['start', 'end', 'step', 'decision', 'input', 'output'].includes(item.shape) ? item.shape : 'step';
      }
      if (item.type === 'gallery') {
        next.images = Array.isArray(item.images) ? item.images.map(img => ({
          url: safeUrl(img?.url) || '',
          caption: typeof img?.caption === 'string' ? img.caption : ''
        })).filter(img => img.url) : [];
      }
      if (item.type === 'reference') {
        next.targetId = typeof item.targetId === 'string' ? item.targetId : '';
      }
      if (item.type === 'sticker') {
        Object.assign(next, normalizeStickerTransform(item));
        if (item.assetId && !getStickerAsset(item.assetId)) throw new Error('画布包含无法识别的贴纸素材');
      }
      return next;
    });
    const connections = data.connections.map(connection => {
      if (!connection || !ids.has(connection.from) || !ids.has(connection.to) || connection.from === connection.to) {
        throw new Error('画布包含无效连线');
      }
      return {
        id: String(connection.id || uid()),
        from: connection.from,
        to: connection.to,
        label: String(connection.label || ''),
        style: ['bezier', 'straight', 'polyline'].includes(connection.style) ? connection.style : 'bezier',
        arrow: ['end', 'both', 'none'].includes(connection.arrow) ? connection.arrow : 'end',
        color: /^#[0-9a-f]{6}$/i.test(connection.color || '') ? connection.color : '',
        width: Number.isFinite(connection.width) ? Math.min(8, Math.max(1, connection.width)) : 2.5,
        dash: connection.dash === true
      };
    });
    const background = normalizeCanvasBackground(data.background);
    const grid = normalizeGrid(data.grid);
    const theme = data.theme === 'dark' ? 'dark' : 'light';
    return { version: 1, background, grid, theme, items, connections };
  }

  function renderData(data, host, options = {}) {
    host.replaceChildren();
    let board;
    try {
      board = normalizeData(data);
    } catch (error) {
      const message = document.createElement('div');
      message.className = 'jib-error';
      message.textContent = `画布无法打开：${error.message}`;
      host.replaceChildren(message);
      throw error;
    }
    const originalBoard = clone(board);
    board.items.forEach((item, index) => { if (!Number.isFinite(item.z)) item.z = index; });
    let templatePreviewActive = false;

    const editable = options.editable === true;
    const shell = document.createElement('section');
    shell.className = `jib-shell${editable ? '' : ' jib-readonly'}`;
    const viewport = document.createElement('div');
    viewport.className = 'jib-viewport';
    viewport.setAttribute('role', 'application');
    viewport.setAttribute('aria-label', '无限画布，可拖动画布浏览，滚轮或双指缩放');
    let canvasBackground = board.background;
    let theme = board.theme === 'dark' ? 'dark' : 'light';
    const applyTheme = () => {
      const bg = theme === 'dark' ? '#1e293b' : canvasBackground;
      const colors = getCardTextColors(bg);
      viewport.style.setProperty('--jib-canvas-color', bg);
      viewport.style.setProperty('--jib-grid-dot', `${colors.muted}66`);
      viewport.style.setProperty('--jib-grid-line', `${colors.muted}44`);
      viewport.style.setProperty('--jib-connection-color', colors.muted);
      viewport.style.setProperty('--jib-connection-selected', colors.link);
      shell.classList.toggle('jib-theme-dark', theme === 'dark');
    };
    const applyCanvasBackground = color => {
      canvasBackground = normalizeCanvasBackground(color);
      board.background = canvasBackground;
      applyTheme();
    };
    const applyGrid = grid => {
      board.grid = normalizeGrid(grid);
      const { style, size } = board.grid;
      viewport.style.setProperty('--jib-grid-size', `${size}px`);
      if (style === 'dots') {
        viewport.style.backgroundImage = 'radial-gradient(var(--jib-grid-dot) 1px, transparent 1.2px)';
        viewport.style.backgroundSize = `${size}px ${size}px`;
      } else if (style === 'grid') {
        viewport.style.backgroundImage = 'linear-gradient(var(--jib-grid-line) 1px, transparent 1px), linear-gradient(90deg, var(--jib-grid-line) 1px, transparent 1px)';
        viewport.style.backgroundSize = `${size}px ${size}px`;
      } else {
        viewport.style.backgroundImage = 'none';
        viewport.style.backgroundSize = 'auto';
      }
    };
    applyCanvasBackground(canvasBackground);
    applyGrid(board.grid);
    const world = document.createElement('div');
    world.className = 'jib-world';
    const connectorLayer = document.createElementNS(SVG_NS, 'svg');
    connectorLayer.classList.add('jib-connectors');
    const groupsLayer = document.createElement('div');
    groupsLayer.className = 'jib-groups';
    const cardsLayer = document.createElement('div');
    cardsLayer.className = 'jib-cards';
    world.append(connectorLayer, groupsLayer, cardsLayer);
    viewport.append(world);
    shell.append(viewport);
    host.append(shell);

    const toolbar = document.createElement('div');
    toolbar.className = 'jib-toolbar';
    toolbar.setAttribute('role', 'toolbar');
    toolbar.setAttribute('aria-label', '无限画布工具');
    const status = document.createElement('div');
    status.className = 'jib-status';
    status.setAttribute('role', 'status');
    shell.append(toolbar, status);
    const formatBar = document.createElement('div');
    formatBar.className = 'jib-format-bar';
    formatBar.hidden = true;
    const addFormat = (label, command, title, value = null) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = label;
      button.title = title || label;
      button.addEventListener('mousedown', event => {
        event.preventDefault();
        if (command === 'createLink') {
          const url = window.prompt('链接地址');
          if (url) document.execCommand(command, false, url);
        } else {
          document.execCommand(command, false, value);
        }
      });
      formatBar.append(button);
      return button;
    };
    addFormat('B', 'bold', '加粗');
    addFormat('I', 'italic', '斜体');
    addFormat('U', 'underline', '下划线');
    addFormat('•', 'insertUnorderedList', '项目符号');
    addFormat('🔗', 'createLink', '插入链接');
    shell.append(formatBar);
    const fullscreenButton = control('全屏', '全屏展示无限画布', async () => {
      try {
        if (document.fullscreenElement === shell) await document.exitFullscreen();
        else await shell.requestFullscreen();
      } catch (error) {
        setStatus(`无法进入全屏：${error.message}`);
      }
    }, 'jib-fullscreen-tool');
    const cardElements = new Map();
    const pointerPositions = new Map();
    const resizeObserver = new ResizeObserver(() => {
      if (!hasFitted) fitAll();
    });
    resizeObserver.observe(viewport);
    let scale = 1;
    let panX = 0;
    let panY = 0;
    let hasFitted = false;
    let selectedIds = new Set();
    let connectionMode = false;
    let connectionStartId = '';
    let panStart = null;
    let dragStart = null;
    let resizeStart = null;
    let drawStart = null;
    let pinchStart = null;
    let marqueeStart = null;
    let changeTimer = 0;
    let disposed = false;
    const clipboard = [];
    let undoStack = [];
    let redoStack = [];
    let txSnapshot = null;
    let drawer = null;
    let focusedCell = null;
    const WEBSITE_VIEW_W = 1280;
    const WEBSITE_VIEW_H = 800;
    const markerId = `jib-arrow-${++boardSequence}`;
    const pointerCapture = event => {
      try { viewport.setPointerCapture(event.pointerId); } catch {}
    };

    const getRect = () => viewport.getBoundingClientRect();
    const getItem = id => board.items.find(item => item.id === id);
    const setStatus = message => { status.textContent = message; };
    const primaryId = () => selectedIds.values().next().value || '';
    const isSelected = id => selectedIds.has(id);
    const updateToolbarState = () => {
      const has = selectedIds.size > 0;
      const selectors = '[data-action="edit"],[data-action="delete"],[data-action="color"],[data-action="copy"],[data-action="duplicate"],[data-action="layers"]';
      toolbar.querySelectorAll(selectors).forEach(button => { button.disabled = !has; });
      if (drawer) drawer.querySelectorAll(selectors).forEach(button => { button.disabled = !has; });
      const undoButton = toolbar.querySelector('[data-action="undo"]');
      const redoButton = toolbar.querySelector('[data-action="redo"]');
      if (undoButton) undoButton.disabled = undoStack.length === 0;
      if (redoButton) redoButton.disabled = redoStack.length === 0;
    };
    const refreshSelectionUI = () => {
      cardElements.forEach((element, id) => element.classList.toggle('is-selected', isSelected(id)));
      updateToolbarState();
    };
    const selectOnly = id => { selectedIds = new Set(id ? [id] : []); refreshSelectionUI(); };
    const selectMany = ids => { selectedIds = new Set(ids); refreshSelectionUI(); };
    const toggleSelect = id => {
      const next = new Set(selectedIds);
      if (next.has(id)) next.delete(id); else next.add(id);
      selectedIds = next;
      refreshSelectionUI();
    };
    const snapshot = () => clone(board);
    const txBegin = () => { if (!txSnapshot) txSnapshot = snapshot(); };
    const txCommit = () => {
      if (!txSnapshot) return;
      if (JSON.stringify(txSnapshot) !== JSON.stringify(snapshot())) {
        undoStack.push(txSnapshot);
        if (undoStack.length > 60) undoStack.shift();
        redoStack = [];
      }
      txSnapshot = null;
      updateToolbarState();
    };
    const txAbort = () => { txSnapshot = null; };
    const restoreBoard = snap => {
      board = clone(snap);
      board.items.forEach((item, index) => { if (!Number.isFinite(item.z)) item.z = index; });
      selectedIds = new Set();
      canvasBackground = normalizeCanvasBackground(board.background);
      theme = board.theme === 'dark' ? 'dark' : 'light';
      board.grid = normalizeGrid(board.grid);
      applyCanvasBackground(canvasBackground);
      applyGrid(board.grid);
      renderAll();
      updateWorld();
      notifyChange();
    };
    const undo = () => {
      if (!undoStack.length) return;
      redoStack.push(snapshot());
      restoreBoard(undoStack.pop());
    };
    const redo = () => {
      if (!redoStack.length) return;
      undoStack.push(snapshot());
      restoreBoard(redoStack.pop());
    };

    let marqueeMode = false;
    const marquee = document.createElement('div');
    marquee.className = 'jib-marquee';
    marquee.hidden = true;
    viewport.append(marquee);
    const getSelectedItems = () => board.items.filter(item => isSelected(item.id));
    const deleteSelection = () => {
      if (!selectedIds.size) return;
      txBegin();
      const ids = new Set(selectedIds);
      board.items = board.items.filter(item => !ids.has(item.id));
      board.connections = board.connections.filter(connection => !ids.has(connection.from) && !ids.has(connection.to));
      selectedIds = new Set();
      renderAll();
      refreshSelectionUI();
      notifyChange();
      txCommit();
    };
    const copySelection = () => {
      clipboard.length = 0;
      getSelectedItems().forEach(item => clipboard.push(clone(item)));
      setStatus(`已复制 ${clipboard.length} 个节点，按 Ctrl+V 粘贴`);
    };
    const pasteClipboard = () => {
      if (!clipboard.length) { setStatus('剪贴板为空'); return; }
      txBegin();
      const ids = new Map();
      const copies = clipboard.map(source => {
        const copy = clone(source);
        copy.id = uid();
        copy.x += 28;
        copy.y += 28;
        copy.z = (copy.z || 0) + 1;
        ids.set(source.id, copy.id);
        return copy;
      });
      const newConnections = board.connections
        .filter(connection => ids.has(connection.from) && ids.has(connection.to))
        .map(connection => ({ id: uid(), from: ids.get(connection.from), to: ids.get(connection.to), label: connection.label, style: connection.style, arrow: connection.arrow, color: connection.color, width: connection.width, dash: connection.dash }));
      board.items.push(...copies);
      board.connections.push(...newConnections);
      selectMany(copies.map(copy => copy.id));
      renderAll();
      notifyChange();
      txCommit();
    };
    const duplicateSelection = () => {
      if (!selectedIds.size) { setStatus('请先选中节点'); return; }
      copySelection();
      pasteClipboard();
    };
    const selectAll = () => {
      selectMany(board.items.filter(item => !item.hidden).map(item => item.id));
      setStatus(`已选 ${selectedIds.size} 个节点`);
    };
    const reorderSelection = mode => {
      if (!selectedIds.size) return;
      txBegin();
      const selected = getSelectedItems();
      if (mode === 'front') {
        const maxZ = board.items.reduce((m, item) => Math.max(m, item.z || 0), 0);
        selected.forEach((item, index) => { item.z = maxZ + 1 + index; });
      } else if (mode === 'back') {
        const minZ = board.items.reduce((m, item) => Math.min(m, item.z || 0), 0);
        selected.forEach((item, index) => { item.z = minZ - 1 - index; });
      } else if (mode === 'up') {
        selected.forEach(item => { item.z = (item.z || 0) + 1; });
      } else if (mode === 'down') {
        selected.forEach(item => { item.z = (item.z || 0) - 1; });
      }
      renderAll();
      notifyChange();
      txCommit();
    };
    const toggleLockSelection = () => {
      if (!selectedIds.size) return;
      txBegin();
      const anyUnlocked = getSelectedItems().some(item => !item.locked);
      getSelectedItems().forEach(item => { item.locked = anyUnlocked; });
      renderAll();
      notifyChange();
      txCommit();
      setStatus(anyUnlocked ? '已锁定所选节点' : '已解锁所选节点');
    };
    const toggleHideSelection = () => {
      if (!selectedIds.size) return;
      txBegin();
      const anyVisible = getSelectedItems().some(item => !item.hidden);
      getSelectedItems().forEach(item => { item.hidden = anyVisible; });
      selectedIds = new Set();
      renderAll();
      refreshSelectionUI();
      notifyChange();
      txCommit();
      setStatus(anyVisible ? '已隐藏所选节点' : '已显示所选节点');
    };
    const alignSelection = axis => {
      const items = getSelectedItems();
      if (items.length < 2) { setStatus('至少选中两个节点才能对齐'); return; }
      txBegin();
      const minX = Math.min(...items.map(item => item.x));
      const maxX = Math.max(...items.map(item => item.x + item.width));
      const minY = Math.min(...items.map(item => item.y));
      const maxY = Math.max(...items.map(item => item.y + item.height));
      if (axis === 'left') items.forEach(item => { item.x = minX; });
      else if (axis === 'centerX') items.forEach(item => { item.x = (minX + maxX) / 2 - item.width / 2; });
      else if (axis === 'right') items.forEach(item => { item.x = maxX - item.width; });
      else if (axis === 'top') items.forEach(item => { item.y = minY; });
      else if (axis === 'middleY') items.forEach(item => { item.y = (minY + maxY) / 2 - item.height / 2; });
      else if (axis === 'bottom') items.forEach(item => { item.y = maxY - item.height; });
      items.forEach(updateCardPosition);
      renderConnections();
      notifyChange();
      txCommit();
    };
    const distributeSelection = axis => {
      const items = getSelectedItems();
      if (items.length < 3) { setStatus('至少选中三个节点才能等距分布'); return; }
      txBegin();
      if (axis === 'horizontal') {
        const sorted = [...items].sort((a, b) => a.x - b.x);
        const total = sorted.reduce((sum, item) => sum + item.width, 0);
        const span = sorted[sorted.length - 1].x + sorted[sorted.length - 1].width - sorted[0].x - total;
        const gap = Math.max(0, span / (sorted.length - 1));
        let cursor = sorted[0].x;
        sorted.forEach(item => { item.x = cursor; cursor += item.width + gap; });
      } else {
        const sorted = [...items].sort((a, b) => a.y - b.y);
        const total = sorted.reduce((sum, item) => sum + item.height, 0);
        const span = sorted[sorted.length - 1].y + sorted[sorted.length - 1].height - sorted[0].y - total;
        const gap = Math.max(0, span / (sorted.length - 1));
        let cursor = sorted[0].y;
        sorted.forEach(item => { item.y = cursor; cursor += item.height + gap; });
      }
      items.forEach(updateCardPosition);
      renderConnections();
      notifyChange();
      txCommit();
    };
    const showArrangeMenu = () => {
      openDialog('排列与图层', () => {
        const content = document.createElement('div');
        content.className = 'jib-arrange-grid';
        const action = (label, run) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'jib-arrange-action';
          button.textContent = label;
          button.addEventListener('click', () => { run(); shell.querySelector('.jib-dialog-backdrop')?.remove(); });
          return button;
        };
        content.append(
          action('置于顶层', () => reorderSelection('front')),
          action('上移一层', () => reorderSelection('up')),
          action('下移一层', () => reorderSelection('down')),
          action('置于底层', () => reorderSelection('back')),
          action('锁定/解锁', toggleLockSelection),
          action('隐藏/显示', toggleHideSelection),
          action('左对齐', () => alignSelection('left')),
          action('水平居中', () => alignSelection('centerX')),
          action('右对齐', () => alignSelection('right')),
          action('顶部对齐', () => alignSelection('top')),
          action('垂直居中', () => alignSelection('middleY')),
          action('底部对齐', () => alignSelection('bottom')),
          action('水平等距', () => distributeSelection('horizontal')),
          action('垂直等距', () => distributeSelection('vertical')),
          action('复制', copySelection),
          action('粘贴', pasteClipboard)
        );
        const hint = document.createElement('p');
        hint.className = 'jib-background-hint';
        hint.textContent = '快捷键：Ctrl+C 复制 · Ctrl+V 粘贴 · Ctrl+D 复制一份 · Ctrl+Z 撤销 · Ctrl+Y 重做 · Ctrl+A 全选 · Delete 删除';
        content.append(hint);
        return content;
      });
    };
    const startMarquee = (clientX, clientY, additive) => {
      marqueeStart = { clientX, clientY, additive, baseIds: additive ? [...selectedIds] : [] };
      marquee.hidden = false;
      updateMarquee(clientX, clientY);
    };
    const updateMarquee = (clientX, clientY) => {
      if (!marqueeStart) return;
      const rect = getRect();
      const sx = Math.min(marqueeStart.clientX, clientX) - rect.left;
      const sy = Math.min(marqueeStart.clientY, clientY) - rect.top;
      const ex = Math.max(marqueeStart.clientX, clientX) - rect.left;
      const ey = Math.max(marqueeStart.clientY, clientY) - rect.top;
      marquee.style.left = `${sx}px`;
      marquee.style.top = `${sy}px`;
      marquee.style.width = `${Math.max(0, ex - sx)}px`;
      marquee.style.height = `${Math.max(0, ey - sy)}px`;
      const p1 = worldPointAt(marqueeStart.clientX, marqueeStart.clientY);
      const p2 = worldPointAt(clientX, clientY);
      const minX = Math.min(p1.x, p2.x), maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y), maxY = Math.max(p1.y, p2.y);
      const hits = board.items
        .filter(item => !item.hidden && item.x < maxX && item.x + item.width > minX && item.y < maxY && item.y + item.height > minY)
        .map(item => item.id);
      selectMany([...marqueeStart.baseIds, ...hits]);
    };
    const endMarquee = () => {
      marqueeStart = null;
      marquee.hidden = true;
    };
    const applyCardColor = (card, color) => {
      if (!card) return;
      card.style.setProperty('--jib-card-color', color);
      const textColors = getCardTextColors(color);
      card.style.setProperty('--jib-card-foreground', textColors.foreground);
      card.style.setProperty('--jib-card-muted', textColors.muted);
      card.style.setProperty('--jib-card-placeholder', textColors.placeholder);
      card.style.setProperty('--jib-card-link', textColors.link);
    };
    const notifyChange = () => {
      if (!editable || typeof options.onChange !== 'function') return;
      window.clearTimeout(changeTimer);
      changeTimer = window.setTimeout(() => options.onChange(getData()), 180);
      setStatus('有未保存的画布更改');
    };
    const updateWorld = () => {
      world.style.transform = `translate(${panX}px,${panY}px) scale(${scale})`;
    };
    const worldPointAt = (clientX, clientY) => {
      const rect = getRect();
      return {
        x: (clientX - rect.left - rect.width / 2 - panX) / scale,
        y: (clientY - rect.top - rect.height / 2 - panY) / scale
      };
    };
    const updateCardPosition = item => {
      const element = cardElements.get(item.id);
      if (!element) return;
      element.style.left = `${item.x}px`;
      element.style.top = `${item.y}px`;
      element.style.width = `${item.width}px`;
      element.style.minHeight = `${item.height}px`;
      if (item.type === 'table') element.style.height = `${item.height}px`;
    };
    const syncCardHeight = item => {
      if (item.type === 'group' || item.type === 'table') return;
      const element = cardElements.get(item.id);
      if (!element) return;
      const height = Math.max(90, element.offsetHeight);
      if (Math.abs(height - item.height) > 1) {
        item.height = height;
        renderConnections();
      }
    };
    const fitWebsitePreview = screen => {
      if (!screen) return;
      const iframe = screen.querySelector('iframe');
      if (!iframe) return;
      const width = screen.clientWidth || 240;
      const height = screen.clientHeight || 280;
      const scale = Math.max(0.12, Math.min(1, width / WEBSITE_VIEW_W, height / WEBSITE_VIEW_H));
      iframe.style.width = `${WEBSITE_VIEW_W}px`;
      iframe.style.height = `${WEBSITE_VIEW_H}px`;
      iframe.style.transform = `scale(${scale})`;
    };
    const cardLabel = type => ({
      note: '便签', todo: '待办', image: '图片', link: '网站', video: '视频', file: '文件', sticker: '贴纸', gallery: '图库', reference: '引用', audio: '音频', article: '文章', group: '分组', chart: '图表', table: '表格', drawing: '手绘', timeline: '时间轴', flow: '流程图'
    })[type] || '卡片';
    const formatBytes = size => {
      if (!Number.isFinite(size) || size <= 0) return '';
      const units = ['B', 'KB', 'MB', 'GB'];
      let value = size;
      let index = 0;
      while (value >= 1024 && index < units.length - 1) { value /= 1024; index++; }
      return `${value.toFixed(value >= 100 || index === 0 ? 0 : 1)} ${units[index]}`;
    };
    const fileIconFor = name => {
      const ext = String(name || '').split('.').pop().toLowerCase();
      const groups = {
        image: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'avif', 'bmp', 'ico'],
        pdf: ['pdf'], word: ['doc', 'docx'], excel: ['xls', 'xlsx', 'csv'], ppt: ['ppt', 'pptx'],
        audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a'], video: ['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv'],
        archive: ['zip', 'rar', '7z', 'tar', 'gz'], text: ['txt', 'md', 'log'],
        code: ['js', 'ts', 'jsx', 'tsx', 'html', 'css', 'json', 'py', 'java', 'c', 'cpp', 'php', 'go', 'rs']
      };
      if (groups.image.includes(ext)) return '🖼️';
      if (groups.pdf.includes(ext)) return '📕';
      if (groups.word.includes(ext)) return '📘';
      if (groups.excel.includes(ext)) return '📗';
      if (groups.ppt.includes(ext)) return '📙';
      if (groups.audio.includes(ext)) return '🎵';
      if (groups.video.includes(ext)) return '🎬';
      if (groups.archive.includes(ext)) return '🗜️';
      if (groups.text.includes(ext)) return '📄';
      if (groups.code.includes(ext)) return '🧩';
      return '📎';
    };
    const showLightbox = (src, caption) => {
      if (!src) return;
      openDialog('查看图片', () => {
        const content = document.createElement('div');
        content.className = 'jib-lightbox';
        const image = document.createElement('img');
        image.src = src;
        image.alt = caption || '图片';
        image.loading = 'eager';
        const label = document.createElement('p');
        label.className = 'jib-lightbox-caption';
        label.textContent = caption || '';
        content.append(image, label);
        return content;
      });
    };
    const copyText = async text => {
      try { await navigator.clipboard.writeText(text); setStatus('已复制网址'); }
      catch { setStatus('复制失败，请手动复制'); }
    };
    const makeCardHeader = (card, item) => {
      if (!editable) return;
      const header = document.createElement('header');
      header.className = 'jib-card-header';
      const tools = document.createElement('div');
      tools.className = 'jib-card-tools';
      const drag = document.createElement('button');
      drag.type = 'button';
      drag.className = 'jib-drag-handle';
      drag.textContent = '⠿';
      drag.title = '拖动卡片';
      drag.setAttribute('aria-label', '拖动卡片');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'jib-small-button';
      remove.textContent = '×';
      remove.title = '删除卡片';
      remove.setAttribute('aria-label', '删除卡片');
      remove.addEventListener('click', event => {
        event.stopPropagation();
        removeItem(item.id);
      });
      tools.append(drag, remove);
      header.append(tools);
      card.append(header);
    };
    const renderChart = item => {
      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 300 180');
      svg.setAttribute('preserveAspectRatio', 'none');
      svg.classList.add('jib-chart-svg');
      const data = (item.data || []).filter(d => Number.isFinite(d.value));
      if (!data.length) return svg;
      const colorAt = (d, i) => d.color || CHART_COLORS[i % CHART_COLORS.length];
      const addText = (x, y, text, opts = {}) => {
        const t = document.createElementNS(SVG_NS, 'text');
        t.setAttribute('x', x);
        t.setAttribute('y', y);
        t.setAttribute('text-anchor', opts.anchor || 'middle');
        t.setAttribute('font-size', opts.size || 10);
        t.setAttribute('fill', opts.fill || '#64748b');
        t.textContent = text;
        svg.append(t);
        return t;
      };
      if (item.chartType === 'pie') {
        const total = data.reduce((sum, d) => sum + Math.max(0, d.value), 0) || 1;
        const cx = 150, cy = 82, r = 60;
        let angle = -Math.PI / 2;
        data.forEach((d, i) => {
          const frac = Math.max(0, d.value) / total;
          const end = angle + frac * Math.PI * 2;
          const large = frac > 0.5 ? 1 : 0;
          const x1 = cx + r * Math.cos(angle), y1 = cy + r * Math.sin(angle);
          const x2 = cx + r * Math.cos(end), y2 = cy + r * Math.sin(end);
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('d', `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`);
          path.setAttribute('fill', colorAt(d, i));
          svg.append(path);
          const mid = angle + frac * Math.PI;
          const pct = Math.round(frac * 100);
          if (pct >= 5) addText(cx + r * 0.66 * Math.cos(mid), cy + r * 0.66 * Math.sin(mid) + 3, `${d.label || '数据'} ${pct}%`, { fill: '#1f2937', size: 9 });
          angle = end;
        });
      } else if (item.chartType === 'line') {
        const max = Math.max(...data.map(d => d.value), 1);
        const step = 280 / Math.max(1, data.length - 1);
        const pts = data.map((d, i) => [20 + i * step, 140 - (Math.max(0, d.value) / max) * 115]);
        let dAttr = '';
        pts.forEach((p, i) => { dAttr += (i === 0 ? 'M' : 'L') + ` ${p[0]} ${p[1]}`; });
        const line = document.createElementNS(SVG_NS, 'path');
        line.setAttribute('d', dAttr);
        line.setAttribute('fill', 'none');
        line.setAttribute('stroke', '#3b82f6');
        line.setAttribute('stroke-width', '3');
        line.setAttribute('stroke-linecap', 'round');
        svg.append(line);
        pts.forEach((p, i) => {
          const c = document.createElementNS(SVG_NS, 'circle');
          c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', '4');
          c.setAttribute('fill', colorAt(data[i], i));
          svg.append(c);
          addText(p[0], p[1] - 7, data[i].value, { fill: '#1f2937', size: 9 });
          addText(p[0], 166, data[i].label || '数据', { size: 9 });
        });
      } else {
        const max = Math.max(...data.map(d => d.value), 1);
        const bw = 240 / data.length;
        data.forEach((d, i) => {
          const x = 30 + i * bw + 6;
          const h = (Math.max(0, d.value) / max) * 125;
          const y = 145 - h;
          const rect = document.createElementNS(SVG_NS, 'rect');
          rect.setAttribute('x', x);
          rect.setAttribute('y', y);
          rect.setAttribute('width', bw - 12);
          rect.setAttribute('height', h);
          rect.setAttribute('rx', '3');
          rect.setAttribute('fill', colorAt(d, i));
          svg.append(rect);
          addText(x + (bw - 12) / 2, y - 5, d.value, { fill: '#1f2937', size: 9 });
          addText(x + (bw - 12) / 2, 163, d.label || '数据', { size: 9 });
        });
      }
      return svg;
    };

    const strokePathD = points => points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p[0]} ${p[1]}`).join(' ');
    const parseDateValue = value => { const t = new Date(value).getTime(); return Number.isFinite(t) ? t : NaN; };

    const renderCard = item => {
      const card = document.createElement('article');
      card.className = `jib-card jib-card-${item.type}`;
      card.dataset.id = item.id;
      applyCardColor(card, item.color);
      cardElements.set(item.id, card);
      updateCardPosition(item);
      if (Number.isFinite(item.rotation) && item.rotation) card.style.transform = `rotate(${item.rotation}deg)`;
      makeCardHeader(card, item);
      if (editable && item.type !== 'sticker') {
        const resizeHandle = document.createElement('button');
        resizeHandle.type = 'button';
        resizeHandle.className = 'jib-resize-handle';
        resizeHandle.title = '拖动调整大小';
        resizeHandle.setAttribute('aria-label', '调整大小');
        card.append(resizeHandle);
      }

      if (item.type === 'note') {
        const text = document.createElement('div');
        text.className = 'jib-note-body';
        if (item.html) text.innerHTML = item.html; else text.textContent = item.text || '';
        text.dataset.placeholder = '写下一个想法…';
        if (editable) {
          text.contentEditable = 'true';
          text.setAttribute('role', 'textbox');
          text.setAttribute('aria-multiline', 'true');
          text.addEventListener('focus', () => { txBegin(); if (formatBar) formatBar.hidden = false; });
          text.addEventListener('blur', () => { txCommit(); window.setTimeout(() => { if (formatBar) formatBar.hidden = true; }, 160); });
          text.addEventListener('input', () => { item.text = text.innerText; item.html = text.innerHTML.replace(/<script[\s\S]*?<\/script>/gi, ''); syncCardHeight(item); notifyChange(); });
        }
        card.append(text);
      } else if (item.type === 'todo') {
        const head = document.createElement('div');
        head.className = 'jib-todo-head';
        const heading = document.createElement('div');
        heading.className = 'jib-todo-title';
        heading.textContent = item.text || '待办事项';
        if (editable) {
          heading.contentEditable = 'true';
          heading.setAttribute('role', 'textbox');
          heading.addEventListener('focus', txBegin);
          heading.addEventListener('blur', txCommit);
          heading.addEventListener('input', () => { item.text = heading.innerText; syncCardHeight(item); notifyChange(); });
        }
        const meta = document.createElement('span');
        meta.className = 'jib-todo-count';
        head.append(heading, meta);
        card.append(head);
        const progress = document.createElement('div');
        progress.className = 'jib-todo-progress';
        const bar = document.createElement('span');
        const updateProgress = () => {
          const total = item.tasks.length;
          const done = item.tasks.filter(task => task.done).length;
          bar.style.width = total ? `${Math.round(done / total * 100)}%` : '0%';
          meta.textContent = `${done}/${total}`;
        };
        progress.append(bar);
        updateProgress();
        card.append(progress);
        const list = document.createElement('div');
        list.className = 'jib-todo-list';
        item.tasks.forEach((task, index) => {
          const row = document.createElement('label');
          row.className = `jib-todo-row${task.done ? ' is-done' : ''}`;
          const check = document.createElement('input');
          check.type = 'checkbox';
          check.checked = task.done === true;
          check.disabled = !editable;
          check.addEventListener('change', () => {
            txBegin();
            task.done = check.checked;
            row.classList.toggle('is-done', task.done);
            updateProgress();
            notifyChange();
            txCommit();
          });
          const text = document.createElement('input');
          text.type = 'text';
          text.value = String(task.text || '');
          text.placeholder = '待办内容';
          text.readOnly = !editable;
          text.addEventListener('focus', txBegin);
          text.addEventListener('blur', txCommit);
          text.addEventListener('input', () => { task.text = text.value; notifyChange(); });
          text.addEventListener('keydown', event => {
            if (event.key === 'Enter' && editable) {
              event.preventDefault();
              addTask(item, index + 1, card);
            }
          });
          row.append(check, text);
          list.append(row);
        });
        card.append(list);
        if (editable) {
          const addTaskButton = document.createElement('button');
          addTaskButton.type = 'button';
          addTaskButton.className = 'jib-add-task';
          addTaskButton.textContent = '+ 添加待办';
          addTaskButton.addEventListener('click', () => addTask(item, item.tasks.length, card));
          card.append(addTaskButton);
        }
      } else if (item.type === 'link') {
        const url = safeUrl(item.url);
        const host = item.host || (() => { try { return new URL(url).hostname; } catch { return ''; } })();
        const embedMode = item.previewMode === 'embed';

        const website = document.createElement('div');
        website.className = 'jib-website jib-website-live';

        // 顶部信息条：favicon + 域名 + 标题 + 操作按钮
        const bar = document.createElement('div');
        bar.className = 'jib-website-bar';
        const fav = document.createElement('img');
        fav.className = 'jib-website-favicon';
        fav.alt = '';
        fav.referrerPolicy = 'no-referrer';
        if (item.favicon) fav.src = item.favicon; else fav.style.display = 'none';
        fav.addEventListener('error', () => { fav.style.display = 'none'; }, { once: true });
        const hostLabel = document.createElement('span');
        hostLabel.className = 'jib-website-host';
        hostLabel.textContent = host || '网页链接';
        const titleLabel = document.createElement('span');
        titleLabel.className = 'jib-website-title';
        titleLabel.textContent = item.title || '';
        if (!item.title) titleLabel.style.display = 'none';
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'jib-website-btn';
        copyBtn.textContent = '复制';
        copyBtn.title = '复制链接';
        copyBtn.addEventListener('click', event => { event.stopPropagation(); copyText(url); });
        const modeBtn = document.createElement('button');
        modeBtn.type = 'button';
        modeBtn.className = 'jib-website-btn';
        modeBtn.textContent = embedMode ? '信息' : '预览';
        modeBtn.title = embedMode ? '切换为信息卡片' : '切换为内嵌预览';
        modeBtn.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.previewMode = embedMode ? 'info' : 'embed';
          renderAll();
          notifyChange();
          txCommit();
        });
        const collapseBtn = document.createElement('button');
        collapseBtn.type = 'button';
        collapseBtn.className = 'jib-website-btn';
        collapseBtn.textContent = item.collapsed ? '展开' : '收起';
        collapseBtn.title = '展开或收起预览';
        collapseBtn.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.collapsed = !item.collapsed;
          renderAll();
          notifyChange();
          txCommit();
        });
        const reloadBtn = document.createElement('button');
        reloadBtn.type = 'button';
        reloadBtn.className = 'jib-website-btn';
        reloadBtn.textContent = '刷新';
        reloadBtn.title = '重新加载预览';
        if (!embedMode) reloadBtn.style.display = 'none';
        const openBtn = document.createElement('a');
        openBtn.className = 'jib-website-btn jib-website-open';
        openBtn.textContent = '打开网站';
        openBtn.title = '在新标签页打开网站';
        if (url) { openBtn.href = url; openBtn.target = '_blank'; openBtn.rel = 'noopener noreferrer'; }
        else openBtn.classList.add('is-disabled');
        bar.append(fav, hostLabel, titleLabel, copyBtn, modeBtn, reloadBtn, collapseBtn, openBtn);
        website.append(bar);

        if (!item.collapsed) {
          if (embedMode) {
            // 实时预览：iframe 以固定虚拟视口(1280×800)渲染，再等比缩放到卡片宽度。
            const frame = document.createElement('div');
            frame.className = 'jib-website-frame jib-website-live-frame';
            frame.style.height = `${Math.max(160, item.height - 80)}px`;
            const screen = document.createElement('div');
            screen.className = 'jib-website-screen';
            frame.append(screen);
            if (url) {
              const iframe = document.createElement('iframe');
              iframe.className = 'jib-website-iframe';
              iframe.src = url;
              iframe.title = item.title || host || '网站预览';
              iframe.referrerPolicy = 'no-referrer';
              iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-forms allow-downloads allow-modals');
              iframe.addEventListener('load', () => { item.previewStatus = 'ready'; });
              iframe.addEventListener('error', () => { item.previewStatus = 'blocked'; });
              screen.append(iframe);
              fitWebsitePreview(screen);
              requestAnimationFrame(() => fitWebsitePreview(screen));
            } else {
              const empty = document.createElement('div');
              empty.className = 'jib-website-live-fallback';
              empty.textContent = '尚未设置网址，点击「编辑」填写链接';
              frame.append(empty);
            }
            reloadBtn.addEventListener('click', () => {
              const current = frame.querySelector('iframe');
              if (current && url) {
                current.src = 'about:blank';
                requestAnimationFrame(() => { current.src = url; });
              }
            });
            website.append(frame);
          } else {
            // 信息卡片：favicon + 标题 + 简介 + 封面（iframe 被禁或用户选择信息模式时降级）
            const info = document.createElement('div');
            info.className = 'jib-website-main';
            if (item.previewImage) {
              const cover = document.createElement('a');
              cover.className = 'jib-website-cover';
              if (url) { cover.href = url; cover.target = '_blank'; cover.rel = 'noopener noreferrer'; }
              const image = document.createElement('img');
              image.src = item.previewImage;
              image.alt = item.title || '';
              image.referrerPolicy = 'no-referrer';
              cover.append(image);
              info.append(cover);
            }
            const title = document.createElement('div');
            title.className = 'jib-website-title';
            title.textContent = item.title || host || '网页链接';
            const desc = document.createElement('p');
            desc.className = 'jib-website-desc';
            desc.textContent = item.description || '暂无简介';
            info.append(title, desc);
            website.append(info);
          }
        }
        card.append(website);
      } else if (item.type === 'image') {
        const src = safeUrl(item.url);
        if (src) {
          const image = document.createElement('img');
          image.className = 'jib-image';
          image.src = src;
          image.alt = item.caption || item.title || '画布图片';
          image.loading = 'lazy';
          image.title = '点击放大查看';
          image.addEventListener('load', () => { syncCardHeight(item); notifyChange(); }, { once: true });
          image.addEventListener('click', () => showLightbox(src, item.caption || ''));
          card.append(image);
        } else {
          const empty = document.createElement('div');
          empty.className = 'jib-note-body';
          empty.textContent = '图片地址不可用';
          card.append(empty);
        }
        if (item.caption) {
          const caption = document.createElement('div');
          caption.className = 'jib-image-caption';
          caption.textContent = item.caption;
          card.append(caption);
        }
      } else if (item.type === 'gallery') {
        const grid = document.createElement('div');
        grid.className = 'jib-gallery-grid';
        (item.images || []).forEach(image => {
          const src = safeUrl(image.url);
          if (!src) return;
          const cell = document.createElement('figure');
          cell.className = 'jib-gallery-cell';
          const img = document.createElement('img');
          img.src = src;
          img.alt = image.caption || '图库图片';
          img.loading = 'lazy';
          img.addEventListener('click', () => showLightbox(src, image.caption || ''));
          cell.append(img);
          if (image.caption) {
            const figcaption = document.createElement('figcaption');
            figcaption.textContent = image.caption;
            cell.append(figcaption);
          }
          if (editable) {
            const remove = document.createElement('button');
            remove.type = 'button';
            remove.className = 'jib-gallery-remove';
            remove.textContent = '×';
            remove.title = '移除图片';
            remove.setAttribute('aria-label', '移除图片');
            remove.addEventListener('click', event => {
              event.stopPropagation();
              item.images = item.images.filter(entry => entry !== image);
              renderAll();
              notifyChange();
            });
            cell.append(remove);
          }
          grid.append(cell);
        });
        card.append(grid);
        if (!(item.images || []).length) {
          const empty = document.createElement('div');
          empty.className = 'jib-note-body';
          empty.textContent = '图库还是空的';
          card.append(empty);
        }
        if (editable) {
          const addButton = document.createElement('button');
          addButton.type = 'button';
          addButton.className = 'jib-add-task';
          addButton.textContent = '+ 添加图片';
          addButton.addEventListener('click', () => showGalleryPicker(item));
          card.append(addButton);
        }
      } else if (item.type === 'video') {
        const src = safeUrl(item.url);
        if (src) {
          const video = document.createElement('video');
          video.className = 'jib-video';
          video.src = src;
          video.controls = true;
          video.preload = 'metadata';
          video.addEventListener('loadedmetadata', () => { syncCardHeight(item); notifyChange(); }, { once: true });
          card.append(video);
        } else {
          const message = document.createElement('div');
          message.className = 'jib-note-body';
          message.textContent = '视频地址不可用';
          card.append(message);
        }
        if (item.title) {
          const caption = document.createElement('div');
          caption.className = 'jib-image-caption';
          caption.textContent = item.title;
          card.append(caption);
        }
      } else if (item.type === 'file') {
        const href = safeUrl(item.url);
        const name = item.title || (href ? href.split('/').pop().split('?')[0] : '') || '附件';
        const ext = name.includes('.') ? name.split('.').pop().toUpperCase() : '';
        const body = document.createElement('div');
        body.className = 'jib-file-main';
        const icon = document.createElement('span');
        icon.className = 'jib-file-icon';
        icon.textContent = fileIconFor(name);
        const info = document.createElement('div');
        info.className = 'jib-file-info';
        const fileName = document.createElement('strong');
        fileName.className = 'jib-file-name';
        fileName.textContent = name;
        const fileMeta = document.createElement('span');
        fileMeta.className = 'jib-file-meta';
        fileMeta.textContent = [ext, formatBytes(item.size)].filter(Boolean).join(' · ') || '附件';
        info.append(fileName, fileMeta);
        body.append(icon, info);
        card.append(body);
        if (href) {
          const open = document.createElement('a');
          open.className = 'jib-website-btn jib-file-open';
          open.textContent = '打开 / 下载';
          open.href = href;
          open.target = '_blank';
          open.rel = 'noopener noreferrer';
          if (href.startsWith('/')) open.download = name;
          card.append(open);
        }
      } else if (item.type === 'chart') {
        const head = document.createElement('div');
        head.className = 'jib-article-head';
        const title = document.createElement('div');
        title.className = 'jib-article-title';
        title.textContent = item.title || '图表';
        if (editable) {
          title.contentEditable = 'true';
          title.addEventListener('focus', txBegin);
          title.addEventListener('blur', txCommit);
          title.addEventListener('input', () => { item.title = title.innerText; notifyChange(); });
        }
        head.append(title);
        card.append(head);
        card.append(renderChart(item));
        const legend = document.createElement('div');
        legend.className = 'jib-chart-legend';
        (item.data || []).forEach((row, i) => {
          const legendItem = document.createElement('span');
          legendItem.className = 'jib-chart-legend-item';
          const dot = document.createElement('i');
          dot.style.backgroundColor = row.color || CHART_COLORS[i % CHART_COLORS.length];
          legendItem.append(dot, document.createTextNode(`${row.label || '数据'} ${row.value}`));
          legend.append(legendItem);
        });
        card.append(legend);
        if (editable) {
          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'jib-add-task';
          editBtn.textContent = '✎ 编辑数据';
          editBtn.title = '编辑图表数据';
          editBtn.addEventListener('click', event => { event.stopPropagation(); showChartEditor(item); });
          card.append(editBtn);
        }
      } else if (item.type === 'table') {
        const head = document.createElement('div');
        head.className = 'jib-article-head';
        const title = document.createElement('div');
        title.className = 'jib-article-title';
        title.textContent = item.title || '表格';
        if (editable) {
          title.contentEditable = 'true';
          title.addEventListener('focus', txBegin);
          title.addEventListener('blur', txCommit);
          title.addEventListener('input', () => { item.title = title.innerText; notifyChange(); });
        }
        const toolWrap = document.createElement('div');
        toolWrap.className = 'jib-table-tools';
        const tool = (labelText, titleText, action) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'jib-small-button';
          button.textContent = labelText;
          button.title = titleText;
          button.addEventListener('click', event => { event.stopPropagation(); action(); });
          toolWrap.append(button);
        };
        tool('＋行', '在下方插入一行', () => {
          txBegin();
          const cols = Math.max(1, ...item.rows.map(r => r.length));
          const rowIndex = focusedCell ? Math.min(item.rows.length, focusedCell.row + 1) : item.rows.length;
          item.rows.splice(rowIndex, 0, Array.from({ length: cols }, () => ({ text: '', color: '' })));
          renderAll(); notifyChange(); txCommit();
        });
        tool('＋列', '在右侧插入一列', () => {
          txBegin();
          item.rows.forEach(row => row.splice(focusedCell ? focusedCell.col + 1 : row.length, 0, { text: '', color: '' }));
          renderAll(); notifyChange(); txCommit();
        });
        tool('－行', '删除当前行', () => {
          if (item.rows.length <= 1) return;
          txBegin();
          item.rows.splice(focusedCell ? focusedCell.row : item.rows.length - 1, 1);
          renderAll(); notifyChange(); txCommit();
        });
        tool('－列', '删除当前列', () => {
          const cols = Math.max(1, ...item.rows.map(r => r.length));
          if (cols <= 1) return;
          txBegin();
          const colIndex = focusedCell ? focusedCell.col : cols - 1;
          item.rows.forEach(row => row.splice(colIndex, 1));
          renderAll(); notifyChange(); txCommit();
        });
        tool('填色', '给当前单元格填色', () => {
          if (!focusedCell) { setStatus('请先点选一个单元格'); return; }
          const cell = item.rows[focusedCell.row]?.[focusedCell.col];
          if (!cell) return;
          openDialog('单元格颜色', overlay => {
            const content = document.createElement('div');
            const input = document.createElement('input');
            input.type = 'color';
            input.value = cell.color || '#ffffff';
            input.addEventListener('input', () => { cell.color = input.value; renderAll(); notifyChange(); });
            const clear = document.createElement('button');
            clear.type = 'button';
            clear.className = 'jib-add-task';
            clear.textContent = '清除颜色';
            clear.addEventListener('click', () => { cell.color = ''; renderAll(); notifyChange(); overlay.remove(); });
            content.append(input, clear);
            return content;
          });
        });
        head.append(title, toolWrap);
        card.append(head);
        const tableWrap = document.createElement('div');
        tableWrap.className = 'jib-table-wrap';
        const table = document.createElement('table');
        table.className = 'jib-table';
        item.rows.forEach((row, r) => {
          const tr = document.createElement('tr');
          row.forEach((cell, c) => {
            const td = document.createElement('td');
            if (cell.color) td.style.backgroundColor = cell.color;
            td.textContent = cell.text || '';
            if (editable) {
              td.contentEditable = 'true';
              td.addEventListener('focus', () => { focusedCell = { row: r, col: c }; txBegin(); });
              td.addEventListener('blur', txCommit);
              td.addEventListener('input', () => { cell.text = td.innerText; notifyChange(); });
            }
            tr.append(td);
          });
          table.append(tr);
        });
        tableWrap.append(table);
        card.append(tableWrap);
      } else if (item.type === 'drawing') {
        const bar = document.createElement('div');
        bar.className = 'jib-draw-bar';
        const toolButton = (labelText, tool, titleText) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = `jib-small-button${item.tool === tool ? ' is-active' : ''}`;
          button.textContent = labelText;
          button.title = titleText;
          button.addEventListener('click', event => {
            event.stopPropagation();
            txBegin();
            item.tool = item.tool === tool ? '' : tool;
            renderAll();
            notifyChange();
            txCommit();
          });
          bar.append(button);
        };
        toolButton('画笔', 'pen', '开启画笔');
        toolButton('橡皮', 'eraser', '开启橡皮');
        const undoBtn = document.createElement('button');
        undoBtn.type = 'button';
        undoBtn.className = 'jib-small-button';
        undoBtn.textContent = '撤销';
        undoBtn.title = '撤销上一笔';
        undoBtn.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.strokes.pop();
          renderAll();
          notifyChange();
          txCommit();
        });
        bar.append(undoBtn);
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'jib-small-button';
        clearBtn.textContent = '清空';
        clearBtn.title = '清空画布';
        clearBtn.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.strokes = [];
          renderAll();
          notifyChange();
          txCommit();
        });
        bar.append(clearBtn);
        const colorInput = document.createElement('input');
        colorInput.type = 'color';
        colorInput.value = item.strokeColor || '#111827';
        colorInput.title = '画笔颜色';
        colorInput.addEventListener('input', () => { item.strokeColor = colorInput.value; });
        bar.append(colorInput);
        const widthInput = document.createElement('input');
        widthInput.type = 'range';
        widthInput.min = '1';
        widthInput.max = '24';
        widthInput.value = String(item.strokeWidth || 3);
        widthInput.title = '画笔粗细';
        widthInput.addEventListener('input', () => { item.strokeWidth = Number(widthInput.value); });
        bar.append(widthInput);
        card.append(bar);
        const surface = document.createElementNS(SVG_NS, 'svg');
        surface.classList.add('jib-draw-surface');
        if (item.tool === 'pen' || item.tool === 'eraser') surface.classList.add('is-drawing');
        surface.setAttribute('viewBox', '0 0 400 300');
        surface.setAttribute('preserveAspectRatio', 'none');
        (item.strokes || []).forEach(stroke => {
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('d', strokePathD(stroke.points));
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', stroke.color);
          path.setAttribute('stroke-width', stroke.width);
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          surface.append(path);
        });
        card.append(surface);
      } else if (item.type === 'timeline') {
        const head = document.createElement('div');
        head.className = 'jib-article-head';
        const title = document.createElement('div');
        title.className = 'jib-article-title';
        title.textContent = item.title || '时间轴';
        if (editable) {
          title.contentEditable = 'true';
          title.addEventListener('focus', txBegin);
          title.addEventListener('blur', txCommit);
          title.addEventListener('input', () => { item.title = title.innerText; notifyChange(); });
        }
        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'jib-website-btn';
        editBtn.textContent = '事件';
        editBtn.title = '编辑时间轴事件';
        editBtn.addEventListener('click', event => { event.stopPropagation(); showTimelineEditor(item); });
        head.append(title, editBtn);
        card.append(head);
        const body = document.createElement('div');
        body.className = 'jib-timeline';
        const line = document.createElement('div');
        line.className = 'jib-timeline-line';
        const events = [...(item.events || [])].sort((a, b) => (parseDateValue(a.date) || 0) - (parseDateValue(b.date) || 0));
        const times = events.map(e => parseDateValue(e.date));
        const valid = times.filter(t => Number.isFinite(t));
        const min = valid.length ? Math.min(...valid) : 0;
        const max = valid.length ? Math.max(...valid) : 0;
        const span = (max - min) || 1;
        events.forEach((ev, i) => {
          const t = parseDateValue(ev.date);
          let pos = 50;
          if (valid.length > 1 && Number.isFinite(t)) pos = (t - min) / span * 100;
          else if (events.length > 1) pos = i / (events.length - 1) * 100;
          const node = document.createElement('div');
          node.className = 'jib-timeline-event';
          node.style.left = `${pos}%`;
          const dot = document.createElement('span');
          dot.className = 'jib-timeline-dot';
          dot.style.backgroundColor = ev.color || '#3b82f6';
          const label = document.createElement('span');
          label.className = 'jib-timeline-label';
          label.textContent = ev.title || '';
          const date = document.createElement('span');
          date.className = 'jib-timeline-date';
          date.textContent = ev.date || '';
          node.append(dot, label, date);
          line.append(node);
        });
        body.append(line);
        card.append(body);
      } else if (item.type === 'flow') {
        card.classList.add('jib-flow');
        const shape = document.createElement('div');
        shape.className = `jib-flow-shape jib-flow-${item.shape || 'step'}`;
        shape.style.backgroundColor = item.color || '#ffffff';
        const text = document.createElement('div');
        text.className = 'jib-flow-text';
        text.textContent = item.text || '';
        text.dataset.placeholder = '输入步骤…';
        if (editable) {
          text.contentEditable = 'true';
          text.setAttribute('role', 'textbox');
          text.addEventListener('focus', txBegin);
          text.addEventListener('blur', txCommit);
          text.addEventListener('input', () => { item.text = text.innerText; notifyChange(); });
        }
        shape.append(text);
        card.append(shape);
      } else if (item.type === 'group') {
        card.classList.add('jib-group');
        const head = document.createElement('div');
        head.className = 'jib-group-head';
        const title = document.createElement('div');
        title.className = 'jib-group-title';
        title.textContent = item.title || '分组';
        if (editable) {
          title.contentEditable = 'true';
          title.addEventListener('focus', txBegin);
          title.addEventListener('blur', txCommit);
          title.addEventListener('input', () => { item.title = title.innerText; notifyChange(); });
        }
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'jib-small-button';
        toggle.textContent = item.collapsed ? '＋' : '－';
        toggle.title = item.collapsed ? '展开分组' : '折叠分组';
        toggle.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.collapsed = !item.collapsed;
          renderAll();
          notifyChange();
          txCommit();
        });
        head.append(title, toggle);
        card.append(head);
        if (item.collapsed) {
          card.style.height = '44px';
          card.style.minHeight = '44px';
        }
      } else if (item.type === 'audio') {
        const src = safeUrl(item.url);
        const head = document.createElement('div');
        head.className = 'jib-audio-head';
        const name = document.createElement('strong');
        name.className = 'jib-file-name';
        name.textContent = item.title || (src ? src.split('/').pop().split('?')[0] : '') || '音频';
        head.append(name);
        card.append(head);
        if (src) {
          const audio = document.createElement('audio');
          audio.className = 'jib-audio';
          audio.src = src;
          audio.controls = true;
          audio.preload = 'metadata';
          card.append(audio);
        } else {
          const empty = document.createElement('div');
          empty.className = 'jib-note-body';
          empty.textContent = '音频地址不可用';
          card.append(empty);
        }
      } else if (item.type === 'article') {
        const head = document.createElement('div');
        head.className = 'jib-article-head';
        const title = document.createElement('div');
        title.className = 'jib-article-title';
        title.textContent = item.title || '文章';
        if (editable) {
          title.contentEditable = 'true';
          title.addEventListener('focus', txBegin);
          title.addEventListener('blur', txCommit);
          title.addEventListener('input', () => { item.title = title.innerText; notifyChange(); });
        }
        const count = document.createElement('span');
        count.className = 'jib-article-count';
        const updateCount = () => { count.textContent = `${(item.body || '').replace(/\s+/g, '').length} 字`; };
        head.append(title, count);
        card.append(head);
        updateCount();
        const body = document.createElement('div');
        body.className = `jib-article-body${item.collapsed ? ' is-collapsed' : ''}`;
        body.textContent = item.body || '';
        body.dataset.placeholder = '开始写作…';
        if (editable) {
          body.contentEditable = 'true';
          body.setAttribute('role', 'textbox');
          body.addEventListener('focus', txBegin);
          body.addEventListener('blur', txCommit);
          body.addEventListener('input', () => { item.body = body.innerText; updateCount(); syncCardHeight(item); notifyChange(); });
        }
        card.append(body);
        const toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'jib-add-task';
        toggle.textContent = item.collapsed ? '展开阅读' : '收起';
        toggle.addEventListener('click', event => {
          event.stopPropagation();
          txBegin();
          item.collapsed = !item.collapsed;
          renderAll();
          notifyChange();
          txCommit();
        });
        card.append(toggle);
      } else if (item.type === 'reference') {
        const target = getItem(item.targetId);
        const body = document.createElement('div');
        body.className = 'jib-reference';
        const arrow = document.createElement('span');
        arrow.className = 'jib-reference-arrow';
        arrow.textContent = '→';
        const text = document.createElement('span');
        text.className = 'jib-reference-text';
        text.textContent = target ? (target.text || target.title || cardLabel(target.type)) : '引用目标不存在';
        body.append(arrow, text);
        card.append(body);
      } else if (item.type === 'sticker') {
        const sticker = document.createElement('div');
        sticker.className = 'jib-sticker';
        const art = document.createElement('div');
        art.className = 'jib-sticker-art';
        const transform = normalizeStickerTransform(item);
        art.style.transform = `rotate(${transform.rotation}deg) scale(${transform.scale})`;
        const asset = getStickerAsset(item.assetId);
        if (asset) {
          const image = document.createElement('img');
          image.className = 'jib-sticker-image';
          image.src = stickerAssetUrl(asset.id);
          image.alt = asset.name;
          image.draggable = false;
          art.append(image);
        } else {
          const emoji = document.createElement('span');
          emoji.className = 'jib-sticker-icon';
          emoji.textContent = item.emoji || '✨';
          art.append(emoji);
        }
        sticker.append(art);
        if (item.text) {
          const text = document.createElement('span');
          text.className = 'jib-sticker-text';
          text.textContent = item.text;
          sticker.append(text);
        }
        card.append(sticker);
      }

      if (item.locked) {
        const lock = document.createElement('span');
        lock.className = 'jib-card-lock';
        lock.textContent = '🔒';
        card.append(lock);
      }
      card.style.zIndex = String(Math.round(item.z || 0));
      if (item.type === 'group') groupsLayer.append(card); else cardsLayer.append(card);
      card.classList.toggle('is-selected', isSelected(item.id));
      return card;
    };

    const renderConnections = () => {
      connectorLayer.replaceChildren();
      const itemsById = new Map(board.items.map(item => [item.id, item]));
      const bounds = board.items.reduce((acc, item) => ({
        minX: Math.min(acc.minX, item.x),
        minY: Math.min(acc.minY, item.y),
        maxX: Math.max(acc.maxX, item.x + item.width),
        maxY: Math.max(acc.maxY, item.y + item.height)
      }), { minX: 0, minY: 0, maxX: 1, maxY: 1 });
      const padding = 90;
      const left = bounds.minX - padding;
      const top = bounds.minY - padding;
      const width = Math.max(1, bounds.maxX - bounds.minX + padding * 2);
      const height = Math.max(1, bounds.maxY - bounds.minY + padding * 2);
      connectorLayer.style.left = `${left}px`;
      connectorLayer.style.top = `${top}px`;
      connectorLayer.style.width = `${width}px`;
      connectorLayer.style.height = `${height}px`;
      connectorLayer.setAttribute('viewBox', `0 0 ${width} ${height}`);

      const defs = document.createElementNS(SVG_NS, 'defs');
      const marker = document.createElementNS(SVG_NS, 'marker');
      marker.setAttribute('id', markerId);
      marker.setAttribute('viewBox', '0 0 10 10');
      marker.setAttribute('refX', '8');
      marker.setAttribute('refY', '5');
      marker.setAttribute('markerWidth', '7');
      marker.setAttribute('markerHeight', '7');
      marker.setAttribute('orient', 'auto-start-reverse');
      const arrow = document.createElementNS(SVG_NS, 'path');
      arrow.setAttribute('d', 'M 0 0 L 10 5 L 0 10 z');
      arrow.style.fill = 'var(--jib-connection-color, #718096)';
      marker.append(arrow);
      defs.append(marker);
      connectorLayer.append(defs);

      board.connections.forEach(connection => {
        const from = itemsById.get(connection.from);
        const to = itemsById.get(connection.to);
        if (!from || !to) return;
        const fromCx = from.x + from.width / 2;
        const fromCy = from.y + from.height / 2;
        const toCx = to.x + to.width / 2;
        const toCy = to.y + to.height / 2;
        const horizontal = Math.abs(toCx - fromCx) >= Math.abs(toCy - fromCy);
        let start;
        let end;
        let bend;
        if (horizontal) {
          const direction = toCx >= fromCx ? 1 : -1;
          start = { x: from.x + (direction > 0 ? from.width : 0), y: fromCy };
          end = { x: to.x + (direction > 0 ? 0 : to.width), y: toCy };
          bend = Math.max(36, Math.abs(end.x - start.x) * .42);
          start.cx = start.x + direction * bend;
          end.cx = end.x - direction * bend;
          start.cy = start.y;
          end.cy = end.y;
        } else {
          const direction = toCy >= fromCy ? 1 : -1;
          start = { x: fromCx, y: from.y + (direction > 0 ? from.height : 0) };
          end = { x: toCx, y: to.y + (direction > 0 ? 0 : to.height) };
          bend = Math.max(36, Math.abs(end.y - start.y) * .42);
          start.cx = start.x;
          end.cx = end.x;
          start.cy = start.y + direction * bend;
          end.cy = end.y - direction * bend;
        }
        let d;
        const style = connection.style || 'bezier';
        if (style === 'straight') {
          d = `M ${start.x - left} ${start.y - top} L ${end.x - left} ${end.y - top}`;
        } else if (style === 'polyline') {
          const midX = (start.x + end.x) / 2 - left;
          d = `M ${start.x - left} ${start.y - top} L ${midX} ${start.y - top} L ${midX} ${end.y - top} L ${end.x - left} ${end.y - top}`;
        } else {
          d = `M ${start.x - left} ${start.y - top} C ${start.cx - left} ${start.cy - top}, ${end.cx - left} ${end.cy - top}, ${end.x - left} ${end.y - top}`;
        }
        const path = document.createElementNS(SVG_NS, 'path');
        path.classList.add('jib-connection');
        path.dataset.id = connection.id;
        path.setAttribute('d', d);
        if (connection.color) path.style.stroke = connection.color;
        path.style.strokeWidth = String(connection.width || 2.5);
        if (connection.dash) path.setAttribute('stroke-dasharray', '8 6');
        const arrow = connection.arrow || 'end';
        if (arrow !== 'none') {
          const marker = `url(#${markerId})`;
          path.setAttribute('marker-end', marker);
          if (arrow === 'both') path.setAttribute('marker-start', marker);
        }
        path.style.cursor = 'pointer';
        path.addEventListener('click', () => { if (editable) showConnectionEditor(connection); });
        connectorLayer.append(path);
        if (connection.label) {
          const label = document.createElementNS(SVG_NS, 'text');
          label.setAttribute('x', String((start.x + end.x) / 2 - left));
          label.setAttribute('y', String((start.y + end.y) / 2 - top - 7));
          label.setAttribute('text-anchor', 'middle');
          label.setAttribute('fill', getCardTextColors(canvasBackground).muted);
          label.setAttribute('font-size', '11');
          label.textContent = connection.label;
          connectorLayer.append(label);
        }
      });
    };

    function renderAll() {
      cardElements.clear();
      cardsLayer.replaceChildren();
      groupsLayer.replaceChildren();
      board.items.filter(item => !item.hidden).forEach(renderCard);
      board.items.filter(item => !item.hidden).forEach(syncCardHeight);
      renderConnections();
      refreshSelectionUI();
    }

    function addTask(item, index, card) {
      txBegin();
      item.tasks.splice(index, 0, { text: '', done: false });
      renderAll();
      const newCard = cardElements.get(item.id);
      const inputs = newCard?.querySelectorAll('.jib-todo-row input[type="text"]');
      inputs?.[index]?.focus();
      notifyChange();
      txCommit();
    }

    function removeItem(id) {
      txBegin();
      board.items = board.items.filter(item => item.id !== id);
      board.connections = board.connections.filter(connection => connection.from !== id && connection.to !== id);
      if (selectedIds.has(id)) selectedIds.delete(id);
      renderAll();
      refreshSelectionUI();
      notifyChange();
      txCommit();
    }

    function fitAll(readable = false) {
      const rect = getRect();
      if (!rect.width || !rect.height) return;
      if (!board.items.length) {
        scale = 1;
        panX = 0;
        panY = 0;
      } else {
        const bounds = board.items.reduce((acc, item) => ({
          minX: Math.min(acc.minX, item.x),
          minY: Math.min(acc.minY, item.y),
          maxX: Math.max(acc.maxX, item.x + item.width),
          maxY: Math.max(acc.maxY, item.y + item.height)
        }), { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
        const contentWidth = Math.max(1, bounds.maxX - bounds.minX);
        const contentHeight = Math.max(1, bounds.maxY - bounds.minY);
        const availableHeight = rect.height - (editable ? 130 : 36);
        const fittedScale = Math.min((rect.width - 80) / contentWidth, availableHeight / contentHeight);
        scale = Math.min(1.15, Math.max(readable ? .68 : .22, fittedScale));
        panX = -((bounds.minX + bounds.maxX) / 2) * scale;
        panY = -((bounds.minY + bounds.maxY) / 2) * scale;
      }
      hasFitted = true;
      updateWorld();
    }

    function zoomAt(nextScale, clientX, clientY) {
      const rect = getRect();
      const localX = clientX - rect.left - rect.width / 2;
      const localY = clientY - rect.top - rect.height / 2;
      const pointX = (localX - panX) / scale;
      const pointY = (localY - panY) / scale;
      scale = Math.min(4, Math.max(.1, nextScale));
      panX = localX - pointX * scale;
      panY = localY - pointY * scale;
      updateWorld();
      if (zoomLevel) zoomLevel.textContent = `${Math.round(scale * 100)}%`;
    }

    function addCard(type, extra = {}, position = null) {
      const sizes = {
        note: [220, 150], todo: [240, 185], link: [440, 360], image: [240, 190],
        gallery: [300, 220], file: [260, 140], video: [280, 200], sticker: [150, 140], reference: [220, 110],
        audio: [280, 110], article: [320, 230], group: [360, 260], chart: [340, 260], table: [340, 220], drawing: [320, 260], timeline: [380, 190], flow: [210, 110]
      };
      const [width, height] = sizes[type] || [220, 145];
      const center = position || worldPointAt(getRect().left + getRect().width / 2, getRect().top + getRect().height / 2);
      const offset = position ? 0 : (board.items.length % 7) * 24;
      const item = {
        id: uid(), type, x: center.x - width / 2 + offset, y: center.y - height / 2 + offset,
        width, height, color: PALETTE[board.items.length % PALETTE.length], ...extra
      };
      if (type === 'note') item.text ??= '写下你的想法';
      if (type === 'todo') { item.text ??= '待办事项'; item.tasks ??= [{ text: '新任务', done: false }]; }
      if (type === 'sticker') { item.emoji ??= '✨'; item.text ??= '灵感来了'; }
      if (type === 'gallery') { item.images ??= []; item.text ??= '图库'; }
      if (type === 'link') { item.previewMode ??= 'info'; item.previewStatus ??= 'idle'; }
      if (type === 'audio') item.title ??= '';
      if (type === 'article') { item.title ??= '文章'; item.body ??= ''; item.collapsed ??= false; }
      if (type === 'group') { item.title ??= '分组'; item.collapsed ??= false; item.color = '#eef2f6'; }
      if (type === 'chart') { item.title ??= '图表'; item.chartType ??= 'bar'; item.data ??= [{ label: '甲', value: 30, color: '' }, { label: '乙', value: 50, color: '' }, { label: '丙', value: 20, color: '' }]; }
      if (type === 'table') { item.title ??= '表格'; item.rows ??= [[{ text: '', color: '' }, { text: '', color: '' }], [{ text: '', color: '' }, { text: '', color: '' }]]; }
      if (type === 'drawing') { item.strokes ??= []; item.strokeColor ??= '#111827'; item.strokeWidth ??= 3; }
      if (type === 'timeline') { item.title ??= '时间轴'; item.events ??= [{ title: '开始', date: '2026-01-01', color: '', description: '' }, { title: '里程碑', date: '2026-06-01', color: '', description: '' }]; }
      if (type === 'flow') { item.text ??= '步骤'; item.shape ??= 'step'; }
      txBegin();
      board.items.push(item);
      renderAll();
      selectOnly(item.id);
      notifyChange();
      txCommit();
    }

    function openDialog(titleText, buildContent) {
      const overlay = document.createElement('div');
      overlay.className = 'jib-dialog-backdrop';
      const dialog = document.createElement('section');
      dialog.className = 'jib-dialog';
      const header = document.createElement('header');
      header.className = 'jib-dialog-header';
      const heading = document.createElement('h2');
      heading.textContent = titleText;
      const close = document.createElement('button');
      close.type = 'button';
      close.className = 'jib-dialog-close';
      close.textContent = '×';
      close.setAttribute('aria-label', '关闭');
      close.addEventListener('click', () => overlay.remove());
      header.append(heading, close);
      dialog.append(header, buildContent(overlay));
      overlay.append(dialog);
      overlay.addEventListener('click', event => {
        if (event.target === overlay) overlay.remove();
      });
      shell.append(overlay);
      close.focus();
    }

    function showTemplates() {
      openDialog(editable ? '选择一个起点' : '模板预览', overlay => {
        const content = document.createElement('div');
        const grid = document.createElement('div');
        grid.className = 'jib-template-grid';
        templates.forEach(template => {
          const card = document.createElement('button');
          card.type = 'button';
          card.className = 'jib-template-card';
          const name = document.createElement('strong');
          name.textContent = template.name;
          const description = document.createElement('span');
          description.textContent = template.description;
          card.append(name, description);
          card.addEventListener('click', () => {
            const next = template.make(options.title || '我的事业走向');
            if (!editable) {
              board = normalizeData(next);
              templatePreviewActive = true;
              selectedIds = new Set();
              applyCanvasBackground(board.background);
              applyGrid(board.grid);
              renderAll();
              fitAll(true);
              const restoreButton = toolbar.querySelector('[data-action="restore"]');
              if (restoreButton) restoreButton.disabled = false;
              overlay.remove();
              return;
            }
            const shift = board.items.length ? worldPointAt(getRect().left + getRect().width / 2, getRect().top + getRect().height / 2) : { x: 0, y: 0 };
            const ids = new Map();
            next.items.forEach(item => {
              const oldId = item.id;
              item.id = uid();
              item.x += shift.x;
              item.y += shift.y;
              ids.set(oldId, item.id);
            });
            next.connections.forEach(connection => {
              connection.id = uid();
              connection.from = ids.get(connection.from);
              connection.to = ids.get(connection.to);
            });
            txBegin();
            board.items.push(...next.items);
            board.connections.push(...next.connections);
            selectMany([...ids.values()]);
            renderAll();
            fitAll(true);
            notifyChange();
            txCommit();
            overlay.remove();
          });
          grid.append(card);
        });
        content.append(grid);
        if (!editable) {
          const hint = document.createElement('p');
          hint.className = 'jib-background-hint';
          hint.textContent = '选择模板仅临时预览；点击“原图”或刷新页面即可恢复文章画布。';
          content.append(hint);
        }
        return content;
      });
    }

    function restoreArticleCanvas() {
      if (editable || !templatePreviewActive) return;
      board = clone(originalBoard);
      templatePreviewActive = false;
      selectedIds = new Set();
      applyCanvasBackground(board.background);
      applyGrid(board.grid);
      renderAll();
      fitAll(true);
      const restoreButton = toolbar.querySelector('[data-action="restore"]');
      if (restoreButton) restoreButton.disabled = true;
    }

    function showMediaLibrary() {
      setStatus('正在读取图片库…');
      fetch('/api/media/library')
        .then(async response => {
          const result = await response.json();
          if (!response.ok || !result.ok) throw new Error(result.error || `图片库读取失败（HTTP ${response.status}）`);
          return result.images || [];
        })
        .then(images => {
          openDialog('从图片库添加', overlay => {
            const grid = document.createElement('div');
            grid.className = 'jib-media-grid';
            images.forEach(image => {
              const src = safeUrl(image.url);
              if (!src) return;
              const card = document.createElement('button');
              card.type = 'button';
              card.className = 'jib-media-card';
              const preview = document.createElement('img');
              preview.src = src;
              preview.alt = image.name || '图片';
              preview.loading = 'lazy';
              const name = document.createElement('span');
              name.textContent = image.name || src;
              card.append(preview, name);
              card.addEventListener('click', () => {
                addCard('image', { url: src, caption: image.name || '' });
                overlay.remove();
              });
              grid.append(card);
            });
            if (!grid.childElementCount) {
              const empty = document.createElement('p');
              empty.className = 'jib-link-description';
              empty.textContent = '图片库目前没有可用图片';
              grid.append(empty);
            }
            return grid;
          });
          setStatus('图片库已加载');
        })
        .catch(error => {
          setStatus(`图片库读取失败：${error.message}`);
          console.error('Infinite board media library failed:', error);
        });
    }

    function showGalleryPicker(item) {
      setStatus('正在读取图片库…');
      fetch('/api/media/library')
        .then(async response => {
          const result = await response.json();
          if (!response.ok || !result.ok) throw new Error(result.error || `图片库读取失败（HTTP ${response.status}）`);
          return result.images || [];
        })
        .then(images => {
          openDialog('为图库添加图片', overlay => {
            const grid = document.createElement('div');
            grid.className = 'jib-media-grid';
            images.forEach(image => {
              const src = safeUrl(image.url);
              if (!src) return;
              const card = document.createElement('button');
              card.type = 'button';
              card.className = 'jib-media-card';
              const preview = document.createElement('img');
              preview.src = src;
              preview.alt = image.name || '图片';
              preview.loading = 'lazy';
              const name = document.createElement('span');
              name.textContent = image.name || src;
              card.append(preview, name);
              card.addEventListener('click', () => {
                item.images.push({ url: src, caption: image.name || '' });
                renderAll();
                notifyChange();
                overlay.remove();
              });
              grid.append(card);
            });
            if (!grid.childElementCount) {
              const empty = document.createElement('p');
              empty.className = 'jib-link-description';
              empty.textContent = '图片库目前没有可用图片';
              grid.append(empty);
            }
            return grid;
          });
          setStatus('图片库已加载');
        })
        .catch(error => {
          setStatus(`图片库读取失败：${error.message}`);
          console.error('Infinite board gallery picker failed:', error);
        });
    }

    function showLinkEditor(item = null) {
      openDialog(item ? '编辑网站链接' : '添加网站链接', overlay => {
        const form = document.createElement('form');
        form.className = 'jib-dialog-form';
        const field = (labelText, value, placeholder, multiline = false) => {
          const label = document.createElement('label');
          const caption = document.createElement('span');
          caption.textContent = labelText;
          const input = document.createElement(multiline ? 'textarea' : 'input');
          if (!multiline) input.type = 'text';
          input.value = value || '';
          input.placeholder = placeholder;
          label.append(caption, input);
          form.append(label);
          return input;
        };
        const url = field('网址', item?.url, 'https://… 或直接输入域名，如 bilibili.com');
        const title = field('标题', item?.title, '留空则自动读取网站信息');
        const description = field('简介', item?.description, '留空则自动读取（可选）', true);
        const status = document.createElement('p');
        status.className = 'jib-background-hint';
        status.textContent = '输入网址后会自动读取网站标题、图标和封面。没写 http/https 时会自动补 https://，不会拼上本站域名。';
        form.append(status);
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'jib-dialog-submit';
        submit.textContent = item ? '保存链接' : '添加到画布';
        form.append(submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          const href = normalizeExternalUrl(url.value);
          if (!href) {
            url.setCustomValidity('请输入有效网址');
            url.reportValidity();
            return;
          }
          url.setCustomValidity('');
          const applyMeta = meta => {
            const host = meta?.host || (() => { try { return new URL(href).hostname; } catch { return ''; } })();
            return {
              url: href,
              host,
              title: title.value.trim() || meta?.title || href,
              description: description.value.trim() || meta?.description || '',
              favicon: meta?.favicon || '',
              previewImage: meta?.image || '',
              previewMode: 'embed',
              previewStatus: 'idle'
            };
          };
          const finish = meta => {
            if (item) {
              txBegin();
              Object.assign(item, applyMeta(meta));
              renderAll();
              notifyChange();
              txCommit();
            } else {
              addCard('link', applyMeta(meta));
            }
            overlay.remove();
          };
          submit.disabled = true;
          submit.textContent = '正在读取网站信息…';
          fetch('/api/assist?do=linkmeta&url=' + encodeURIComponent(href))
            .then(async response => {
              const data = await response.json();
              if (!data || data.ok !== true) throw new Error(data?.error || '读取失败');
              return data;
            })
            .then(finish)
            .catch(() => finish(null));
        });
        return form;
      });
    }

    function showConnectionEditor(connection) {
      openDialog('连接线', overlay => {
        const form = document.createElement('form');
        form.className = 'jib-dialog-form';

        const field = (labelText, build) => {
          const label = document.createElement('label');
          const caption = document.createElement('span');
          caption.textContent = labelText;
          label.append(caption, build());
          form.append(label);
        };

        let labelInput;
        field('标签文字', () => {
          labelInput = document.createElement('input');
          labelInput.type = 'text';
          labelInput.value = connection.label || '';
          return labelInput;
        });

        let styleSelect;
        field('线型', () => {
          styleSelect = document.createElement('select');
          [['bezier', '曲线'], ['straight', '直线'], ['polyline', '折线']].forEach(([value, text]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = text;
            option.selected = (connection.style || 'bezier') === value;
            styleSelect.append(option);
          });
          return styleSelect;
        });

        let arrowSelect;
        field('箭头', () => {
          arrowSelect = document.createElement('select');
          [['end', '单向箭头'], ['both', '双向箭头'], ['none', '无箭头']].forEach(([value, text]) => {
            const option = document.createElement('option');
            option.value = value;
            option.textContent = text;
            option.selected = (connection.arrow || 'end') === value;
            arrowSelect.append(option);
          });
          return arrowSelect;
        });

        let colorInput;
        field('颜色', () => {
          colorInput = document.createElement('input');
          colorInput.type = 'color';
          colorInput.value = connection.color || '#718096';
          return colorInput;
        });

        let widthInput;
        const widthField = document.createElement('label');
        const widthCap = document.createElement('span');
        widthCap.textContent = `线宽：${connection.width || 2.5}px`;
        widthInput = document.createElement('input');
        widthInput.type = 'range';
        widthInput.min = '1';
        widthInput.max = '8';
        widthInput.step = '0.5';
        widthInput.value = String(connection.width || 2.5);
        widthInput.addEventListener('input', () => { widthCap.textContent = `线宽：${widthInput.value}px`; });
        widthField.append(widthCap, widthInput);
        form.append(widthField);

        let dashInput;
        field('虚线', () => {
          const wrap = document.createElement('span');
          wrap.style.display = 'inline-flex';
          wrap.style.alignItems = 'center';
          wrap.style.gap = '8px';
          dashInput = document.createElement('input');
          dashInput.type = 'checkbox';
          dashInput.checked = connection.dash === true;
          wrap.append(dashInput);
          return wrap;
        });

        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'jib-dialog-submit';
        submit.textContent = '保存';
        form.append(submit);

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'jib-dialog-submit jib-dialog-danger';
        remove.textContent = '删除连接线';
        remove.addEventListener('click', () => {
          txBegin();
          board.connections = board.connections.filter(c => c.id !== connection.id);
          renderConnections();
          notifyChange();
          txCommit();
          overlay.remove();
        });
        form.append(remove);

        form.addEventListener('submit', event => {
          event.preventDefault();
          txBegin();
          connection.label = labelInput.value.trim();
          connection.style = styleSelect.value;
          connection.arrow = arrowSelect.value;
          connection.color = colorInput.value;
          connection.width = Number(widthInput.value);
          connection.dash = dashInput.checked;
          renderConnections();
          notifyChange();
          txCommit();
          overlay.remove();
        });
        return form;
      });
    }

    function refreshLinkMeta(item) {
      if (!item?.url) return;
      setStatus('正在刷新网站信息…');
      txBegin();
      fetch('/api/assist?do=linkmeta&url=' + encodeURIComponent(item.url))
        .then(async response => {
          const data = await response.json();
          if (!data || data.ok !== true) throw new Error(data?.error || '读取失败');
          item.host = data.host || item.host;
          item.title = item.title || data.title;
          if (data.title) item.title = data.title;
          item.description = data.description || item.description;
          item.favicon = data.favicon || item.favicon;
          item.previewImage = data.image || item.previewImage;
          item.fetchedAt = data.fetchedAt || '';
          renderAll();
          notifyChange();
          txCommit();
          setStatus('网站信息已刷新');
        })
        .catch(error => {
          txAbort();
          setStatus(`刷新失败：${error.message}`);
          console.error('Infinite board link meta refresh failed:', error);
        });
    }

    function showChartEditor(item) {
      openDialog('图表数据', overlay => {
        const form = document.createElement('form');
        form.className = 'jib-dialog-form';
        const refresh = () => renderAll();
        const titleLabel = document.createElement('label');
        const titleCap = document.createElement('span');
        titleCap.textContent = '标题';
        const titleInput = document.createElement('input');
        titleInput.type = 'text';
        titleInput.value = item.title || '';
        titleInput.addEventListener('input', () => { item.title = titleInput.value; refresh(); });
        titleLabel.append(titleCap, titleInput);
        form.append(titleLabel);
        const typeLabel = document.createElement('label');
        const typeCap = document.createElement('span');
        typeCap.textContent = '类型';
        const typeSelect = document.createElement('select');
        [['bar', '柱状图'], ['pie', '饼图'], ['line', '折线图']].forEach(([value, text]) => {
          const option = document.createElement('option');
          option.value = value; option.textContent = text; option.selected = item.chartType === value;
          typeSelect.append(option);
        });
        typeSelect.addEventListener('change', () => { item.chartType = typeSelect.value; refresh(); });
        typeLabel.append(typeCap, typeSelect);
        form.append(typeLabel);
        const rowsWrap = document.createElement('div');
        rowsWrap.className = 'jib-chart-rows';
        const updatePcts = () => {
          const total = (item.data || []).reduce((sum, d) => sum + Math.max(0, Number(d.value) || 0), 0);
          rowsWrap.querySelectorAll('.jib-chart-row').forEach((lineEl, i) => {
            const row = item.data[i];
            const pctEl = lineEl.querySelector('.jib-chart-pct');
            if (row && pctEl) pctEl.textContent = total ? `${Math.round(Math.max(0, Number(row.value) || 0) / total * 100)}%` : '0%';
          });
        };
        const renderRows = () => {
          rowsWrap.replaceChildren();
          (item.data || []).forEach((row, index) => {
            const line = document.createElement('div');
            line.className = 'jib-chart-row jib-chart-row-chart';
            const labelInput = document.createElement('input');
            labelInput.type = 'text';
            labelInput.placeholder = '名称';
            labelInput.value = row.label || '';
            labelInput.addEventListener('input', () => { row.label = labelInput.value; refresh(); });
            const valueInput = document.createElement('input');
            valueInput.type = 'number';
            valueInput.placeholder = '数量';
            valueInput.value = row.value;
            valueInput.addEventListener('input', () => { row.value = Number(valueInput.value) || 0; updatePcts(); refresh(); });
            const pctLabel = document.createElement('span');
            pctLabel.className = 'jib-chart-pct';
            const colorInput = document.createElement('input');
            colorInput.type = 'color';
            colorInput.value = row.color || CHART_COLORS[index % CHART_COLORS.length];
            colorInput.addEventListener('input', () => { row.color = colorInput.value; refresh(); });
            const removeBtn = document.createElement('button');
            removeBtn.type = 'button';
            removeBtn.className = 'jib-small-button';
            removeBtn.textContent = '×';
            removeBtn.title = '删除这组数据';
            removeBtn.addEventListener('click', () => { item.data.splice(index, 1); renderRows(); updatePcts(); refresh(); });
            line.append(labelInput, valueInput, pctLabel, colorInput, removeBtn);
            rowsWrap.append(line);
          });
          updatePcts();
        };
        renderRows();
        form.append(rowsWrap);
        const addRow = document.createElement('button');
        addRow.type = 'button';
        addRow.className = 'jib-add-task';
        addRow.textContent = '+ 添加数据';
        addRow.addEventListener('click', () => { item.data.push({ label: `物体${(item.data.length || 0) + 1}`, value: 10, color: '' }); renderRows(); updatePcts(); refresh(); });
        form.append(addRow);
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'jib-dialog-submit';
        submit.textContent = '完成';
        form.append(submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          txBegin();
          item.title = titleInput.value.trim();
          item.chartType = typeSelect.value;
          renderAll();
          notifyChange();
          txCommit();
          overlay.remove();
        });
        return form;
      });
    }

    function showTimelineEditor(item) {
      openDialog('时间轴事件', overlay => {
        const form = document.createElement('form');
        form.className = 'jib-dialog-form';
        const titleLabel = document.createElement('label');
        const titleCap = document.createElement('span');
        titleCap.textContent = '标题';
        const titleInput = document.createElement('input');
        titleInput.type = 'text';
        titleInput.value = item.title || '';
        titleLabel.append(titleCap, titleInput);
        form.append(titleLabel);
        const wrap = document.createElement('div');
        wrap.className = 'jib-chart-rows';
        const renderRows = () => {
          wrap.replaceChildren();
          (item.events || []).forEach((ev, index) => {
            const line = document.createElement('div');
            line.className = 'jib-chart-row';
            const title = document.createElement('input');
            title.type = 'text'; title.placeholder = '事件'; title.value = ev.title || '';
            title.addEventListener('input', () => { ev.title = title.value; });
            const date = document.createElement('input');
            date.type = 'date'; date.value = ev.date || '';
            date.addEventListener('input', () => { ev.date = date.value; });
            const color = document.createElement('input');
            color.type = 'color'; color.value = ev.color || '#3b82f6';
            color.addEventListener('input', () => { ev.color = color.value; });
            const remove = document.createElement('button');
            remove.type = 'button'; remove.className = 'jib-small-button'; remove.textContent = '×';
            remove.addEventListener('click', () => { item.events.splice(index, 1); renderRows(); });
            line.append(title, date, color, remove);
            wrap.append(line);
          });
        };
        renderRows();
        form.append(wrap);
        const add = document.createElement('button');
        add.type = 'button'; add.className = 'jib-add-task'; add.textContent = '+ 添加事件';
        add.addEventListener('click', () => { item.events.push({ title: '事件', date: '2026-01-01', color: '', description: '' }); renderRows(); });
        form.append(add);
        const submit = document.createElement('button');
        submit.type = 'submit'; submit.className = 'jib-dialog-submit'; submit.textContent = '保存';
        form.append(submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          txBegin();
          item.title = titleInput.value.trim();
          renderAll();
          notifyChange();
          txCommit();
          overlay.remove();
        });
        return form;
      });
    }

    function showItemEditor() {
      const item = getItem(primaryId());
      if (!item) return;
      if (item.type === 'link') {
        showLinkEditor(item);
        return;
      }
      if (item.type === 'chart') {
        showChartEditor(item);
        return;
      }
      if (item.type === 'timeline') {
        showTimelineEditor(item);
        return;
      }
      openDialog('卡片属性', overlay => {
        const form = document.createElement('form');
        form.className = 'jib-dialog-form';
        const label = document.createElement('label');
        const caption = document.createElement('span');
        caption.textContent = item.type === 'sticker' ? '贴纸文字' : item.type === 'gallery' ? '图库标题' : item.type === 'reference' ? '引用备注' : '标题 / 说明';
        const text = document.createElement('textarea');
        text.value = item.type === 'image' ? item.caption || '' : ['video', 'file', 'audio', 'article', 'table'].includes(item.type) ? item.title || '' : item.text || '';
        text.placeholder = '写点内容…';
        label.append(caption, text);
        form.append(label);
        let cardRotateInput = null;
        if (item.type === 'note' || item.type === 'image') {
          const rotateLabel = document.createElement('label');
          const rotateCap = document.createElement('span');
          rotateCap.textContent = `旋转：${item.rotation || 0}°`;
          cardRotateInput = document.createElement('input');
          cardRotateInput.type = 'range';
          cardRotateInput.min = '0';
          cardRotateInput.max = '345';
          cardRotateInput.step = '15';
          cardRotateInput.value = String(item.rotation || 0);
          cardRotateInput.addEventListener('input', () => {
            rotateCap.textContent = `旋转：${cardRotateInput.value}°`;
            const el = cardElements.get(item.id);
            if (el) el.style.transform = Number(cardRotateInput.value) ? `rotate(${cardRotateInput.value}deg)` : '';
          });
          rotateLabel.append(rotateCap, cardRotateInput);
          form.append(rotateLabel);
        }
        let flowShapeSelect = null;
        if (item.type === 'flow') {
          const shapeLabel = document.createElement('label');
          const shapeCap = document.createElement('span');
          shapeCap.textContent = '形状';
          flowShapeSelect = document.createElement('select');
          [['start', '开始（圆角）'], ['end', '结束（圆角）'], ['step', '步骤（矩形）'], ['decision', '判断（菱形）'], ['input', '输入（平行四边形）'], ['output', '输出（平行四边形）']].forEach(([value, text]) => {
            const option = document.createElement('option');
            option.value = value; option.textContent = text; option.selected = item.shape === value;
            flowShapeSelect.append(option);
          });
          shapeLabel.append(shapeCap, flowShapeSelect);
          form.append(shapeLabel);
        }
        let emojiSelect = null;
        let scaleInput = null;
        let rotationInput = null;
        if (item.type === 'sticker') {
          if (!item.assetId) {
            const emojiLabel = document.createElement('label');
            const emojiCaption = document.createElement('span');
            emojiCaption.textContent = '贴纸图案';
            emojiSelect = document.createElement('select');
            EMOJIS.forEach(emoji => {
              const option = document.createElement('option');
              option.value = emoji;
              option.textContent = emoji;
              option.selected = emoji === item.emoji;
              emojiSelect.append(option);
            });
            emojiLabel.append(emojiCaption, emojiSelect);
            form.append(emojiLabel);
          }
          const transformLabel = (labelText, value, min, max, step) => {
            const wrapper = document.createElement('label');
            const caption = document.createElement('span');
            caption.textContent = `${labelText}：${labelText === '旋转' ? `${value}°` : `${value}×`}`;
            const input = document.createElement('input');
            input.type = 'range';
            input.min = String(min);
            input.max = String(max);
            input.step = String(step);
            input.value = String(value);
            input.addEventListener('input', () => {
              caption.textContent = `${labelText}：${input.value}${labelText === '旋转' ? '°' : '×'}`;
              const art = cardElements.get(item.id)?.querySelector('.jib-sticker-art');
              if (art) art.style.transform = `rotate(${rotationInput?.value || item.rotation || 0}deg) scale(${scaleInput?.value || item.scale || 1})`;
            });
            wrapper.append(caption, input);
            form.append(wrapper);
            return input;
          };
          const transform = normalizeStickerTransform(item);
          scaleInput = transformLabel('大小', transform.scale, 0.6, 1.8, 0.1);
          rotationInput = transformLabel('旋转', transform.rotation, 0, 345, 15);
        }
        const submit = document.createElement('button');
        submit.type = 'submit';
        submit.className = 'jib-dialog-submit';
        submit.textContent = '保存';
        form.append(submit);
        form.addEventListener('submit', event => {
          event.preventDefault();
          txBegin();
          if (item.type === 'image') item.caption = text.value.trim();
          else if (['video', 'file', 'audio', 'article', 'table'].includes(item.type)) item.title = text.value.trim();
          else item.text = text.value.trim();
          if (cardRotateInput) item.rotation = Number(cardRotateInput.value);
          if (flowShapeSelect) item.shape = flowShapeSelect.value;
          if (item.type === 'sticker') {
            if (emojiSelect) item.emoji = emojiSelect.value;
            item.scale = Number(scaleInput.value);
            item.rotation = Number(rotationInput.value);
          }
          renderAll();
          notifyChange();
          txCommit();
          overlay.remove();
        });
        return form;
      });
    }

    function showColorPicker() {
      const item = getItem(primaryId());
      if (!item) return;
      openDialog('卡片颜色', () => {
        const content = document.createElement('div');
        const grid = document.createElement('div');
        grid.className = 'jib-color-grid';
        CARD_COLOR_PALETTE.forEach(({ label, value }) => {
          const swatch = document.createElement('button');
          swatch.type = 'button';
          swatch.className = 'jib-color-option';
          swatch.setAttribute('aria-label', `${label} ${value}`);
          swatch.setAttribute('aria-pressed', String(item.color === value));
          const sample = document.createElement('span');
          sample.className = 'jib-color-sample';
          sample.style.backgroundColor = value;
          const name = document.createElement('span');
          name.textContent = label;
          swatch.append(sample, name);
          swatch.addEventListener('click', () => {
            txBegin();
            item.color = value;
            renderAll();
            notifyChange();
            txCommit();
            shell.querySelector('.jib-dialog-backdrop')?.remove();
          });
          grid.append(swatch);
        });
        const customLabel = document.createElement('label');
        customLabel.className = 'jib-custom-color';
        const customText = document.createElement('span');
        customText.textContent = '自定义颜色';
        const customInput = document.createElement('input');
        customInput.type = 'color';
        customInput.value = item.color;
        customInput.setAttribute('aria-label', '选择自定义卡片颜色');
        customInput.addEventListener('input', () => {
          item.color = customInput.value;
          applyCardColor(cardElements.get(item.id), item.color);
          notifyChange();
        });
        customLabel.append(customText, customInput);
        content.append(grid, customLabel);
        return content;
      });
    }

    function showGridPicker() {
      openDialog('网格样式', overlay => {
        const content = document.createElement('div');
        const styles = document.createElement('div');
        styles.className = 'jib-grid-style';
        [
          { value: 'dots', label: '点阵' },
          { value: 'grid', label: '方格' },
          { value: 'none', label: '纯色' }
        ].forEach(({ value, label }) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'jib-color-option';
          button.setAttribute('aria-pressed', String(board.grid.style === value));
          button.textContent = label;
          button.addEventListener('click', () => {
            board.grid = { ...board.grid, style: value };
            applyGrid(board.grid);
            renderConnections();
            if (editable) notifyChange();
            overlay.remove();
          });
          styles.append(button);
        });
        const sizeLabel = document.createElement('label');
        sizeLabel.className = 'jib-grid-size';
        const sizeText = document.createElement('span');
        sizeText.textContent = `网格大小：${board.grid.size}px`;
        const sizeInput = document.createElement('input');
        sizeInput.type = 'range';
        sizeInput.min = '12';
        sizeInput.max = '72';
        sizeInput.step = '4';
        sizeInput.value = String(board.grid.size);
        sizeInput.addEventListener('input', () => {
          sizeText.textContent = `网格大小：${sizeInput.value}px`;
          board.grid = { ...board.grid, size: Number(sizeInput.value) };
          applyGrid(board.grid);
        });
        sizeLabel.append(sizeText, sizeInput);
        content.append(styles, sizeLabel);
        return content;
      });
    }

    const toggleTheme = () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      board.theme = theme;
      applyTheme();
      renderConnections();
      if (editable) notifyChange();
      setStatus(theme === 'dark' ? '已切换深色主题' : '已切换浅色主题');
    };
    const downloadBlob = (blob, filename) => {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const exportJSON = () => {
      downloadBlob(new Blob([JSON.stringify(getData(), null, 2)], { type: 'application/json' }), '无限画布.json');
      setStatus('已导出 JSON');
    };
    const importJSON = () => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'application/json,.json';
      input.addEventListener('change', () => {
        const file = input.files?.[0];
        if (!file) return;
        file.text().then(text => {
          try {
            const next = normalizeData(JSON.parse(text));
            txBegin();
            board = next;
            selectedIds = new Set();
            canvasBackground = normalizeCanvasBackground(board.background);
            theme = board.theme === 'dark' ? 'dark' : 'light';
            applyCanvasBackground(canvasBackground);
            applyGrid(board.grid);
            renderAll();
            fitAll(true);
            notifyChange();
            txCommit();
            setStatus('已导入画布');
          } catch (error) {
            setStatus(`导入失败：${error.message}`);
          }
        });
      });
      input.click();
    };
    const exportPNG = () => {
      setStatus('正在导出 PNG…');
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
      script.onload = () => {
        window.html2canvas(viewport, {
          backgroundColor: theme === 'dark' ? '#1e293b' : canvasBackground,
          scale: Math.min(2, 2880 / Math.max(1, viewport.clientWidth))
        }).then(canvas => {
          canvas.toBlob(blob => {
            if (!blob) { setStatus('PNG 导出失败'); return; }
            downloadBlob(blob, '无限画布.png');
            setStatus('已导出 PNG（当前视图）');
          });
        }).catch(() => setStatus('PNG 导出失败，请重试'));
      };
      script.onerror = () => setStatus('PNG 导出组件加载失败（需联网）');
      document.head.append(script);
    };
    const crc32 = (() => {
      let table = null;
      const make = () => {
        table = new Uint32Array(256);
        for (let i = 0; i < 256; i++) {
          let c = i;
          for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
          table[i] = c >>> 0;
        }
      };
      return bytes => {
        if (!table) make();
        let crc = 0xffffffff;
        for (let i = 0; i < bytes.length; i++) crc = table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
        return (crc ^ 0xffffffff) >>> 0;
      };
    })();
    const makeZip = files => {
      const encoder = new TextEncoder();
      const parts = [];
      const central = [];
      let offset = 0;
      const push = bytes => { parts.push(bytes); offset += bytes.length; };
      files.forEach(file => {
        const nameBytes = encoder.encode(file.name);
        const dataBytes = encoder.encode(file.content);
        const crc = crc32(dataBytes);
        const localOffset = offset;
        const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
        const view = new DataView(local.buffer);
        view.setUint32(0, 0x04034b50, true);
        view.setUint16(4, 20, true);
        view.setUint16(8, 0, true);
        view.setUint32(14, crc, true);
        view.setUint32(18, dataBytes.length, true);
        view.setUint32(22, dataBytes.length, true);
        view.setUint16(26, nameBytes.length, true);
        local.set(nameBytes, 30);
        local.set(dataBytes, 30 + nameBytes.length);
        push(local);
        const cd = new Uint8Array(46 + nameBytes.length);
        const cv = new DataView(cd.buffer);
        cv.setUint32(0, 0x02014b50, true);
        cv.setUint16(4, 20, true);
        cv.setUint16(6, 20, true);
        cv.setUint32(16, crc, true);
        cv.setUint32(20, dataBytes.length, true);
        cv.setUint32(24, dataBytes.length, true);
        cv.setUint16(28, nameBytes.length, true);
        cv.setUint32(42, localOffset, true);
        cd.set(nameBytes, 46);
        central.push(cd);
      });
      const centralStart = offset;
      central.forEach(c => push(c));
      const centralSize = offset - centralStart;
      const eocd = new Uint8Array(22);
      const ev = new DataView(eocd.buffer);
      ev.setUint32(0, 0x06054b50, true);
      ev.setUint16(8, files.length, true);
      ev.setUint16(10, files.length, true);
      ev.setUint32(12, centralSize, true);
      ev.setUint32(16, centralStart, true);
      push(eocd);
      const total = parts.reduce((s, p) => s + p.length, 0);
      const out = new Uint8Array(total);
      let pos = 0;
      parts.forEach(p => { out.set(p, pos); pos += p.length; });
      return out;
    };
    const topicTitle = item => {
      const text = item.text || item.title || item.caption || '';
      const first = String(text).split('\n')[0];
      return first || cardLabel(item.type);
    };
    const exportXMind = () => {
      const groups = board.items.filter(i => i.type === 'group');
      const others = board.items.filter(i => i.type !== 'group');
      const ids = new Map(board.items.map((i, index) => [i.id, `t${index}`]));
      const buildTopic = item => ({ id: ids.get(item.id), class: 'topic', title: topicTitle(item) });
      const root = { id: 'root', class: 'topic', title: '无限画布', children: { attached: [] } };
      const grouped = new Set();
      groups.forEach(group => {
        const gTopic = { id: ids.get(group.id), class: 'topic', title: topicTitle(group), children: { attached: [] } };
        others.forEach(item => {
          const cx = item.x + item.width / 2;
          const cy = item.y + item.height / 2;
          if (cx >= group.x && cx <= group.x + group.width && cy >= group.y && cy <= group.y + group.height) {
            gTopic.children.attached.push(buildTopic(item));
            grouped.add(item.id);
          }
        });
        root.children.attached.push(gTopic);
      });
      others.filter(item => !grouped.has(item.id)).forEach(item => root.children.attached.push(buildTopic(item)));
      const content = [{ id: 'sheet1', class: 'sheet', title: '无限画布', rootTopic: root }];
      const metadata = { creator: { name: 'Jerry Site', version: '1.0.0' } };
      const manifest = { 'file-entries': { 'content.json': {}, 'metadata.json': {}, 'manifest.json': {} } };
      const zip = makeZip([
        { name: 'content.json', content: JSON.stringify(content) },
        { name: 'metadata.json', content: JSON.stringify(metadata) },
        { name: 'manifest.json', content: JSON.stringify(manifest) }
      ]);
      downloadBlob(new Blob([zip], { type: 'application/octet-stream' }), '无限画布.xmind');
      setStatus('已导出 XMind');
    };

    function showCanvasBackgroundPicker() {
      openDialog('画布背景', overlay => {
        const content = document.createElement('div');
        const grid = document.createElement('div');
        grid.className = 'jib-color-grid';
        CANVAS_BACKGROUND_PALETTE.forEach(({ label, value }) => {
          const option = document.createElement('button');
          option.type = 'button';
          option.className = 'jib-color-option';
          option.setAttribute('aria-label', `${label}画布背景`);
          option.setAttribute('aria-pressed', String(canvasBackground === value));
          const sample = document.createElement('span');
          sample.className = 'jib-color-sample';
          sample.style.backgroundColor = value;
          const name = document.createElement('span');
          name.textContent = label;
          option.append(sample, name);
          option.addEventListener('click', () => {
            applyCanvasBackground(value);
            renderConnections();
            if (editable) notifyChange();
            overlay.remove();
          });
          grid.append(option);
        });
        const hint = document.createElement('p');
        hint.className = 'jib-background-hint';
        hint.textContent = editable ? '选择画布底色后会随文章保存。' : '预览切换只影响当前页面，不会修改文章。';
        content.append(grid, hint);
        return content;
      });
    }

    function addStickerSelection(key, position = null) {
      const asset = getStickerAsset(key);
      if (asset) {
        addCard('sticker', { assetId: asset.id, scale: 1, rotation: 0, text: '' }, position);
        return;
      }
      const emojiIndex = Number(key.slice('emoji:'.length));
      const emoji = key.startsWith('emoji:') ? EMOJIS[emojiIndex] : '';
      if (!emoji) {
        setStatus('找不到这个贴纸素材');
        return;
      }
      addCard('sticker', { emoji, scale: 1, rotation: 0, text: '' }, position);
    }

    function showStickerLibrary() {
      openDialog('贴纸素材库', overlay => {
        const content = document.createElement('div');
        const categories = document.createElement('div');
        categories.className = 'jib-sticker-categories';
        const grid = document.createElement('div');
        grid.className = 'jib-sticker-grid';
        const entries = [
          ...STICKER_ASSETS.map(asset => ({ ...asset, key: asset.id, kind: 'asset' })),
          ...EMOJIS.map((emoji, index) => ({ key: `emoji:${index}`, name: emoji, category: '表情', emoji, kind: 'emoji' }))
        ];
        const categoryNames = ['全部', ...new Set(entries.map(entry => entry.category))];
        const renderEntries = category => {
          grid.replaceChildren();
          entries.filter(entry => category === '全部' || entry.category === category).forEach(entry => {
            const choice = document.createElement('button');
            choice.type = 'button';
            choice.className = 'jib-sticker-choice';
            choice.draggable = true;
            const preview = entry.kind === 'asset' ? document.createElement('img') : document.createElement('span');
            if (entry.kind === 'asset') {
              preview.src = stickerAssetUrl(entry.id);
              preview.alt = '';
              preview.draggable = false;
            } else {
              preview.textContent = entry.emoji;
            }
            preview.classList.add('jib-sticker-choice-art');
            const name = document.createElement('span');
            name.className = 'jib-sticker-choice-name';
            name.textContent = entry.name;
            choice.append(preview, name);
            choice.addEventListener('click', () => {
              addStickerSelection(entry.key);
              overlay.remove();
            });
            choice.addEventListener('dragstart', event => {
              if (!event.dataTransfer) return;
              event.dataTransfer.setData(STICKER_DRAG_TYPE, entry.key);
              event.dataTransfer.effectAllowed = 'copy';
            });
            grid.append(choice);
          });
        };
        categoryNames.forEach((category, index) => {
          const filter = document.createElement('button');
          filter.type = 'button';
          filter.className = `jib-sticker-category${index === 0 ? ' is-active' : ''}`;
          filter.textContent = category;
          filter.setAttribute('aria-pressed', String(index === 0));
          filter.addEventListener('click', () => {
            categories.querySelector('.is-active')?.classList.remove('is-active');
            categories.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
            filter.classList.add('is-active');
            filter.setAttribute('aria-pressed', 'true');
            renderEntries(category);
          });
          categories.append(filter);
        });
        const hint = document.createElement('p');
        hint.className = 'jib-sticker-library-hint';
        hint.textContent = '点击添加到画布，或拖动贴纸放到想要的位置。';
        content.append(categories, grid, hint);
        renderEntries('全部');
        return content;
      });
    }

    function uploadFile(file, position = null) {
      if (!file) return;
      const isImage = file.type.startsWith('image/');
      const isVideo = file.type.startsWith('video/');
      const isAudio = file.type.startsWith('audio/');
      const type = isImage ? 'image' : isVideo ? 'video' : isAudio ? 'audio' : 'file';
      if (file.size > 100 * 1024 * 1024) {
        setStatus('文件超过 100MB 限制');
        return;
      }
      if (!window.JerryUpload?.uploadFile) {
        setStatus('上传组件尚未就绪，请稍后重试');
        return;
      }
      setStatus(`正在上传${isImage ? '图片' : isVideo ? '视频' : isAudio ? '音频' : '附件'}…`);
      window.JerryUpload.uploadFile(file, {
        dir: isImage ? 'images/posts' : isVideo ? 'videos/posts' : 'files/posts',
        onProgress: progress => setStatus(`上传中 ${progress}%`)
      }).then(result => {
        if (!result?.ok || !safeUrl(result.url)) throw new Error(result?.error || '上传返回了无效地址');
        addCard(type, {
          url: result.url,
          caption: isImage ? file.name : undefined,
          title: isImage ? undefined : file.name,
          size: file.size
        }, position);
        setStatus('文件已添加到画布');
      }).catch(error => {
        setStatus(`上传失败：${error.message}`);
        console.error('Infinite board upload failed:', error);
      });
    }

    let zoomLevel;
    const backgroundButton = control('背景', '切换画布背景颜色', showCanvasBackgroundPicker);
    const templateButton = control(
      '模板',
      editable ? '从创作模板开始' : '预览模板，不会保存到文章',
      showTemplates
    );
    if (editable) {
      const addNote = control('便签', '添加文字便签', () => addCard('note', { text: '写下你的想法' }));
      const addTodo = control('待办', '添加待办清单', () => addCard('todo'));
      const audioButton = control('音频', '添加音频播放器节点', () => addCard('audio'));
      const articleButton = control('文章', '添加可写作的文章节点', () => addCard('article'));
      const groupButton = control('分组', '添加分组区域', () => addCard('group'));
      const chartButton = control('图表', '添加图表节点', () => addCard('chart'));
      const tableButton = control('表格', '添加表格节点', () => addCard('table'));
      const drawingButton = control('手绘', '添加手绘节点', () => addCard('drawing'));
      const timelineButton = control('时间轴', '添加时间轴节点', () => addCard('timeline'));
      const flowButton = control('流程图', '添加流程图节点', () => addCard('flow'));
      const themeButton = control('主题', '切换深色/浅色主题', toggleTheme);
      const exportJsonButton = control('导出JSON', '导出画布 JSON', exportJSON);
      const importJsonButton = control('导入JSON', '导入画布 JSON', importJSON);
      const exportPngButton = control('导出PNG', '导出当前视图为 PNG', exportPNG);
      const exportXmindButton = control('导出XMind', '导出为 .xmind 思维导图', exportXMind);
      const uploadInput = document.createElement('input');
      uploadInput.type = 'file';
      uploadInput.multiple = true;
      uploadInput.accept = 'image/*,video/*,audio/*,.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip';
      uploadInput.hidden = true;
      uploadInput.addEventListener('change', () => {
        Array.from(uploadInput.files || []).forEach(file => uploadFile(file));
        uploadInput.value = '';
      });
      shell.append(uploadInput);
      const uploadButton = control('上传', '上传图片、视频或附件', () => uploadInput.click());
      const mediaButton = control('单图', '从图片库添加单张图片', showMediaLibrary);
      const galleryButton = control('多图', '添加多图图库节点', () => addCard('gallery'));
      const linkButton = control('链接', '添加网站链接（自动读取网站信息）', () => showLinkEditor());
      const referenceButton = control('引用', '为选中的卡片创建引用节点', () => {
        const targetId = primaryId();
        if (!targetId) {
          setStatus('请先选中一张卡片，再创建引用');
          return;
        }
        const source = getItem(targetId);
        addCard('reference', { targetId, text: source?.text || source?.title || '' });
      });
      const stickerButton = control('贴纸', '打开贴纸素材库', showStickerLibrary);
      const connectButton = control('连线', '点击两张卡片连接它们', () => {
        connectionMode = !connectionMode;
        connectionStartId = '';
        connectButton.setAttribute('aria-pressed', String(connectionMode));
        shell.classList.toggle('jib-connect-mode', connectionMode);
        setStatus(connectionMode ? '连线模式：依次点击起点和终点卡片' : '连线模式已关闭');
      });
      connectButton.dataset.action = 'connect';
      const undoButton = control('撤销', '撤销上一步（Ctrl+Z）', undo);
      undoButton.dataset.action = 'undo';
      const redoButton = control('重做', '重做（Ctrl+Y）', redo);
      redoButton.dataset.action = 'redo';
      const copyButton = control('复制', '复制所选节点（Ctrl+C）', copySelection);
      copyButton.dataset.action = 'copy';
      const duplicateButton = control('复制一份', '复制一份所选节点（Ctrl+D）', duplicateSelection);
      duplicateButton.dataset.action = 'duplicate';
      const layersButton = control('排列', '图层顺序、对齐与等距分布', showArrangeMenu);
      layersButton.dataset.action = 'layers';
      const gridButton = control('网格', '网格样式与大小', showGridPicker);
      const editButton = control('编辑', '编辑所选卡片属性', showItemEditor);
      editButton.dataset.action = 'edit';
      const colorButton = control('颜色', '更改所选卡片颜色', showColorPicker);
      colorButton.dataset.action = 'color';
      const deleteButton = control('删除', '删除所选卡片', deleteSelection);
      deleteButton.dataset.action = 'delete';
      const fitButton = control('适配', '适配全部画布内容', fitAll);
      const zoomOut = control('−', '缩小画布', () => zoomAt(scale / 1.15, getRect().left + getRect().width / 2, getRect().top + getRect().height / 2));
      zoomLevel = document.createElement('span');
      zoomLevel.className = 'jib-zoom-level';
      zoomLevel.textContent = '100%';
      const zoomIn = control('+', '放大画布', () => zoomAt(scale * 1.15, getRect().left + getRect().width / 2, getRect().top + getRect().height / 2));
      drawer = document.createElement('div');
      drawer.className = 'jib-drawer';
      drawer.setAttribute('aria-label', '更多画布工具');
      const drawerHeading = document.createElement('div');
      drawerHeading.className = 'jib-drawer-heading';
      drawerHeading.textContent = '更多工具';
      drawer.append(drawerHeading);
      shell.append(drawer);
      const moreButton = control('更多', '展开或收起更多画布工具', () => {
        const open = shell.classList.toggle('jib-drawer-open');
        moreButton.setAttribute('aria-pressed', String(open));
      });
      toolbar.append(addNote, addTodo, uploadButton, linkButton, connectButton, undoButton, redoButton, editButton, deleteButton, fitButton, zoomOut, zoomLevel, zoomIn, moreButton);
      drawer.append(mediaButton, galleryButton, groupButton, chartButton, tableButton, timelineButton, flowButton, drawingButton, articleButton, audioButton, referenceButton, stickerButton, copyButton, duplicateButton, layersButton, gridButton, colorButton, templateButton, backgroundButton, themeButton, exportJsonButton, importJsonButton, exportPngButton, exportXmindButton, fullscreenButton);
      selectOnly('');
    } else {
      const restoreButton = control('原图', '恢复文章原始画布', restoreArticleCanvas);
      restoreButton.dataset.action = 'restore';
      restoreButton.disabled = true;
      toolbar.append(backgroundButton, templateButton, restoreButton, fullscreenButton);
    }

    shell.addEventListener('dragover', event => {
      const types = Array.from(event.dataTransfer?.types || []);
      if (types.includes(STICKER_DRAG_TYPE)) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        shell.classList.add('jib-sticker-drop-active');
        return;
      }
      if (editable && types.includes('Files')) {
        event.preventDefault();
        if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        shell.classList.add('jib-sticker-drop-active');
      }
    });
    shell.addEventListener('dragleave', event => {
      if (!shell.contains(event.relatedTarget)) shell.classList.remove('jib-sticker-drop-active');
    });
    shell.addEventListener('drop', event => {
      const types = Array.from(event.dataTransfer?.types || []);
      if (types.includes(STICKER_DRAG_TYPE)) {
        event.preventDefault();
        shell.classList.remove('jib-sticker-drop-active');
        const key = event.dataTransfer?.getData(STICKER_DRAG_TYPE) || '';
        const position = worldPointAt(event.clientX, event.clientY);
        addStickerSelection(key, position);
        shell.querySelector('.jib-dialog-backdrop')?.remove();
        return;
      }
      const files = Array.from(event.dataTransfer?.files || []);
      if (editable && files.length) {
        event.preventDefault();
        shell.classList.remove('jib-sticker-drop-active');
        const position = worldPointAt(event.clientX, event.clientY);
        files.forEach(file => uploadFile(file, position));
      }
    });
    viewport.addEventListener('paste', event => {
      if (!editable) return;
      const files = Array.from(event.clipboardData?.files || []);
      if (files.length) {
        event.preventDefault();
        files.forEach(file => { if (file.type.startsWith('image/')) uploadFile(file); });
      }
    });

    viewport.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      pointerPositions.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pointerPositions.size >= 2) {
        const points = [...pointerPositions.values()];
        const rect = getRect();
        const centerX = (points[0].x + points[1].x) / 2;
        const centerY = (points[0].y + points[1].y) / 2;
        const worldPoint = worldPointAt(centerX, centerY);
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        pinchStart = { distance, scale, worldPoint, rect };
        panStart = null;
        dragStart = null;
        pointerCapture(event);
        event.preventDefault();
        return;
      }

      const card = event.target.closest('.jib-card');
      if (card) {
        const id = card.dataset.id;
        if (connectionMode && editable) {
          if (!connectionStartId) {
            connectionStartId = id;
            selectOnly(id);
            setStatus('已选起点，请点选终点卡片');
          } else if (connectionStartId !== id) {
            txBegin();
            board.connections.push({ id: uid(), from: connectionStartId, to: id, label: '', style: 'bezier', arrow: 'end', color: '', width: 2.5, dash: false });
            connectionStartId = '';
            connectionMode = false;
            shell.classList.remove('jib-connect-mode');
            toolbar.querySelector('[data-action="connect"]')?.setAttribute('aria-pressed', 'false');
            selectOnly(id);
            renderConnections();
            notifyChange();
            txCommit();
            setStatus('已创建关联线');
          }
          event.preventDefault();
          return;
        }
        if (!editable) {
          if (event.target.closest('a,video,button,input,iframe,img.jib-image,.jib-gallery-cell img,.jib-website-cover')) return;
          panStart = { clientX: event.clientX, clientY: event.clientY, x: panX, y: panY };
          pointerCapture(event);
          event.preventDefault();
          return;
        }
        const item = getItem(id);
        if (!item) return;
        if (event.shiftKey || event.ctrlKey || event.metaKey) toggleSelect(id);
        else if (!isSelected(id)) selectOnly(id);
        if (item.locked) { event.preventDefault(); return; }
        if (item.type === 'drawing' && (item.tool === 'pen' || item.tool === 'eraser') && event.target.closest('.jib-draw-surface')) {
          const surface = event.target.closest('.jib-draw-surface');
          const rect = surface.getBoundingClientRect();
          const point = [
            (event.clientX - rect.left) / Math.max(1, rect.width) * 400,
            (event.clientY - rect.top) / Math.max(1, rect.height) * 300
          ];
          txBegin();
          const stroke = {
            points: [point],
            color: item.tool === 'eraser' ? (item.color || '#ffffff') : (item.strokeColor || '#111827'),
            width: item.tool === 'eraser' ? Math.max(8, (item.strokeWidth || 3) * 3) : (item.strokeWidth || 3)
          };
          item.strokes.push(stroke);
          const path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('fill', 'none');
          path.setAttribute('stroke', stroke.color);
          path.setAttribute('stroke-width', stroke.width);
          path.setAttribute('stroke-linecap', 'round');
          path.setAttribute('stroke-linejoin', 'round');
          path.setAttribute('d', strokePathD(stroke.points));
          surface.append(path);
          drawStart = { surface, stroke, path };
          pointerCapture(event);
          event.preventDefault();
          return;
        }
        if (event.target.closest('.jib-resize-handle')) {
          if (!isSelected(id)) selectOnly(id);
          resizeStart = { id, clientX: event.clientX, clientY: event.clientY, width: item.width, height: item.height };
          card.classList.add('is-resizing');
          txBegin();
          pointerCapture(event);
          event.preventDefault();
          return;
        }
        if (!event.target.closest('.jib-drag-handle')) return;
        txBegin();
        let positions;
        if (item.type === 'group') {
          positions = [{ id: item.id, x: item.x, y: item.y }];
          board.items.forEach(other => {
            if (other.id === item.id || other.type === 'group' || other.locked || other.hidden) return;
            const cx = other.x + other.width / 2;
            const cy = other.y + other.height / 2;
            if (cx >= item.x && cx <= item.x + item.width && cy >= item.y && cy <= item.y + item.height) {
              positions.push({ id: other.id, x: other.x, y: other.y });
            }
          });
        } else {
          positions = getSelectedItems().map(sel => ({ id: sel.id, x: sel.x, y: sel.y }));
          if (!positions.some(pos => pos.id === id)) positions.push({ id, x: item.x, y: item.y });
        }
        dragStart = { clientX: event.clientX, clientY: event.clientY, positions };
        positions.forEach(pos => cardElements.get(pos.id)?.classList.add('is-dragging'));
        pointerCapture(event);
        event.preventDefault();
        return;
      }
      if (editable && event.target.closest('.jib-connection')) return;
      if (event.target.closest('.jib-toolbar,.jib-dialog-backdrop')) return;
      if (editable && event.shiftKey && event.button === 0) {
        startMarquee(event.clientX, event.clientY, event.ctrlKey || event.metaKey);
        pointerCapture(event);
        event.preventDefault();
        return;
      }
      panStart = { clientX: event.clientX, clientY: event.clientY, x: panX, y: panY };
      pointerCapture(event);
      event.preventDefault();
    });

    viewport.addEventListener('pointermove', event => {
      if (pointerPositions.has(event.pointerId)) pointerPositions.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (pinchStart && pointerPositions.size >= 2) {
        const points = [...pointerPositions.values()];
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        const centerX = (points[0].x + points[1].x) / 2;
        const centerY = (points[0].y + points[1].y) / 2;
        const rect = getRect();
        const localX = centerX - rect.left - rect.width / 2;
        const localY = centerY - rect.top - rect.height / 2;
        scale = Math.min(4, Math.max(.1, pinchStart.scale * distance / Math.max(1, pinchStart.distance)));
        panX = localX - pinchStart.worldPoint.x * scale;
        panY = localY - pinchStart.worldPoint.y * scale;
        updateWorld();
        if (zoomLevel) zoomLevel.textContent = `${Math.round(scale * 100)}%`;
        event.preventDefault();
      } else if (dragStart) {
        const dx = (event.clientX - dragStart.clientX) / scale;
        const dy = (event.clientY - dragStart.clientY) / scale;
        dragStart.positions.forEach(pos => {
          const item = getItem(pos.id);
          if (!item || item.locked) return;
          item.x = pos.x + dx;
          item.y = pos.y + dy;
          updateCardPosition(item);
        });
        renderConnections();
        event.preventDefault();
      } else if (resizeStart) {
        const item = getItem(resizeStart.id);
        if (!item) return;
        const dx = (event.clientX - resizeStart.clientX) / scale;
        const dy = (event.clientY - resizeStart.clientY) / scale;
        item.width = Math.min(1200, Math.max(160, resizeStart.width + dx));
        item.height = Math.min(1200, Math.max(90, resizeStart.height + dy));
        updateCardPosition(item);
        const card = cardElements.get(item.id);
        if (card) {
          const frame = card.querySelector('.jib-website-live-frame');
          if (frame) frame.style.height = `${Math.max(160, item.height - 80)}px`;
          fitWebsitePreview(card.querySelector('.jib-website-screen'));
        }
        renderConnections();
        event.preventDefault();
      } else if (drawStart) {
        const rect = drawStart.surface.getBoundingClientRect();
        const point = [
          (event.clientX - rect.left) / Math.max(1, rect.width) * 400,
          (event.clientY - rect.top) / Math.max(1, rect.height) * 300
        ];
        drawStart.stroke.points.push(point);
        drawStart.path.setAttribute('d', strokePathD(drawStart.stroke.points));
        event.preventDefault();
      } else if (marqueeStart) {
        updateMarquee(event.clientX, event.clientY);
        event.preventDefault();
      } else if (panStart) {
        panX = panStart.x + event.clientX - panStart.clientX;
        panY = panStart.y + event.clientY - panStart.clientY;
        updateWorld();
        event.preventDefault();
      }
    });

    const finishPointer = event => {
      pointerPositions.delete(event.pointerId);
      if (dragStart) {
        dragStart.positions.forEach(pos => cardElements.get(pos.id)?.classList.remove('is-dragging'));
        dragStart = null;
        notifyChange();
        txCommit();
      }
      if (resizeStart) {
        cardElements.get(resizeStart.id)?.classList.remove('is-resizing');
        resizeStart = null;
        notifyChange();
        txCommit();
      }
      if (drawStart) {
        drawStart = null;
        notifyChange();
        txCommit();
      }
      if (marqueeStart) endMarquee();
      if (pointerPositions.size < 2) pinchStart = null;
      if (pointerPositions.size === 0) panStart = null;
    };
    viewport.addEventListener('pointerup', finishPointer);
    viewport.addEventListener('pointercancel', finishPointer);
    viewport.addEventListener('wheel', event => {
      event.preventDefault();
      if (event.ctrlKey || event.metaKey) {
        zoomAt(scale * Math.exp(-event.deltaY * .002), event.clientX, event.clientY);
      } else {
        panX -= event.deltaX;
        panY -= event.deltaY;
        updateWorld();
      }
    }, { passive: false });
    viewport.addEventListener('keydown', event => {
      if (!editable || event.target.closest('[contenteditable="true"],input,textarea')) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (modifier && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo(); else undo();
        return;
      }
      if (modifier && event.key.toLowerCase() === 'y') { event.preventDefault(); redo(); return; }
      if (modifier && event.key.toLowerCase() === 'c') { event.preventDefault(); copySelection(); return; }
      if (modifier && event.key.toLowerCase() === 'v') { event.preventDefault(); pasteClipboard(); return; }
      if (modifier && event.key.toLowerCase() === 'd') { event.preventDefault(); duplicateSelection(); return; }
      if (modifier && event.key.toLowerCase() === 'a') { event.preventDefault(); selectAll(); return; }
      if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.size) {
        event.preventDefault();
        deleteSelection();
      }
      if (event.key === 'Escape' && connectionMode) {
        connectionMode = false;
        connectionStartId = '';
        shell.classList.remove('jib-connect-mode');
        toolbar.querySelector('[data-action="connect"]')?.setAttribute('aria-pressed', 'false');
      }
    });
    viewport.tabIndex = 0;

    const getData = () => clone(board);
    const state = {
      getData,
      dispose() {
        disposed = true;
        window.clearTimeout(changeTimer);
        resizeObserver.disconnect();
        shell.remove();
      }
    };
    renderAll();
    updateWorld();
    requestAnimationFrame(() => { if (!disposed) fitAll(true); });
    setStatus(editable ? '拖动画布浏览 · 按住 Shift 框选 · 拖动卡片标题移动 · Ctrl+Z 撤销' : '');
    return state;
  }

  window.JerryInfiniteBoard = {
    createData: careerTemplate,
    renderData,
    templates: templates.map(({ id, name, description }) => ({ id, name, description }))
  };
})();
