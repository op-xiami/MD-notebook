/* ============================================================
   app.js —— 核心交互
   ============================================================ */

(function () {
  'use strict';

  /* -------- 元素引用 -------- */
  const $ = (id) => document.getElementById(id);
  const listPage    = $('listPage');
  const editPage    = $('editPage');
  const notesList   = $('notesList');
  const listCount   = $('listCount');
  const emptyHint   = $('emptyHint');
  const searchInput = $('searchInput');
  const fabNew      = $('fabNew');
  const menuBtn     = $('menuBtn');

  const backBtn     = $('backBtn');
  const previewBtn  = $('previewBtn');
  const moreBtn     = $('moreBtn');
  const editorPane  = $('editorPane');
  const previewPane = $('previewPane');
  const editTitle   = $('editTitle');
  const editBody    = $('editBody');
  const previewTitle= $('previewTitle');
  const previewBody = $('previewBody');
  const wordCount   = $('wordCount');
  const saveStatus  = $('saveStatus');

  const sheet       = $('sheet');
  const sheetMask   = $('sheetMask');
  const deleteItem  = $('deleteItem');
  const fileInput   = $('fileInput');
  const toast       = $('toast');

  /* -------- 状态 -------- */
  const state = {
    notes: [],          // 当前列表快照
    currentId: null,    // 编辑中的笔记 id
    saveTimer: null,    // 自动保存 debounce
    searchTerm: '',
    isPreviewMode: false,
    fontSize: 'm',      // 's' | 'm' | 'l'
    longPressTimer: null,
    deletableNoteEl: null,
  };

  /* -------- 工具函数 -------- */
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  function formatTime(ts) {
    if (!ts) return '';
    const d = new Date(ts);
    const now = new Date();
    const isSameDay = d.toDateString() === now.toDateString();
    const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
    const isYesterday = d.toDateString() === yesterday.toDateString();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    if (isSameDay) return `今天 ${hh}:${mm}`;
    if (isYesterday) return `昨天 ${hh}:${mm}`;
    const daysAgo = Math.floor((now - d) / 86400000);
    if (daysAgo < 7) return `${daysAgo} 天前`;
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  function countWords(text) {
    if (!text) return 0;
    // 中文按字符数，英文按单词数
    const cn = (text.match(/[\u4e00-\u9fa5]/g) || []).length;
    const en = (text.replace(/[\u4e00-\u9fa5]/g, ' ').match(/[A-Za-z0-9]+/g) || []).length;
    return cn + en;
  }

  function showToast(msg, ms = 1800) {
    toast.textContent = msg;
    toast.hidden = false;
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => { toast.hidden = true; }, ms);
  }

  /* -------- 列表页渲染 -------- */
  function firstLineOf(body) {
    if (!body) return '';
    const line = body.trim().split('\n').find(l => l.trim()) || '';
    return line.replace(/^#+\s*/, '').slice(0, 60);
  }

  function renderList() {
    const q = state.searchTerm;
    const src = q
      ? state.notes.filter(n =>
          (n.title || '').toLowerCase().includes(q.toLowerCase()) ||
          (n.body  || '').toLowerCase().includes(q.toLowerCase()))
      : state.notes;

    listCount.textContent = `共 ${src.length} 篇`;
    notesList.innerHTML = '';

    if (src.length === 0) {
      emptyHint.hidden = false;
      // 搜索无结果时也复用空状态提示
      if (q) {
        emptyHint.querySelector('.empty-text').innerHTML = `没找到「${escapeHtml(q)}」`;
      } else {
        emptyHint.querySelector('.empty-text').innerHTML = '还没有笔记<br>点右下 + 开始写';
      }
      return;
    }
    emptyHint.hidden = true;

    const frag = document.createDocumentFragment();
    src.forEach(n => {
      const el = document.createElement('div');
      el.className = 'note';
      el.dataset.id = n.id;
      const title = n.title || firstLineOf(n.body) || '';
      const titleClass = title ? '' : 'untitled';
      const displayTitle = title || '未命名笔记';
      const preview = n.body
        ? escapeHtml(n.body.slice(0, 140)).replace(/\n/g, ' ')
        : '<span style="color:#c9b998">（空）</span>';
      el.innerHTML = `
        <div class="note-title ${titleClass}">${escapeHtml(displayTitle)}</div>
        <div class="note-preview">${preview}</div>
        <div class="note-meta">${formatTime(n.updatedAt)}</div>
        <button class="note-delete" data-del="${n.id}">删除</button>
      `;
      frag.appendChild(el);
    });
    notesList.appendChild(frag);
  }

  /* -------- 加载笔记列表 -------- */
  async function loadNotes() {
    state.notes = await DB.all();
    renderList();
  }

  /* -------- 事件：搜索 -------- */
  searchInput.addEventListener('input', (e) => {
    state.searchTerm = e.target.value.trim();
    renderList();
  });

  /* -------- 事件：点击列表 -------- */
  notesList.addEventListener('click', (e) => {
    // 点击删除按钮
    const delBtn = e.target.closest('[data-del]');
    if (delBtn) {
      e.stopPropagation();
      handleDeleteNote(delBtn.dataset.del);
      return;
    }
    // 点击笔记项
    const noteEl = e.target.closest('.note');
    if (!noteEl) return;
    // 如果当前处于长按删除状态，点击其他区域取消
    if (state.deletableNoteEl && state.deletableNoteEl !== noteEl) {
      clearDeletable();
      return;
    }
    if (noteEl.classList.contains('deletable')) return; // 展开状态不进入
    window.__APP__.openEdit(noteEl.dataset.id);
  });

  /* -------- 事件：长按删除 -------- */
  function clearDeletable() {
    if (state.deletableNoteEl) {
      state.deletableNoteEl.classList.remove('deletable');
      state.deletableNoteEl = null;
    }
  }

  notesList.addEventListener('touchstart', (e) => {
    const noteEl = e.target.closest('.note');
    if (!noteEl) return;
    state.longPressTimer = setTimeout(() => {
      clearDeletable();
      noteEl.classList.add('deletable');
      state.deletableNoteEl = noteEl;
    }, 550);
  }, { passive: true });

  notesList.addEventListener('touchend', () => clearTimeout(state.longPressTimer));
  notesList.addEventListener('touchmove', () => clearTimeout(state.longPressTimer));

  async function handleDeleteNote(id) {
    if (!confirm('确定删除这条笔记？删除后不可恢复。')) {
      clearDeletable();
      return;
    }
    await DB.remove(id);
    clearDeletable();
    await loadNotes();
    showToast('已删除');
  }

  /* -------- 挂到全局，给后续段用 -------- */
  window.__APP__ = {
    state, loadNotes, renderList,
    escapeHtml, countWords, formatTime, showToast, clearDeletable,
  };

})();

/* ============================================================
   app.js —— 4b：编辑页 + 自动保存 + 预览
   ============================================================ */
(function () {
  'use strict';
  const A = window.__APP__;
  const $ = (id) => document.getElementById(id);

  const listPage    = $('listPage');
  const editPage    = $('editPage');
  const editorPane  = $('editorPane');
  const previewPane = $('previewPane');
  const editTitle   = $('editTitle');
  const editBody    = $('editBody');
  const previewTitle= $('previewTitle');
  const previewBody = $('previewBody');
  const wordCount   = $('wordCount');
  const saveStatus  = $('saveStatus');
  const backBtn     = $('backBtn');
  const previewBtn  = $('previewBtn');
  const fabNew      = $('fabNew');

  /* -------- marked 配置 -------- */
  if (window.marked) {
    marked.setOptions({
      breaks: true,      // 单换行也换行（更符合手机记事本习惯）
      gfm: true,         // 支持表格、任务列表等
      headerIds: false,  // 不生成 id，避免 XSS
      mangle: false,
    });
  }

  /* -------- 打开编辑页 -------- */
  async function openEdit(id) {
    let note;
    if (id) {
      note = await DB.get(id);
      if (!note) { A.showToast('笔记不存在'); return; }
    } else {
      // 新建
      const now = Date.now();
      note = { id: null, title: '', body: '', createdAt: now, updatedAt: now };
    }
    A.state.currentId = id || null;
    A.state.isPreviewMode = false;

    editTitle.value = note.title || '';
    editBody.value  = note.body  || '';
    updateWordCount();
    saveStatus.textContent = id ? '已保存' : '未保存';
    previewBtn.textContent = '预览';
    editorPane.hidden = false;
    previewPane.hidden = true;

    listPage.hidden = true;
    editPage.hidden = false;
    // 新建时聚焦标题；已存在则聚焦正文尾部
    setTimeout(() => {
      if (!id) editTitle.focus();
      else {
        editBody.focus();
        editBody.setSelectionRange(editBody.value.length, editBody.value.length);
      }
    }, 60);
  }

  function closeEdit() {
    editPage.hidden = true;
    listPage.hidden = false;
    A.state.currentId = null;
    A.state.isPreviewMode = false;
    A.loadNotes();
  }

  /* -------- 自动保存（debounce 600ms） -------- */
  function scheduleSave() {
    saveStatus.textContent = '保存中…';
    clearTimeout(A.state.saveTimer);
    A.state.saveTimer = setTimeout(doSave, 600);
  }

  async function doSave() {
    const title = editTitle.value.trim();
    const body  = editBody.value;
    // 双空视为未保存
    if (!title && !body.trim()) {
      saveStatus.textContent = '未保存';
      return;
    }
    if (A.state.currentId) {
      await DB.update(A.state.currentId, { title, body });
    } else {
      const created = await DB.create({ title, body });
      A.state.currentId = created.id;
    }
    saveStatus.textContent = '已保存 ' + A.formatTime(Date.now());
  }

  /* -------- 字数统计 -------- */
  function updateWordCount() {
    const t = editTitle.value + '\n' + editBody.value;
    wordCount.textContent = `${A.countWords(t)} 字`;
  }

  /* -------- 预览渲染 -------- */
  function renderPreview() {
    const title = editTitle.value.trim() || '未命名笔记';
    previewTitle.textContent = title;
    const md = editBody.value || '';
    let html;
    try {
      html = window.marked ? marked.parse(md) : `<pre>${A.escapeHtml(md)}</pre>`;
    } catch (e) {
      html = `<pre style="color:#a4462b">预览出错：${A.escapeHtml(e.message)}</pre>`;
    }
    // 简单 XSS 防护：移除 <script>、on* 事件、javascript:
    html = html
      .replace(/<script[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
      .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
      .replace(/javascript:/gi, '');
    previewBody.innerHTML = html;
  }

  /* -------- 事件绑定 -------- */
  editTitle.addEventListener('input', () => { updateWordCount(); scheduleSave(); });
  editBody.addEventListener('input',  () => { updateWordCount(); scheduleSave(); });

  // 离开页面前强制保存一次
  window.addEventListener('beforeunload', () => {
    clearTimeout(A.state.saveTimer);
    doSave();
  });

  backBtn.addEventListener('click', async () => {
    clearTimeout(A.state.saveTimer);
    await doSave();
    closeEdit();
  });

  previewBtn.addEventListener('click', () => {
    A.state.isPreviewMode = !A.state.isPreviewMode;
    if (A.state.isPreviewMode) {
      renderPreview();
      editorPane.hidden = true;
      previewPane.hidden = false;
      previewBtn.textContent = '编辑';
    } else {
      editorPane.hidden = false;
      previewPane.hidden = true;
      previewBtn.textContent = '预览';
    }
  });

  fabNew.addEventListener('click', () => openEdit(null));

  /* -------- 挂到全局 -------- */
  A.openEdit = openEdit;
  A.closeEdit = closeEdit;
  A.doSave = doSave;
})();

/* ============================================================
   app.js —— 4c：菜单 + 导入导出 + 字体大小
   ============================================================ */
(function () {
  'use strict';
  const A = window.__APP__;
  const $ = (id) => document.getElementById(id);

  const menuBtn    = $('menuBtn');
  const moreBtn    = $('moreBtn');
  const sheet      = $('sheet');
  const sheetMask  = $('sheetMask');
  const deleteItem = $('deleteItem');
  const fileInput  = $('fileInput');

  const FONT_KEY = 'md-notebook:fontSize';

  /* -------- 字体大小 -------- */
  function applyFontSize(size) {
    document.body.classList.remove('font-s', 'font-m', 'font-l');
    document.body.classList.add('font-' + size);
    A.state.fontSize = size;
    try { localStorage.setItem(FONT_KEY, size); } catch (e) {}
  }

  function loadFontSize() {
    let size = 'm';
    try { size = localStorage.getItem(FONT_KEY) || 'm'; } catch (e) {}
    if (!['s', 'm', 'l'].includes(size)) size = 'm';
    applyFontSize(size);
  }

  function cycleFontSize() {
    const order = ['s', 'm', 'l'];
    const idx = order.indexOf(A.state.fontSize);
    const next = order[(idx + 1) % order.length];
    applyFontSize(next);
    const label = { s: '小', m: '中', l: '大' }[next];
    A.showToast('字体：' + label);
  }

  /* -------- 弹层显隐 -------- */
  function openSheet(fromEdit) {
    // 编辑页才显示"删除当前笔记"
    deleteItem.hidden = !(fromEdit && A.state.currentId);
    sheet.classList.remove('hidden');
    sheetMask.classList.remove('hidden');
  }

  function closeSheet() {
    sheet.classList.add('hidden');
    sheetMask.classList.add('hidden');
  }

  menuBtn.addEventListener('click', () => openSheet(false));
  moreBtn.addEventListener('click', () => openSheet(true));
  sheetMask.addEventListener('click', closeSheet);

  /* -------- 弹层动作分发 -------- */
  sheet.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    closeSheet();

    if (action === 'cancel') return;

    if (action === 'fontsize') {
      cycleFontSize();
      return;
    }

    if (action === 'export') {
      await handleExport();
      return;
    }

    if (action === 'import') {
      fileInput.click();
      return;
    }

    if (action === 'delete') {
      await handleDeleteCurrent();
      return;
    }
  });

  /* -------- 导出 -------- */
  async function handleExport() {
    try {
      const payload = await DB.exportAll();
      const json = JSON.stringify(payload, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url  = URL.createObjectURL(blob);
      const d = new Date();
      const stamp = d.getFullYear() +
        String(d.getMonth() + 1).padStart(2, '0') +
        String(d.getDate()).padStart(2, '0') + '-' +
        String(d.getHours()).padStart(2, '0') +
        String(d.getMinutes()).padStart(2, '0');
      const a = document.createElement('a');
      a.href = url;
      a.download = `md-notebook-${stamp}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      A.showToast(`已导出 ${payload.notes.length} 篇`);
    } catch (e) {
      A.showToast('导出失败：' + e.message, 3000);
    }
  }

  /* -------- 导入 -------- */
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    fileInput.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.notes)) {
        throw new Error('文件格式不对');
      }
      const count = data.notes.length;
      if (!confirm(`将导入 ${count} 篇笔记（同 id 会覆盖）。继续？`)) return;
      const n = await DB.importJSON(data);
      await A.loadNotes();
      A.showToast(`已导入 ${n} 篇`);
    } catch (err) {
      A.showToast('导入失败：' + err.message, 3000);
    }
  });

  /* -------- 删除当前笔记 -------- */
  async function handleDeleteCurrent() {
    if (!A.state.currentId) return;
    if (!confirm('确定删除这条笔记？删除后不可恢复。')) return;
    await DB.remove(A.state.currentId);
    A.state.currentId = null;
    A.closeEdit();
    A.showToast('已删除');
  }

  /* -------- 启动 -------- */
  loadFontSize();
  A.loadNotes();

})();
