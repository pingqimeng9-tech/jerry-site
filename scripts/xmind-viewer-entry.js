import MindElixir from 'mind-elixir';
import { convertXmindToMindElixir, importXMindFile } from '@mind-elixir/import-xmind';
import 'mind-elixir/style.css';
import './xmind-viewer.css';

const activeViewers = new WeakMap();

function button(label, title, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'jx-control';
  element.textContent = label;
  element.title = title;
  element.setAttribute('aria-label', title);
  element.addEventListener('click', action);
  return element;
}

function clear(host) {
  const current = activeViewers.get(host);
  if (current) current.dispose();
  activeViewers.delete(host);
  host.replaceChildren();
}

async function renderData(data, host, options = {}) {
  clear(host);
  const shell = document.createElement('section');
  shell.className = 'jx-shell';
  if (options.preview) shell.classList.add('jx-shell-preview');
  if (options.editor) shell.classList.add('jx-shell-editor');
  const head = document.createElement('div');
  head.className = 'jx-head';
  const title = document.createElement('div');
  title.className = 'jx-file-title';
  title.textContent = options.title || 'XMind';
  const controls = document.createElement('div');
  controls.className = 'jx-controls';
  const map = document.createElement('div');
  map.className = 'jx-map';
  head.append(title, controls);
  shell.append(head, map);
  host.append(shell);

  let mind = null;
  const centerAfterResize = () => {
    if (mind) requestAnimationFrame(() => mind && mind.scaleFit());
  };
  document.addEventListener('fullscreenchange', centerAfterResize);
  const state = {
    dispose() {
      if (mind) mind.destroy();
      mind = null;
      document.removeEventListener('fullscreenchange', centerAfterResize);
      shell.remove();
    },
    getData() {
      return mind && mind.getData();
    }
  };
  activeViewers.set(host, state);

  controls.append(
    button('−', '缩小', () => mind && mind.scale(mind.scaleVal - 0.1)),
    button('+', '放大', () => mind && mind.scale(mind.scaleVal + 0.1)),
    button('⌖', '适配画布', () => mind && mind.scaleFit())
  );
  if (!options.preview) {
    controls.append(button('⛶', '全屏展示', () => {
      if (document.fullscreenElement === shell) document.exitFullscreen();
      else if (shell.requestFullscreen) shell.requestFullscreen();
    }));
  }

  mind = new MindElixir({
    el: map,
    direction: data.direction ?? MindElixir.SIDE,
    editable: options.editable === true,
    contextMenu: options.editable === true,
    toolBar: options.editable === true,
    keypress: options.editable === true,
    theme: data.theme || MindElixir.DARK_THEME,
    scaleMin: 0.25,
    scaleMax: 2
  });
  const error = await mind.init(data);
  if (error) {
    state.dispose();
    throw error;
  }
  mind.scaleFit();
  if (options.editable && typeof options.onChange === 'function') {
    mind.bus.addListener('operation', () => options.onChange(state.getData()));
  }
  return state;
}

async function importFile(file) {
  const sheets = await importXMindFile(file);
  if (!sheets.length) throw new Error('这个 XMind 文件没有可导入的工作表');
  return { data: convertXmindToMindElixir(sheets[0]), sheetCount: sheets.length };
}

async function renderFile(file, host, options = {}) {
  clear(host);
  const sheets = await importXMindFile(file);
  if (!sheets.length) throw new Error('这个 XMind 文件没有可显示的工作表');

  const shell = document.createElement('section');
  shell.className = 'jx-shell';
  if (options.preview) shell.classList.add('jx-shell-preview');
  const head = document.createElement('div');
  head.className = 'jx-head';
  const title = document.createElement('div');
  title.className = 'jx-file-title';
  title.textContent = options.title || file.name.replace(/\.xmind$/i, '') || 'XMind';
  const tabs = document.createElement('div');
  tabs.className = 'jx-tabs';
  const controls = document.createElement('div');
  controls.className = 'jx-controls';
  const map = document.createElement('div');
  map.className = 'jx-map';
  head.append(title, tabs, controls);
  shell.append(head, map);
  host.append(shell);

  let mind = null;
  let activeIndex = -1;
  const tabButtons = [];
  const state = {
    dispose() {
      if (mind) mind.destroy();
      mind = null;
      document.removeEventListener('fullscreenchange', centerAfterResize);
      shell.remove();
    }
  };
  function centerAfterResize() {
    if (mind) requestAnimationFrame(() => mind && mind.scaleFit());
  }
  document.addEventListener('fullscreenchange', centerAfterResize);
  activeViewers.set(host, state);

  controls.append(
    button('−', '缩小', () => mind && mind.scale(mind.scaleVal - 0.1)),
    button('+', '放大', () => mind && mind.scale(mind.scaleVal + 0.1)),
    button('⌖', '适配画布', () => mind && mind.scaleFit())
  );
  if (!options.preview) {
    controls.append(button('⛶', '全屏展示', () => {
      if (document.fullscreenElement === shell) document.exitFullscreen();
      else if (shell.requestFullscreen) shell.requestFullscreen();
    }));
  }

  async function selectSheet(index) {
    activeIndex = index;
    tabButtons.forEach((tab, i) => tab.classList.toggle('active', i === index));
    if (mind) mind.destroy();
    mind = new MindElixir({
      el: map,
      direction: MindElixir.SIDE,
      editable: false,
      contextMenu: false,
      toolBar: false,
      keypress: false,
      theme: MindElixir.DARK_THEME,
      scaleMin: 0.25,
      scaleMax: 2
    });
    const error = await mind.init(convertXmindToMindElixir(sheets[index]));
    if (error) throw error;
    mind.scaleFit();
  }

  sheets.forEach((sheet, index) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'jx-tab';
    tab.textContent = sheet.title || `工作表 ${index + 1}`;
    tab.addEventListener('click', () => selectSheet(index).catch(error => {
      const message = document.createElement('div');
      message.className = 'jx-error';
      message.textContent = '无法显示此工作表：' + error.message;
      map.replaceChildren(message);
    }));
    tabButtons.push(tab);
    tabs.append(tab);
  });
  tabs.hidden = sheets.length < 2;
  await selectSheet(0);
  return { sheets: sheets.map(sheet => sheet.title || ''), clear: () => clear(host) };
}

async function renderUrl(url, host, options = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`XMind 文件加载失败（HTTP ${response.status}）`);
  const blob = await response.blob();
  const name = decodeURIComponent((url.split('/').pop() || 'map.xmind').split('?')[0]);
  return renderFile(new File([blob], name, { type: blob.type || 'application/zip' }), host, options);
}

window.JerryXMind = {
  createData: title => MindElixir.new(title || '中心主题'),
  renderData,
  renderFile,
  renderUrl,
  importFile,
  clear
};
