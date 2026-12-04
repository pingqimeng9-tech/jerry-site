import MindMap from 'simple-mind-map';
import './simple-mindmap-viewer.css';
import Themes from 'simple-mind-map-plugin-themes';
import Export from 'simple-mind-map/src/plugins/Export.js';
import ExportPDF from 'simple-mind-map/src/plugins/ExportPDF.js';
import ExportXMind from 'simple-mind-map/src/plugins/ExportXMind.js';
import MiniMap from 'simple-mind-map/src/plugins/MiniMap.js';
import Search from 'simple-mind-map/src/plugins/Search.js';
import Select from 'simple-mind-map/src/plugins/Select.js';
import Drag from 'simple-mind-map/src/plugins/Drag.js';
import RichText from 'simple-mind-map/src/plugins/RichText.js';
import AssociativeLine from 'simple-mind-map/src/plugins/AssociativeLine.js';
import NodeImgAdjust from 'simple-mind-map/src/plugins/NodeImgAdjust.js';
import Formula from 'simple-mind-map/src/plugins/Formula.js';
import OuterFrame from 'simple-mind-map/src/plugins/OuterFrame.js';
import TouchEvent from 'simple-mind-map/src/plugins/TouchEvent.js';
import { layoutValueList, CONSTANTS } from 'simple-mind-map/src/constants/constant.js';
import themeList from 'simple-mind-map-plugin-themes/themeList.js';

MindMap.usePlugin(Export)
  .usePlugin(ExportPDF)
  .usePlugin(ExportXMind)
  .usePlugin(MiniMap)
  .usePlugin(Search)
  .usePlugin(Select)
  .usePlugin(Drag)
  .usePlugin(RichText)
  .usePlugin(AssociativeLine)
  .usePlugin(NodeImgAdjust)
  .usePlugin(Formula)
  .usePlugin(OuterFrame)
  .usePlugin(TouchEvent);
Themes.init(MindMap);

const active = new WeakMap();
const layouts = [
  ['mindMap', '思维导图'],
  ['logicalStructure', '逻辑结构图'],
  ['logicalStructureLeft', '左向逻辑图'],
  ['organizationStructure', '组织结构图'],
  ['catalogOrganization', '目录组织图'],
  ['timeline', '时间轴'],
  ['verticalTimeline', '纵向时间轴'],
  ['fishbone', '鱼骨图'],
  ['rightFishbone', '右向鱼骨图']
].filter(([value]) => layoutValueList.includes(value));

function button(text, label, action) {
  const el = document.createElement('button');
  el.type = 'button';
  el.className = 'jx-control';
  el.textContent = text;
  el.title = label;
  el.setAttribute('aria-label', label);
  el.addEventListener('click', action);
  return el;
}

function select(options, selected, label, change) {
  const el = document.createElement('select');
  el.className = 'jx-control jx-select';
  el.setAttribute('aria-label', label);
  options.forEach(([value, name]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = name;
    option.selected = value === selected;
    el.append(option);
  });
  el.addEventListener('change', () => change(el.value));
  return el;
}

function node(text, children = []) {
  return { data: { text }, children };
}

function legacyNodeToSimple(item) {
  const result = {
    data: { text: item.topic || '' },
    children: (item.children || []).map(legacyNodeToSimple)
  };
  if (item.note) result.data.note = item.note;
  if (item.hyperlink) result.data.hyperlink = item.hyperlink;
  if (Array.isArray(item.tags)) result.data.tag = item.tags;
  return result;
}

const templates = [
  { id: 'blank', name: '空白导图', category: '通用', description: '从中心主题开始自由整理想法。', root: node('中心主题') },
  { id: 'project', name: '项目规划', category: '工作', description: '拆解目标、阶段、交付物与风险。', root: node('项目规划', [
    node('目标与范围', [node('目标'), node('交付成果')]),
    node('计划安排', [node('阶段'), node('里程碑')]),
    node('资源与风险', [node('资源'), node('风险应对')])
  ]) },
  { id: 'study', name: '学习笔记', category: '学习', description: '整理概念、知识结构和复习行动。', root: node('学习主题', [
    node('核心概念', [node('定义'), node('关键词')]),
    node('知识结构', [node('原理'), node('方法')]),
    node('复习行动', [node('待理解'), node('练习')])
  ]) },
  { id: 'meeting', name: '会议纪要', category: '工作', description: '记录讨论、决策、负责人和截止时间。', root: node('会议主题', [
    node('背景与目标'),
    node('讨论要点'),
    node('决策结论'),
    node('待办事项', [node('负责人'), node('截止时间')])
  ]) },
  { id: 'article', name: '文章大纲', category: '写作', description: '规划文章开篇、论点、依据和总结。', root: node('文章主题', [
    node('开篇'),
    node('核心观点', [node('论点一'), node('论点二')]),
    node('案例与依据'),
    node('总结')
  ]) },
  { id: 'swot', name: 'SWOT 分析', category: '工作', description: '从优势、劣势、机会和威胁分析问题。', root: node('SWOT 分析', [
    node('优势 Strengths'), node('劣势 Weaknesses'), node('机会 Opportunities'), node('威胁 Threats')
  ]) },
  { id: 'okr', name: 'OKR 目标', category: '工作', description: '把目标拆分为可衡量的关键结果。', root: node('季度目标', [
    node('目标 Objective', [node('为什么重要'), node('目标状态')]),
    node('关键结果 Key Results', [node('结果一'), node('结果二'), node('结果三')]),
    node('行动计划', [node('本周行动'), node('依赖与风险')])
  ]) },
  { id: 'decision', name: '决策分析', category: '通用', description: '比较选项、影响、风险并形成决定。', root: node('需要做的决定', [
    node('背景与限制'), node('可选方案', [node('方案 A'), node('方案 B'), node('方案 C')]),
    node('比较标准'), node('风险与后果'), node('最终决定')
  ]) },
  { id: 'brainstorm', name: '头脑风暴', category: '通用', description: '先发散收集想法，再归类和筛选。', root: node('主题 / 问题', [
    node('想法收集', [node('想法一'), node('想法二'), node('想法三')]),
    node('归类整理'), node('优先级'), node('下一步')
  ]) },
  { id: 'reading', name: '读书笔记', category: '学习', description: '记录书籍信息、观点、摘录与行动。', root: node('书名 / 作者', [
    node('核心观点'), node('章节摘要'), node('重要摘录'), node('个人思考'), node('可以实践')
  ]) },
  { id: 'exam', name: '考试复习', category: '学习', description: '按知识点、薄弱项和复习节奏准备考试。', root: node('考试 / 科目', [
    node('知识点', [node('已掌握'), node('待巩固')]),
    node('错题与薄弱项'), node('复习计划', [node('本周'), node('考前')]), node('模拟测试')
  ]) },
  { id: 'product', name: '产品规划', category: '工作', description: '整理用户需求、功能方案、指标和发布计划。', root: node('产品 / 功能', [
    node('用户与场景'), node('问题与需求'), node('解决方案', [node('核心功能'), node('边界情况')]),
    node('成功指标'), node('发布计划')
  ]) },
  { id: 'weekly', name: '每周计划', category: '生活', description: '安排本周重点、日程、待办和回顾。', root: node('本周计划', [
    node('本周重点'), node('待办事项', [node('工作'), node('生活')]),
    node('日程安排'), node('等待与阻碍'), node('周末回顾')
  ]) },
  { id: 'travel', name: '旅行计划', category: '生活', description: '规划目的地、交通、住宿和行程清单。', root: node('目的地 / 日期', [
    node('交通'), node('住宿'), node('每日行程'), node('预算'), node('行前清单')
  ]) },
  { id: 'habit', name: '习惯养成', category: '生活', description: '把目标、触发条件和跟踪方式整理清楚。', root: node('想养成的习惯', [
    node('动机与目标'), node('触发场景'), node('最小行动'), node('记录方式'), node('复盘与奖励')
  ]) }
];

function showTemplateGallery(shell, mind) {
  const overlay = document.createElement('div');
  overlay.className = 'jx-template-overlay';
  const dialog = document.createElement('section');
  dialog.className = 'jx-template-dialog';
  const heading = document.createElement('header');
  heading.className = 'jx-template-heading';
  const title = document.createElement('strong');
  title.textContent = '模板库';
  const close = button('×', '关闭模板库', () => overlay.remove());
  heading.append(title, close);
  const filters = document.createElement('div');
  filters.className = 'jx-template-filters';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索模板';
  search.setAttribute('aria-label', '搜索导图模板');
  const category = select(
    [['全部', '全部分类'], ...[...new Set(templates.map(item => item.category))].map(item => [item, item])],
    '全部',
    '模板分类',
    render
  );
  filters.append(search, category);
  const grid = document.createElement('div');
  grid.className = 'jx-template-grid';
  const status = document.createElement('p');
  status.className = 'jx-template-status';
  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    const filtered = templates.filter(item =>
      (category.value === '全部' || item.category === category.value) &&
      `${item.name} ${item.description} ${item.root.data.text}`.toLocaleLowerCase().includes(query)
    );
    grid.replaceChildren();
    filtered.forEach(template => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'jx-template-card';
      const preview = document.createElement('span');
      preview.className = 'jx-template-preview';
      preview.textContent = template.root.data.text;
      const meta = document.createElement('span');
      meta.className = 'jx-template-meta';
      const name = document.createElement('strong');
      name.textContent = template.name;
      const badge = document.createElement('small');
      badge.textContent = template.category;
      const description = document.createElement('span');
      description.className = 'jx-template-description';
      description.textContent = template.description;
      meta.append(name, badge);
      card.append(preview, meta, description);
      card.addEventListener('click', () => {
        mind.setData(JSON.parse(JSON.stringify(template.root)));
        overlay.remove();
      });
      grid.append(card);
    });
    status.textContent = `显示 ${filtered.length} / ${templates.length} 个模板`;
  }
  search.addEventListener('input', render);
  const importInput = document.createElement('input');
  importInput.type = 'file';
  importInput.accept = '.xmind,application/zip';
  importInput.hidden = true;
  const importButton = button('导入本地 .xmind', '把本机 XMind 文件作为当前导图打开', () => importInput.click());
  importButton.disabled = typeof window.JerryXMind?.importFile !== 'function';
  importInput.addEventListener('change', async () => {
    const file = importInput.files?.[0];
    importInput.value = '';
    if (!file) return;
    importButton.disabled = true;
    importButton.textContent = '正在导入…';
    try {
      const imported = await window.JerryXMind.importFile(file);
      mind.setData(legacyNodeToSimple(imported.data?.nodeData || {}));
      overlay.remove();
    } catch (error) {
      status.textContent = `导入失败：${error.message}`;
    } finally {
      importButton.disabled = false;
      importButton.textContent = '导入本地 .xmind';
    }
  });
  const footer = document.createElement('footer');
  footer.className = 'jx-template-footer';
  footer.append(status, importButton, importInput);
  dialog.append(heading, filters, grid, footer);
  render();
  overlay.append(dialog);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.remove();
  });
  shell.append(overlay);
}

function showPanel(shell, titleText, content) {
  const overlay = document.createElement('div');
  overlay.className = 'jx-action-overlay';
  const panel = document.createElement('section');
  panel.className = 'jx-action-panel';
  const heading = document.createElement('header');
  heading.className = 'jx-template-heading';
  const title = document.createElement('strong');
  title.textContent = titleText;
  const close = button('×', '关闭面板', () => overlay.remove());
  heading.append(title, close);
  panel.append(heading, content);
  overlay.append(panel);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.remove();
  });
  shell.append(overlay);
  return overlay;
}

function showNodeProperties(shell, mind) {
  const selected = mind.renderer.activeNodeList;
  if (!selected.length) return;
  const first = selected[0];
  const data = first.getData();
  const form = document.createElement('form');
  form.className = 'jx-node-form';
  const field = (labelText, control) => {
    const label = document.createElement('label');
    label.className = 'jx-node-field';
    const caption = document.createElement('span');
    caption.textContent = labelText;
    label.append(caption, control);
    form.append(label);
    return control;
  };
  const input = (type, value = '') => {
    const el = document.createElement('input');
    el.type = type;
    el.value = value;
    return el;
  };
  const fillColor = field('节点底色', input('color', data.fillColor || '#ffffff'));
  const textColor = field('文字颜色', input('color', data.color || '#222222'));
  const fontSize = field('字号', input('number', data.fontSize || 16));
  fontSize.min = '10';
  fontSize.max = '48';
  const shape = document.createElement('select');
  [
    ['rectangle', '矩形'],
    ['roundedRectangle', '圆角矩形'],
    ['ellipse', '椭圆'],
    ['diamond', '菱形']
  ].forEach(([value, name]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = name;
    option.selected = value === (data.shape || 'rectangle');
    shape.append(option);
  });
  field('节点形状', shape);
  const note = document.createElement('textarea');
  note.rows = 3;
  note.value = data.note || '';
  field('备注', note);
  const tag = input('text', Array.isArray(data.tag) ? data.tag.join(', ') : data.tag || '');
  tag.placeholder = '多个标签用逗号分隔';
  field('标签', tag);
  const link = input('url', data.hyperlink || '');
  link.placeholder = 'https://...';
  field('链接', link);
  const save = button('应用到所选节点', '保存节点属性', event => {
    event.preventDefault();
    const styles = {
      fillColor: fillColor.value,
      color: textColor.value,
      fontSize: Number(fontSize.value)
    };
    selected.forEach(node => {
      mind.execCommand('SET_NODE_STYLES', node, styles);
      mind.execCommand('SET_NODE_SHAPE', node, shape.value);
      mind.execCommand('SET_NODE_NOTE', node, note.value);
      mind.execCommand(
        'SET_NODE_TAG',
        node,
        tag.value.split(',').map(value => value.trim()).filter(Boolean)
      );
      mind.execCommand('SET_NODE_HYPERLINK', node, link.value);
    });
    form.closest('.jx-action-overlay')?.remove();
  });
  save.classList.add('jx-primary-control');
  form.append(save);
  showPanel(shell, selected.length > 1 ? `节点属性（${selected.length} 个）` : '节点属性', form);
}

function showSearchPanel(shell, mind) {
  const form = document.createElement('form');
  form.className = 'jx-search-form';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '输入节点文字';
  search.setAttribute('aria-label', '要搜索的节点文字');
  const submit = button('搜索', '搜索导图节点', event => {
    event.preventDefault();
    if (!search.value.trim()) return;
    mind.search.search(search.value.trim());
    form.closest('.jx-action-overlay')?.remove();
  });
  form.append(search, submit);
  const overlay = showPanel(shell, '搜索节点', form);
  search.focus();
  form.addEventListener('submit', event => {
    event.preventDefault();
    submit.click();
  });
  return overlay;
}

function mediaUrl(value) {
  try {
    const url = new URL(value, location.origin);
    if (url.protocol !== 'https:' && url.origin !== location.origin) return null;
    return url.href;
  } catch {
    return null;
  }
}

function setNodeImageFromUrl(mind, nodes, url, title, status) {
  const image = new Image();
  image.addEventListener('load', () => {
    nodes.forEach(node => mind.execCommand('SET_NODE_IMAGE', node, {
      url,
      title,
      width: image.naturalWidth,
      height: image.naturalHeight
    }));
    status.textContent = `已插入图片：${title}`;
  }, { once: true });
  image.addEventListener('error', () => {
    status.textContent = '图片无法加载，请检查链接或网络后重试。';
  }, { once: true });
  image.src = url;
}

async function showMediaPicker(shell, mind) {
  const selected = mind.renderer.activeNodeList;
  if (!selected.length) return;
  const content = document.createElement('div');
  content.className = 'jx-media-picker';
  const row = document.createElement('div');
  row.className = 'jx-search-form';
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = '搜索已有图片';
  search.setAttribute('aria-label', '搜索媒体库图片');
  const refresh = button('刷新', '重新读取媒体库', load);
  row.append(search, refresh);
  const status = document.createElement('p');
  status.className = 'jx-media-status';
  const grid = document.createElement('div');
  grid.className = 'jx-media-grid';
  content.append(row, status, grid);
  showPanel(shell, '选择已有图片', content);
  let images = [];
  function render() {
    const query = search.value.trim().toLocaleLowerCase();
    const filtered = images.filter(item => `${item.name} ${item.url} ${item.source || ''}`.toLocaleLowerCase().includes(query));
    grid.replaceChildren();
    filtered.forEach(item => {
      const url = mediaUrl(item.url);
      if (!url) return;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'jx-media-card';
      const preview = document.createElement('img');
      preview.src = url;
      preview.alt = item.name;
      preview.loading = 'lazy';
      const details = document.createElement('span');
      details.className = 'jx-media-card-details';
      const name = document.createElement('strong');
      name.textContent = item.name;
      const source = document.createElement('small');
      source.textContent = item.source || '媒体库';
      details.append(name, source);
      card.append(preview, details);
      card.addEventListener('click', () => setNodeImageFromUrl(mind, selected, url, item.name, status));
      grid.append(card);
    });
    status.textContent = `找到 ${filtered.length} 张图片；选择后会把图片链接保存到当前导图。`;
  }
  async function load() {
    status.textContent = '正在读取网站图片库…';
    refresh.disabled = true;
    try {
      const response = await fetch('/api/media/library');
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.error || `读取失败（${response.status}）`);
      images = Array.isArray(data.images) ? data.images : [];
      render();
    } catch (error) {
      status.textContent = `读取图片库失败：${error.message}`;
    } finally {
      refresh.disabled = false;
    }
  }
  search.addEventListener('input', render);
  await load();
}

function addVideo(shell, mind) {
  const selected = mind.renderer.activeNodeList;
  if (!selected.length) return;
  const content = document.createElement('div');
  content.className = 'jx-video-upload';
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'video/*';
  const status = document.createElement('p');
  status.className = 'jx-media-status';
  status.textContent = '选择 MP4、WebM 或其他浏览器支持的视频，最大 100 MB。';
  const choose = button('选择视频文件', '从本地选择要上传的视频', () => picker.click());
  const overlay = showPanel(shell, '插入视频', content);
  content.append(picker, choose, status);
  picker.addEventListener('change', async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    if (!file.type.startsWith('video/') && !/\.(?:mp4|m4v|mov|webm|ogv)$/i.test(file.name)) {
      status.textContent = '请选择视频文件。';
      return;
    }
    const maxSize = window.JerryUpload?.isLocal ? 300 : 100;
    if (file.size > maxSize * 1024 * 1024) {
      status.textContent = `视频超过 ${maxSize} MB 上限。`;
      return;
    }
    if (!window.JerryUpload?.uploadFile) {
      status.textContent = '上传组件未加载，请刷新编辑器后重试。';
      return;
    }
    choose.disabled = true;
    status.textContent = '视频上传中…';
    try {
      const result = await window.JerryUpload.uploadFile(file, {
        dir: 'videos/posts',
        onProgress: progress => { status.textContent = `视频上传中 ${progress}%…`; }
      });
      if (!result?.ok || !mediaUrl(result.url)) throw new Error(result?.error || '上传服务没有返回有效的视频地址。');
      selected.forEach(node => {
        mind.execCommand('SET_NODE_ATTACHMENT', node, result.url, file.name);
        mind.execCommand('SET_NODE_DATA', node, { attachmentType: 'video' });
      });
      status.textContent = '视频已插入所选节点；发布文章后，读者需要联网播放。';
      choose.textContent = '再选一个视频';
    } catch (error) {
      status.textContent = `视频上传失败：${error.message}`;
    } finally {
      choose.disabled = false;
    }
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) picker.value = '';
  });
}

function showVideoPlayer(shell, url, titleText) {
  const content = document.createElement('div');
  content.className = 'jx-video-player';
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = url;
  video.setAttribute('aria-label', titleText || '导图视频');
  content.append(video);
  const overlay = showPanel(shell, titleText || '播放视频', content);
  overlay.querySelector('button[aria-label="关闭面板"]')?.addEventListener('click', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  });
}

function openNodeAttachment(shell, node) {
  const data = node.getData();
  const url = mediaUrl(data.attachmentUrl);
  if (!url) return;
  const isVideo = data.attachmentType === 'video' || /\.(?:mp4|m4v|mov|webm|ogv)(?:$|[?#])/i.test(data.attachmentUrl);
  if (isVideo) {
    showVideoPlayer(shell, url, data.attachmentName);
    return;
  }
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.click();
}

function addLocalImage(shell, mind) {
  const selected = mind.renderer.activeNodeList;
  if (!selected.length) return;
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.hidden = true;
  picker.addEventListener('cancel', () => picker.remove());
  picker.addEventListener('change', () => {
    const file = picker.files?.[0];
    picker.remove();
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      window.alert('请选择图片文件。');
      return;
    }
    if (!window.JerryUpload?.uploadFile) {
      window.alert('上传组件未加载，请刷新编辑器后重试。');
      return;
    }
    const content = document.createElement('p');
    content.className = 'jx-media-status';
    content.textContent = '图片上传中…';
    const overlay = showPanel(shell, '上传图片', content);
    window.JerryUpload.uploadFile(file, {
      dir: 'images/posts',
      onProgress: progress => { content.textContent = `图片上传中 ${progress}%…`; }
    }).then(result => {
      if (!result?.ok || !mediaUrl(result.url)) throw new Error(result?.error || '上传服务没有返回有效的图片地址。');
      setNodeImageFromUrl(mind, selected, result.url, file.name, content);
    }).catch(error => {
      content.textContent = `图片上传失败：${error.message}`;
    });
    overlay.addEventListener('click', event => {
      if (event.target === overlay) overlay.remove();
    });
  });
  shell.append(picker);
  picker.click();
}

function clear(host) {
  const instance = active.get(host);
  if (instance) instance.dispose();
  active.delete(host);
  host.replaceChildren();
}

async function renderData(data, host, options = {}) {
  clear(host);
  const shell = document.createElement('section');
  shell.className = 'jx-shell jx-simple-shell';
  shell.dataset.readonly = String(options.readonly === true);
  const bar = document.createElement('div');
  bar.className = 'jx-head jx-simple-head';
  const title = document.createElement('div');
  title.className = 'jx-file-title';
  title.textContent = options.title || '思维导图';
  const tools = document.createElement('div');
  tools.className = 'jx-controls jx-simple-tools';
  const stage = document.createElement('div');
  stage.className = 'jx-simple-stage';
  const orientationHint = document.createElement('div');
  orientationHint.className = 'jx-orientation-hint';
  orientationHint.setAttribute('role', 'status');
  const orientationText = document.createElement('span');
  orientationText.textContent = '横屏能看到更多导图分支';
  const dismissHint = button('知道了', '关闭横屏建议', () => orientationHint.remove());
  orientationHint.append(orientationText, dismissHint);
  const mobileActions = document.createElement('nav');
  mobileActions.className = 'jx-simple-actions';
  mobileActions.setAttribute('aria-label', '导图编辑工具');
  const mobileTool = (iconText, label, action) => {
    const el = button('', label, action);
    el.classList.add('jx-mobile-tool');
    const icon = document.createElement('span');
    icon.className = 'jx-mobile-tool-icon';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = iconText;
    const caption = document.createElement('span');
    caption.className = 'jx-mobile-tool-label';
    caption.textContent = label;
    el.append(icon, caption);
    return el;
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement === shell) document.exitFullscreen();
    else shell.requestFullscreen?.();
  };
  const map = document.createElement('div');
  map.className = 'smm-mind-map-container jx-simple-map';
  stage.append(map, orientationHint);
  bar.append(title, tools);
  shell.append(bar, stage);
  host.append(shell);

  const initial = data.root
    ? data
    : { root: node(data.nodeData?.topic || '中心主题', data.nodeData?.children || []) };
  const initialData = initial.root?.data
    ? initial.root
    : legacyNodeToSimple(initial.nodeData || {});
  const compactViewportQuery = window.matchMedia('(max-width: 720px), (hover: none) and (pointer: coarse)');
  const isCompactViewport = compactViewportQuery.matches;
  const fitPadding = isCompactViewport ? 18 : 42;
  const mind = new MindMap({
    el: map,
    data: initialData,
    layout: initial.layout || CONSTANTS.LAYOUT.MIND_MAP,
    theme: initial.theme?.template || initial.theme || 'classic10',
    themeConfig: initial.theme?.config || {},
    fit: true,
    fitPadding,
    minZoomRatio: 25,
    maxZoomRatio: 400,
    minTouchZoomScale: 25,
    maxTouchZoomScale: 400,
    isLimitMindMapInCanvas: isCompactViewport,
    readonly: options.readonly === true,
    enableCtrlKeyNodeSelection: true
  });
  const viewportControls = document.createElement('nav');
  viewportControls.className = 'jx-viewport-controls';
  viewportControls.setAttribute('aria-label', '画布缩放控制');
  const zoomOut = button('−', '缩小画布', () => mind.view.narrow());
  const zoomLevel = document.createElement('span');
  zoomLevel.className = 'jx-zoom-level';
  zoomLevel.setAttribute('aria-live', 'polite');
  const fitButton = button('适配', '重新适配画布', () => mind.view.fit(undefined, false, fitPadding));
  const zoomIn = button('+', '放大画布', () => mind.view.enlarge());
  viewportControls.append(zoomOut, zoomLevel, fitButton, zoomIn);
  stage.append(viewportControls);
  const updateZoomLevel = () => {
    zoomLevel.textContent = `${Math.round(mind.view.scale * 100)}%`;
  };
  mind.on('scale', updateZoomLevel);
  updateZoomLevel();
  const orientationQuery = window.matchMedia('(orientation: portrait)');
  const refitOnOrientationChange = () => {
    requestAnimationFrame(() => mind.view.fit(undefined, false, compactViewportQuery.matches ? 18 : 42));
  };
  orientationQuery.addEventListener('change', refitOnOrientationChange);
  const state = {
    dispose() {
      orientationQuery.removeEventListener('change', refitOnOrientationChange);
      mind.destroy();
      shell.remove();
    },
    getData() {
      return mind.getData(true);
    }
  };
  active.set(host, state);
  mind.on('node_attachmentClick', node => openNodeAttachment(shell, node));

  if (options.editable !== false) {
    const selectedCount = document.createElement('span');
    selectedCount.className = 'jx-selection-count';
    selectedCount.textContent = '未选择节点';
    const templatePicker = button('模板库', '打开导图模板库', () => showTemplateGallery(shell, mind));
    const layoutPicker = select(layouts, mind.getLayout(), '导图结构', value => mind.setLayout(value));
    const themeOptions = [
      ['classic10', 'XMind 经典 · 高对比'],
      ['default', '简洁默认'],
      ...themeList
        .filter(item => item.value !== 'classic10')
        .map(item => [item.value, item.name])
    ];
    const themePicker = select(themeOptions, mind.getTheme(), '主题样式', value => mind.setTheme(value));
    const searchButton = button('搜索', '搜索节点', () => showSearchPanel(shell, mind));
    const exportButton = button('导出', '导出为图片', () => mind.export('png', true, options.title || '思维导图'));
    const xmindButton = button('.xmind', '导出为 XMind 文件', () => mind.export('xmind', true, options.title || '思维导图'));
    const pdfButton = button('PDF', '导出为 PDF', () => mind.export('pdf', true, options.title || '思维导图'));
    const commandButton = (text, label, command, needsSelection = false) => {
      const el = button(text, label, () => {
        const node = mind.renderer.activeNodeList[0];
        if (needsSelection && !node) return;
        if (command === 'SET_NODE_EXPAND') {
          mind.execCommand(command, node, !node.getData('expand'));
        } else {
          mind.execCommand(command);
        }
      });
      el.dataset.requiresSelection = String(needsSelection);
      return el;
    };
    const undoButton = commandButton('撤销', '撤销上一步', 'BACK');
    const redoButton = commandButton('重做', '重做上一步', 'FORWARD');
    const parentButton = commandButton('父节点', '插入父节点', 'INSERT_PARENT_NODE', true);
    const childButton = commandButton('子节点', '添加子节点', 'INSERT_CHILD_NODE', true);
    const siblingButton = commandButton('同级', '添加同级节点', 'INSERT_NODE', true);
    const deleteButton = commandButton('删除', '删除所选节点', 'REMOVE_NODE', true);
    const openMoreTools = () => {
      const grid = document.createElement('div');
      grid.className = 'jx-action-grid';
      const settings = document.createElement('div');
      settings.className = 'jx-mobile-settings';
      const setting = (labelText, control) => {
        const label = document.createElement('label');
        label.className = 'jx-mobile-setting';
        const caption = document.createElement('span');
        caption.textContent = labelText;
        label.append(caption, control);
        settings.append(label);
      };
      if (compactViewportQuery.matches) {
        setting('结构', select(layouts, mind.getLayout(), '导图结构', value => mind.setLayout(value)));
        setting('主题', select(themeOptions, mind.getTheme(), '主题样式', value => mind.setTheme(value)));
      }
      const action = (text, label, run) => {
        const el = button(text, label, () => {
          run();
          el.closest('.jx-action-overlay')?.remove();
        });
        el.classList.add('jx-action-grid-button');
        grid.append(el);
      };
      action('节点属性', '编辑节点颜色、形状、标签、备注和链接', () => showNodeProperties(shell, mind));
      action('插入图片', '从本地选择图片插入所选节点', () => addLocalImage(shell, mind));
      action('已有图片', '从网站素材和媒体库中选择图片', () => showMediaPicker(shell, mind));
      action('插入视频', '上传视频并添加到所选节点', () => addVideo(shell, mind));
      action('添加概要', '为所选节点添加概要', () => mind.execCommand('ADD_GENERALIZATION'));
      action('关联线', '从所选节点开始绘制关联线', () => mind.associativeLine.createLineFromActiveNode());
      action('展开/折叠', '展开或折叠所选节点', () => {
        const node = mind.renderer.activeNodeList[0];
        if (node) mind.execCommand('SET_NODE_EXPAND', node, !node.getData('expand'));
      });
      action('全部展开', '展开所有节点', () => mind.execCommand('EXPAND_ALL'));
      action('全部折叠', '折叠所有节点', () => mind.execCommand('UNEXPAND_ALL'));
      action('搜索节点', '搜索导图节点', () => showSearchPanel(shell, mind));
      action('模板库', '打开导图模板库', () => showTemplateGallery(shell, mind));
      action('全屏展示', '切换导图全屏显示', toggleFullscreen);
      action('导出图片', '导出为图片', () => mind.export('png', true, options.title || '思维导图'));
      action('导出 XMind', '导出为 XMind 文件', () => mind.export('xmind', true, options.title || '思维导图'));
      action('导出 PDF', '导出为 PDF', () => mind.export('pdf', true, options.title || '思维导图'));
      const content = document.createElement('div');
      content.className = 'jx-action-content';
      content.append(settings, grid);
      showPanel(shell, '更多工具', content);
      refreshSelection();
    };
    const desktopMoreButton = button('操作', '打开更多编辑工具', openMoreTools);
    const selectButtons = [parentButton, childButton, siblingButton, deleteButton];
    const refreshSelection = (nodes = mind.renderer.activeNodeList) => {
      const count = nodes.length;
      selectedCount.textContent = count ? `已选 ${count} 个节点` : '未选择节点';
      selectButtons.forEach(el => { el.disabled = count === 0; });
      const moreItems = shell.querySelectorAll('.jx-action-grid-button');
      moreItems.forEach(el => {
        if (['节点属性', '插入图片', '已有图片', '插入视频', '添加概要', '关联线', '展开/折叠'].includes(el.textContent)) {
          el.disabled = count === 0;
        }
      });
    };
    mind.on('node_active', (_node, nodes) => refreshSelection(nodes));
    tools.append(
      templatePicker, layoutPicker, themePicker, searchButton,
      undoButton, redoButton, parentButton, childButton, siblingButton, deleteButton,
      desktopMoreButton, exportButton, xmindButton, pdfButton, selectedCount
    );
    mobileActions.replaceChildren(
      mobileTool('↶', '撤销', () => mind.execCommand('BACK')),
      mobileTool('↷', '重做', () => mind.execCommand('FORWARD')),
      mobileTool('+', '子主题', () => {
        if (mind.renderer.activeNodeList.length) mind.execCommand('INSERT_CHILD_NODE');
      }),
      mobileTool('↔', '同级', () => {
        if (mind.renderer.activeNodeList.length) mind.execCommand('INSERT_NODE');
      }),
      mobileTool('···', '更多', openMoreTools)
    );
    mobileActions.addEventListener('click', event => {
      const target = event.target.closest('button');
      if (target && ['子主题', '同级'].includes(target.getAttribute('aria-label'))) refreshSelection();
    });
    refreshSelection();
    shell.append(mobileActions);
  }
  tools.append(button('全屏', '全屏展示', toggleFullscreen));
  mind.on('data_change', () => {
    if (options.editable !== false) options.onChange?.(state.getData());
  });
  return state;
}

window.JerrySimpleMindMap = {
  createData: title => ({ root: node(title || '中心主题'), layout: CONSTANTS.LAYOUT.MIND_MAP, theme: { template: 'classic10', config: {} } }),
  renderData,
  clear,
  templates: templates.map(({ id, name, category }) => ({ id, name, category }))
};
