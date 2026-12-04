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
  { id: 'blank', name: '空白导图', root: node('中心主题') },
  { id: 'project', name: '项目规划', root: node('项目规划', [
    node('目标与范围', [node('目标'), node('交付成果')]),
    node('计划安排', [node('阶段'), node('里程碑')]),
    node('资源与风险', [node('资源'), node('风险应对')])
  ]) },
  { id: 'study', name: '学习笔记', root: node('学习主题', [
    node('核心概念', [node('定义'), node('关键词')]),
    node('知识结构', [node('原理'), node('方法')]),
    node('复习行动', [node('待理解'), node('练习')])
  ]) },
  { id: 'meeting', name: '会议纪要', root: node('会议主题', [
    node('背景与目标'),
    node('讨论要点'),
    node('决策结论'),
    node('待办事项', [node('负责人'), node('截止时间')])
  ]) },
  { id: 'article', name: '文章大纲', root: node('文章主题', [
    node('开篇'),
    node('核心观点', [node('论点一'), node('论点二')]),
    node('案例与依据'),
    node('总结')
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
  title.textContent = '选择导图模板';
  const close = button('×', '关闭模板库', () => overlay.remove());
  heading.append(title, close);
  const grid = document.createElement('div');
  grid.className = 'jx-template-grid';
  templates.forEach(template => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'jx-template-card';
    const preview = document.createElement('span');
    preview.className = 'jx-template-preview';
    preview.textContent = template.root.data.text;
    const name = document.createElement('strong');
    name.textContent = template.name;
    card.append(preview, name);
    card.addEventListener('click', () => {
      mind.setData(JSON.parse(JSON.stringify(template.root)));
      overlay.remove();
    });
    grid.append(card);
  });
  dialog.append(heading, grid);
  overlay.append(dialog);
  overlay.addEventListener('click', event => {
    if (event.target === overlay) overlay.remove();
  });
  shell.append(overlay);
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
  const bar = document.createElement('div');
  bar.className = 'jx-head jx-simple-head';
  const title = document.createElement('div');
  title.className = 'jx-file-title';
  title.textContent = options.title || '思维导图';
  const tools = document.createElement('div');
  tools.className = 'jx-controls jx-simple-tools';
  const stage = document.createElement('div');
  stage.className = 'jx-simple-stage';
  const map = document.createElement('div');
  map.className = 'smm-mind-map-container jx-simple-map';
  stage.append(map);
  bar.append(title, tools);
  shell.append(bar, stage);
  host.append(shell);

  const initial = data.root
    ? data
    : { root: node(data.nodeData?.topic || '中心主题', data.nodeData?.children || []) };
  const initialData = initial.root?.data
    ? initial.root
    : legacyNodeToSimple(initial.nodeData || {});
  const mind = new MindMap({
    el: map,
    data: initialData,
    layout: initial.layout || CONSTANTS.LAYOUT.MIND_MAP,
    theme: initial.theme?.template || initial.theme || 'default',
    themeConfig: initial.theme?.config || {},
    fit: true,
    readonly: options.readonly === true,
    enableCtrlKeyNodeSelection: true
  });
  const state = {
    dispose() {
      mind.destroy();
      shell.remove();
    },
    getData() {
      return mind.getData(true);
    }
  };
  active.set(host, state);

  if (options.editable !== false) {
    const templatePicker = button('模板库', '打开导图模板库', () => showTemplateGallery(shell, mind));
    const layoutPicker = select(layouts, mind.getLayout(), '导图结构', value => mind.setLayout(value));
    const themePicker = select(
      [
        ['default', '经典默认'],
        ...themeList.map(item => [item.value, item.name])
      ],
      mind.getTheme(),
      '主题样式',
      value => mind.setTheme(value)
    );
    const searchButton = button('⌕', '搜索节点', () => {
      const keyword = window.prompt('输入要查找的节点文字');
      if (keyword) mind.search.search(keyword);
    });
    const exportButton = button('导出', '导出为图片', () => mind.export('png', true, options.title || '思维导图'));
    const xmindButton = button('.xmind', '导出为 XMind 文件', () => mind.export('xmind', true, options.title || '思维导图'));
    const pdfButton = button('PDF', '导出为 PDF', () => mind.export('pdf', true, options.title || '思维导图'));
    tools.append(templatePicker, layoutPicker, themePicker, searchButton, exportButton, xmindButton, pdfButton);
  }
  tools.append(button('适配', '适配画布', () => mind.view.fit()));
  tools.append(button('全屏', '全屏展示', () => {
    if (document.fullscreenElement === shell) document.exitFullscreen();
    else shell.requestFullscreen?.();
  }));
  mind.on('data_change', () => {
    if (options.editable !== false) options.onChange?.(state.getData());
  });
  return state;
}

window.JerrySimpleMindMap = {
  createData: title => ({ root: node(title || '中心主题'), layout: CONSTANTS.LAYOUT.MIND_MAP, theme: { template: 'default', config: {} } }),
  renderData,
  clear,
  templates: templates.map(({ id, name }) => ({ id, name }))
};
