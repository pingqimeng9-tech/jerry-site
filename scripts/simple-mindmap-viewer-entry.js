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
    if (file.size > 1024 * 1024) {
      window.alert('图片大小请控制在 1 MB 以内，以免导图文件过大。');
      return;
    }
    if (!file.type.startsWith('image/')) {
      window.alert('请选择图片文件。');
      return;
    }
    const reader = new FileReader();
    reader.addEventListener('error', () => window.alert('读取图片失败，请重新选择。'));
    reader.addEventListener('load', () => {
      const image = new Image();
      image.addEventListener('error', () => window.alert('无法打开所选图片。'));
      image.addEventListener('load', () => {
        selected.forEach(node => {
          mind.execCommand('SET_NODE_IMAGE', node, {
            url: reader.result,
            title: file.name,
            width: image.naturalWidth,
            height: image.naturalHeight
          });
        });
      });
      image.src = String(reader.result);
    });
    reader.readAsDataURL(file);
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
  const bar = document.createElement('div');
  bar.className = 'jx-head jx-simple-head';
  const title = document.createElement('div');
  title.className = 'jx-file-title';
  title.textContent = options.title || '思维导图';
  const tools = document.createElement('div');
  tools.className = 'jx-controls jx-simple-tools';
  const stage = document.createElement('div');
  stage.className = 'jx-simple-stage';
  const mobileActions = document.createElement('nav');
  mobileActions.className = 'jx-simple-actions';
  mobileActions.setAttribute('aria-label', '导图编辑工具');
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
    const selectedCount = document.createElement('span');
    selectedCount.className = 'jx-selection-count';
    selectedCount.textContent = '未选择节点';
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
      showPanel(shell, '更多编辑工具', grid);
      refreshSelection();
    };
    const moreButton = button('更多', '打开更多编辑工具', openMoreTools);
    const desktopMoreButton = button('操作', '打开更多编辑工具', openMoreTools);
    const selectButtons = [parentButton, childButton, siblingButton, deleteButton];
    const refreshSelection = (nodes = mind.renderer.activeNodeList) => {
      const count = nodes.length;
      selectedCount.textContent = count ? `已选 ${count} 个节点` : '未选择节点';
      selectButtons.forEach(el => { el.disabled = count === 0; });
      const moreItems = shell.querySelectorAll('.jx-action-grid-button');
      moreItems.forEach(el => {
        if (['节点属性', '插入图片', '添加概要', '关联线', '展开/折叠'].includes(el.textContent)) {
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
      button('撤销', '撤销上一步', () => mind.execCommand('BACK')),
      button('重做', '重做上一步', () => mind.execCommand('FORWARD')),
      button('子节点', '添加子节点', () => {
        if (mind.renderer.activeNodeList.length) mind.execCommand('INSERT_CHILD_NODE');
      }),
      button('同级', '添加同级节点', () => {
        if (mind.renderer.activeNodeList.length) mind.execCommand('INSERT_NODE');
      }),
      button('删除', '删除所选节点', () => {
        if (mind.renderer.activeNodeList.length) mind.execCommand('REMOVE_NODE');
      }),
      moreButton
    );
    mobileActions.addEventListener('click', event => {
      const target = event.target.closest('button');
      if (target && ['子节点', '同级', '删除'].includes(target.textContent)) refreshSelection();
    });
    refreshSelection();
    shell.append(mobileActions);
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
