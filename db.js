/* ============================================================
   db.js —— IndexedDB 数据层
   所有笔记本地存储，不联网、不上传。
   ============================================================ */

const DB = (() => {
  const DB_NAME = 'md_notebook';
  const DB_VERSION = 1;
  const STORE = 'notes';

  let dbInstance = null;

  /** 打开数据库（首次会自动建表） */
  function open() {
    if (dbInstance) return Promise.resolve(dbInstance);
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const store = db.createObjectStore(STORE, { keyPath: 'id' });
          store.createIndex('updatedAt', 'updatedAt', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      req.onsuccess = () => { dbInstance = req.result; resolve(dbInstance); };
      req.onerror = () => reject(req.error);
    });
  }

  /** 生成短 id（时间戳 + 随机） */
  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  /** 事务辅助 */
  function tx(mode) {
    return open().then(db => db.transaction(STORE, mode).objectStore(STORE));
  }

  /** 拿全部笔记，按 updatedAt 倒序 */
  function all() {
    return tx('readonly').then(store => new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => {
        const list = req.result || [];
        list.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    }));
  }

  /** 根据 id 拿单条 */
  function get(id) {
    return tx('readonly').then(store => new Promise((resolve, reject) => {
      const req = store.get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    }));
  }

  /** 新建笔记，返回完整对象 */
  function create({ title = '', body = '' } = {}) {
    const now = Date.now();
    const note = {
      id: newId(),
      title: title,
      body: body,
      createdAt: now,
      updatedAt: now,
    };
    return tx('readwrite').then(store => new Promise((resolve, reject) => {
      const req = store.add(note);
      req.onsuccess = () => resolve(note);
      req.onerror = () => reject(req.error);
    }));
  }

  /** 更新笔记（部分字段），返回新对象 */
  function update(id, patch) {
    return tx('readwrite').then(store => new Promise((resolve, reject) => {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const note = getReq.result;
        if (!note) { reject(new Error('note not found')); return; }
        Object.assign(note, patch, { updatedAt: Date.now() });
        const putReq = store.put(note);
        putReq.onsuccess = () => resolve(note);
        putReq.onerror = () => reject(putReq.error);
      };
      getReq.onerror = () => reject(getReq.error);
    }));
  }

  /** 删除笔记 */
  function remove(id) {
    return tx('readwrite').then(store => new Promise((resolve, reject) => {
      const req = store.delete(id);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    }));
  }

  /** 全文搜索（标题+正文，不区分大小写） */
  function search(query) {
    const q = (query || '').trim().toLowerCase();
    if (!q) return all();
    return all().then(list => list.filter(n =>
      (n.title || '').toLowerCase().includes(q) ||
      (n.body || '').toLowerCase().includes(q)
    ));
  }

  /** 导出全部笔记为可下载的 JSON 字符串 */
  function exportAll() {
    return all().then(list => JSON.stringify({
      app: 'md-notebook',
      version: 1,
      exportedAt: Date.now(),
      count: list.length,
      notes: list,
    }, null, 2));
  }

  /** 导入 JSON，返回 {added, skipped, error} */
  function importJSON(text) {
    let data;
    try { data = JSON.parse(text); }
    catch { return Promise.reject(new Error('文件不是有效的 JSON')); }

    const notes = Array.isArray(data.notes) ? data.notes
                : Array.isArray(data) ? data
                : null;
    if (!notes) return Promise.reject(new Error('文件里没找到 notes 数组'));

    return open().then(db => new Promise((resolve, reject) => {
      const t = db.transaction(STORE, 'readwrite');
      const store = t.objectStore(STORE);
      let added = 0, skipped = 0;

      notes.forEach(raw => {
        if (!raw || typeof raw !== 'object') { skipped++; return; }
        const note = {
          id: raw.id || newId(),
          title: String(raw.title || ''),
          body: String(raw.body || ''),
          createdAt: Number(raw.createdAt) || Date.now(),
          updatedAt: Number(raw.updatedAt) || Date.now(),
        };
        // 用 put 覆盖同 id；如果不想覆盖可以先 get 检查
        const req = store.put(note);
        req.onsuccess = () => { added++; };
        req.onerror = () => { skipped++; };
      });

      t.oncomplete = () => resolve({ added, skipped, total: notes.length });
      t.onerror = () => reject(t.error);
    }));
  }

  /** 数据总数 */
  function count() {
    return tx('readonly').then(store => new Promise((resolve, reject) => {
      const req = store.count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }

  return { open, all, get, create, update, remove, search,
           exportAll, importJSON, count };
})();
