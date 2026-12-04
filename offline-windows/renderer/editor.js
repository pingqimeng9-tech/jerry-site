(() => {
  const elements = Object.fromEntries([
    'articleList', 'articleSearch', 'title', 'category', 'date', 'slug', 'tags',
    'excerpt', 'cover', 'markdown', 'markdownPreview', 'saveState', 'wordCount',
    'toast', 'deleteArticle', 'previewArticle', 'saveDraft', 'publishArticle',
    'newArticle', 'editMode', 'previewMode', 'mediaFiles', 'dropHint', 'contentFormat',
    'xmindEditor', 'canvasEditor', 'visualFullscreen'
    , 'openMediaLibrary', 'mediaLibrary', 'closeMediaLibrary', 'mediaSearch', 'mediaGrid'
  ].map(id => [id, document.getElementById(id)]));

  let posts = [];
  let currentId = '';
  let dirty = false;
  let toastTimer;
  let format = 'markdown';
  let xmindData = null;
  let canvasData = null;
  let xmindInstance = null;
  let canvasInstance = null;
  let formatGeneration = 0;

  async function request(url, options) {
    const response = await fetch(url, options);
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`本地服务返回了无效响应（${response.status}）`);
    }
    if (!response.ok || data.ok === false) throw new Error(data.error || `请求失败（${response.status}）`);
    return data;
  }

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => elements.toast.classList.remove('show'), 2600);
  }

  function setDirty(value) {
    dirty = value;
    elements.saveState.textContent = value ? '未保存修改' : '已保存到本机';
  }

  function clearVisualEditors() {
    if (typeof xmindInstance?.dispose === 'function') xmindInstance.dispose();
    if (typeof canvasInstance?.dispose === 'function') canvasInstance.dispose();
    xmindInstance = null;
    canvasInstance = null;
    window.JerrySimpleMindMap?.clear(elements.xmindEditor);
    elements.xmindEditor.replaceChildren();
    elements.canvasEditor.replaceChildren();
  }

  async function applyFormat() {
    const generation = ++formatGeneration;
    clearVisualEditors();
    const isMarkdown = format === 'markdown';
    const isXmind = format === 'xmind';
    const isCanvas = format === 'canvas';
    elements.markdown.hidden = !isMarkdown;
    elements.markdownPreview.hidden = true;
    elements.xmindEditor.hidden = !isXmind;
    elements.canvasEditor.hidden = !isCanvas;
    elements.visualFullscreen.hidden = !isXmind && !isCanvas;
    document.querySelector('.writing-tools').hidden = !isMarkdown;
    document.getElementById('dropHint').hidden = !isMarkdown;
    document.querySelector('.mode-switch').hidden = !isMarkdown;

    if (isXmind) {
      if (!window.JerrySimpleMindMap) {
        elements.xmindEditor.textContent = '思维导图组件加载失败';
        return;
      }
      if (!xmindData) xmindData = window.JerrySimpleMindMap.createData(elements.title.value.trim() || '中心主题');
      const instance = await window.JerrySimpleMindMap.renderData(xmindData, elements.xmindEditor, {
        editable: true,
        title: elements.title.value.trim() || '思维导图',
        onChange: data => {
          xmindData = data;
          setDirty(true);
        }
      });
      if (generation !== formatGeneration) instance.dispose();
      else xmindInstance = instance;
    } else if (isCanvas) {
      if (!window.JerryInfiniteBoard) {
        elements.canvasEditor.textContent = '无限画布组件加载失败';
        return;
      }
      if (!canvasData) canvasData = window.JerryInfiniteBoard.createData(elements.title.value.trim() || '我的事业走向');
      const instance = window.JerryInfiniteBoard.renderData(canvasData, elements.canvasEditor, {
        editable: true,
        title: elements.title.value.trim() || '无限画布',
        onChange: data => {
          canvasData = data;
          setDirty(true);
        }
      });
      if (generation !== formatGeneration) instance.dispose();
      else canvasInstance = instance;
    }
  }

  function escapeHtml(value) {
    return String(value || '').replace(/[&<>"']/g, char => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[char]);
  }

  function renderList() {
    const query = elements.articleSearch.value.trim().toLowerCase();
    const visible = posts.filter(post => [
      post.title, post.excerpt, post.category
    ].some(value => String(value || '').toLowerCase().includes(query)));

    if (!visible.length) {
      elements.articleList.innerHTML = '<div class="empty-list">还没有匹配的本地文章。<br>点击右上角 ＋ 开始写作。</div>';
      return;
    }
    elements.articleList.replaceChildren(...visible.map(post => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = `article-item${post.id === currentId ? ' active' : ''}`;
      const title = document.createElement('strong');
      title.textContent = post.title || '无标题';
      const meta = document.createElement('small');
      const formatLabel = post.format === 'xmind' ? ' · XMind' : post.format === 'canvas' ? ' · 无限画布' : '';
      meta.textContent = `${post.date || ''} · ${post.status === 'draft' ? '草稿' : '已发布'}${formatLabel}${post.category ? ` · ${post.category}` : ''}`;
      if (post.status === 'draft') meta.classList.add('status-draft');
      button.append(title, meta);
      button.addEventListener('click', () => openPost(post.id));
      return button;
    }));
  }

  function resetForm(post = {}) {
    currentId = post.id || '';
    format = post.format === 'xmind' ? 'xmind' : post.format === 'canvas' ? 'canvas' : 'markdown';
    xmindData = post.xmindData || null;
    canvasData = post.canvasData || null;
    elements.contentFormat.value = format;
    elements.title.value = post.title || '';
    elements.category.value = post.category || '';
    elements.date.value = post.date || new Date().toISOString().slice(0, 10);
    elements.slug.value = post.slug || '';
    elements.tags.value = Array.isArray(post.tags) ? post.tags.join(', ') : '';
    elements.excerpt.value = post.excerpt || '';
    elements.cover.value = post.cover || '';
    elements.markdown.value = post.markdown || '';
    elements.deleteArticle.hidden = !currentId;
    elements.previewArticle.disabled = !currentId;
    elements.markdownPreview.hidden = true;
    elements.markdown.hidden = false;
    elements.editMode.classList.add('selected');
    elements.previewMode.classList.remove('selected');
    applyFormat();
    updateWordCount();
    setDirty(false);
    renderList();
  }

  async function openPost(id) {
    if (dirty && !window.confirm('当前修改尚未保存，确定切换文章吗？')) return;
    try {
      const data = await request(`/api/post?id=${encodeURIComponent(id)}`);
      resetForm(data.post);
      history.replaceState(null, '', `/offline/editor.html?id=${encodeURIComponent(id)}`);
    } catch (error) {
      showToast(error.message);
    }
  }

  async function refreshPosts() {
    const data = await request('/api/admin/posts');
    posts = data.posts;
    renderList();
    return posts;
  }

  function collectForm(status) {
    const title = elements.title.value.trim();
    if (!title) throw new Error('请先填写文章标题');
    if (xmindInstance?.getData) xmindData = xmindInstance.getData();
    if (canvasInstance?.getData) canvasData = canvasInstance.getData();
    return {
      id: currentId,
      title,
      category: elements.category.value.trim(),
      date: elements.date.value,
      slug: elements.slug.value.trim(),
      tags: elements.tags.value.split(',').map(tag => tag.trim()).filter(Boolean),
      excerpt: elements.excerpt.value.trim(),
      cover: elements.cover.value.trim(),
      markdown: elements.markdown.value,
      format,
      xmindData: format === 'xmind' ? xmindData : null,
      canvasData: format === 'canvas' ? canvasData : null,
      status
    };
  }

  async function save(status) {
    try {
      const result = await request('/api/post/save', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(collectForm(status))
      });
      currentId = result.id;
      history.replaceState(null, '', `/offline/editor.html?id=${encodeURIComponent(currentId)}`);
      await refreshPosts();
      const saved = await request(`/api/post?id=${encodeURIComponent(currentId)}`);
      resetForm(saved.post);
      showToast(status === 'draft' ? '草稿已保存在本机' : '文章已发布到本地 Blog');
    } catch (error) {
      showToast(error.message);
    }
  }

  function updateWordCount() {
    const text = elements.markdown.value;
    const matches = text.match(/[\u4e00-\u9fff]|[A-Za-z0-9]+/g) || [];
    elements.wordCount.textContent = `${matches.length} 字`;
  }

  function insertAtCursor(text) {
    const start = elements.markdown.selectionStart;
    const end = elements.markdown.selectionEnd;
    const before = start > 0 && elements.markdown.value[start - 1] !== '\n' ? '\n' : '';
    const after = end < elements.markdown.value.length && elements.markdown.value[end] !== '\n' ? '\n' : '';
    elements.markdown.setRangeText(`${before}${text}${after}`, start, end, 'end');
    elements.markdown.dispatchEvent(new Event('input', { bubbles: true }));
    showEditor();
  }

  async function uploadMedia(file) {
    const response = await fetch(`/api/media/upload?name=${encodeURIComponent(file.name)}`, {
      method: 'POST',
      headers: { 'Content-Type': file.type || 'application/octet-stream' },
      body: file
    });
    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error(`本地服务返回了无效响应（${response.status}）`);
    }
    if (!response.ok || data.ok === false) throw new Error(data.error || `上传失败（${response.status}）`);

    if (data.kind === 'image') {
      const alt = file.name.replace(/[\]\r\n]/g, '').trim() || '本地图片';
      insertAtCursor(`![${alt}](${data.url})`);
    } else {
      insertAtCursor(`<video controls preload="metadata" src="${data.url}"></video>`);
    }
    showToast(`${data.kind === 'image' ? '图片' : '视频'}已保存到本机并插入正文`);
  }

  async function uploadFiles(files) {
    const accepted = Array.from(files);
    if (!accepted.length) return;
    for (const file of accepted) {
      try {
        await uploadMedia(file);
      } catch (error) {
        showToast(`${file.name}：${error.message}`);
        return;
      }
    }
  }

  function showPreview() {
    if (!window.marked || typeof window.marked.parse !== 'function') {
      showToast('Markdown 预览组件不可用');
      return;
    }
    elements.markdownPreview.innerHTML = window.marked.parse(elements.markdown.value || '（正文为空）');
    elements.markdownPreview.hidden = false;
    elements.markdown.hidden = true;
    elements.previewMode.classList.add('selected');
    elements.editMode.classList.remove('selected');
  }

  function showEditor() {
    elements.markdownPreview.hidden = true;
    elements.markdown.hidden = false;
    elements.editMode.classList.add('selected');
    elements.previewMode.classList.remove('selected');
    elements.markdown.focus();
  }

  async function renderMediaLibrary() {
    const data = await request('/api/media/library');
    const query = elements.mediaSearch.value.trim().toLowerCase();
    const images = data.images.filter(image =>
      `${image.name} ${image.usedBy.join(' ')}`.toLowerCase().includes(query)
    );
    if (!images.length) {
      elements.mediaGrid.innerHTML = '<div class="media-empty">还没有可复用的本地图片。可以先添加图片，保存到文章后就会出现在这里。</div>';
      return;
    }

    elements.mediaGrid.replaceChildren(...images.map(image => {
      const card = document.createElement('div');
      card.className = 'media-card';
      const preview = document.createElement('img');
      preview.src = image.url;
      preview.alt = image.name;
      preview.loading = 'lazy';
      const info = document.createElement('div');
      info.className = 'media-card-info';
      const name = document.createElement('div');
      name.className = 'media-card-name';
      name.title = image.name;
      name.textContent = image.name;
      const usedBy = document.createElement('div');
      usedBy.className = 'media-card-used';
      usedBy.textContent = image.usedBy.length ? `已用于：${image.usedBy.slice(0, 2).join('、')}` : '已保存到本机';
      const actions = document.createElement('div');
      actions.className = 'media-card-actions';
      const insert = document.createElement('button');
      insert.type = 'button';
      insert.className = 'button';
      insert.textContent = '插入正文';
      insert.addEventListener('click', () => {
        insertAtCursor(`![${image.name.replace(/[\]\r\n]/g, '')}](${image.url})`);
        elements.mediaLibrary.close();
      });
      const cover = document.createElement('button');
      cover.type = 'button';
      cover.className = 'button';
      cover.textContent = '设为封面';
      cover.addEventListener('click', () => {
        elements.cover.value = image.url;
        elements.cover.dispatchEvent(new Event('input', { bubbles: true }));
        elements.mediaLibrary.close();
      });
      actions.append(insert, cover);
      info.append(name, usedBy, actions);
      card.append(preview, info);
      return card;
    }));
  }

  elements.newArticle.addEventListener('click', () => {
    if (dirty && !window.confirm('当前修改尚未保存，确定新建文章吗？')) return;
    resetForm();
    history.replaceState(null, '', '/offline/editor.html');
    elements.title.focus();
  });
  elements.saveDraft.addEventListener('click', () => save('draft'));
  elements.publishArticle.addEventListener('click', () => save('published'));
  elements.articleSearch.addEventListener('input', renderList);
  elements.mediaFiles.addEventListener('change', () => {
    uploadFiles(elements.mediaFiles.files);
    elements.mediaFiles.value = '';
  });
  elements.openMediaLibrary.addEventListener('click', async () => {
    try {
      elements.mediaSearch.value = '';
      await renderMediaLibrary();
      elements.mediaLibrary.showModal();
    } catch (error) {
      showToast(`无法读取本地图片库：${error.message}`);
    }
  });
  elements.closeMediaLibrary.addEventListener('click', () => elements.mediaLibrary.close());
  elements.mediaSearch.addEventListener('input', () => {
    renderMediaLibrary().catch(error => showToast(error.message));
  });
  elements.mediaLibrary.addEventListener('click', event => {
    if (event.target === elements.mediaLibrary) elements.mediaLibrary.close();
  });
  elements.editMode.addEventListener('click', showEditor);
  elements.previewMode.addEventListener('click', showPreview);
  elements.previewArticle.addEventListener('click', () => {
    const post = posts.find(item => item.id === currentId);
    if (post) location.href = `/p/${encodeURIComponent(post.slug || post.id.split('_').pop())}`;
  });
  elements.deleteArticle.addEventListener('click', async () => {
    if (!currentId || !window.confirm('删除这篇离线副本？线上文章不会被修改。此操作无法撤销。')) return;
    try {
      await request('/api/post/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: currentId })
      });
      await refreshPosts();
      resetForm();
      history.replaceState(null, '', '/offline/editor.html');
      showToast('本地文章已删除');
    } catch (error) {
      showToast(error.message);
    }
  });

  for (const field of [elements.title, elements.category, elements.date, elements.slug, elements.tags, elements.excerpt, elements.cover, elements.markdown]) {
    field.addEventListener('input', () => {
      setDirty(true);
      if (field === elements.markdown) updateWordCount();
    });
  }
  elements.contentFormat.addEventListener('change', () => {
    format = elements.contentFormat.value;
    setDirty(true);
    applyFormat();
  });
  elements.visualFullscreen.addEventListener('click', async () => {
    const host = format === 'xmind' ? elements.xmindEditor : format === 'canvas' ? elements.canvasEditor : null;
    if (!host) return;
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await host.requestFullscreen();
    } catch (error) {
      showToast(`无法进入全屏：${error.message}`);
    }
  });
  document.addEventListener('fullscreenchange', () => {
    elements.visualFullscreen.textContent = document.fullscreenElement ? '退出全屏' : '全屏画布';
  });
  const writingArea = document.querySelector('.writing-area');
  writingArea.addEventListener('dragover', event => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    writingArea.classList.add('is-dragging');
  });
  writingArea.addEventListener('dragleave', event => {
    if (!writingArea.contains(event.relatedTarget)) writingArea.classList.remove('is-dragging');
  });
  writingArea.addEventListener('drop', event => {
    if (!Array.from(event.dataTransfer.types).includes('Files')) return;
    event.preventDefault();
    writingArea.classList.remove('is-dragging');
    uploadFiles(event.dataTransfer.files);
  });
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      save('draft');
    }
  });
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = '';
  });

  (async () => {
    try {
      await refreshPosts();
      const initialId = new URLSearchParams(location.search).get('id');
      if (initialId) await openPost(initialId);
      else resetForm();
    } catch (error) {
      showToast(`无法读取本地文章：${error.message}`);
      elements.saveState.textContent = '本地存储不可用';
    }
  })();
})();
