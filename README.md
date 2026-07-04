# 笔记 · md-notebook

一个极简、纯本地、离线可用的 Markdown 记事本 PWA。

- 🔒 **纯本地**：所有笔记存在浏览器的 IndexedDB，永不联网
- 📴 **可离线**：装到桌面后断网也能用（Service Worker）
- 📝 **Markdown**：支持标题、加粗、列表、代码、链接、任务列表、表格
- 🎨 **静纸风格**：米白背景 + 宋体标题，长时间写作不刺眼
- ⚡ **极轻**：约 180 KB，无框架，无第三方追踪

---

## 快速开始

### 在 PC 浏览器打开
1. 双击 `index.html` 即可预览。
2. 但 Service Worker 只在 `http(s)://` 下工作，本地用 `file://` 打开时"离线缓存"和"添加到桌面"不生效。
3. 想在 PC 完整测试，起一个本地服务器：
   ```bash
   cd md-notebook
   python3 -m http.server 8080
   # 浏览器打开 http://127.0.0.1:8080
   ```

### 在手机上使用（推荐）
1. 把整个目录部署到任意静态托管（自己 VPS / Cloudflare Pages / GitHub Pages 均可）。
2. 手机浏览器打开地址。
3. 浏览器菜单里选择 **"添加到主屏幕"**（华为浏览器、Chrome、Safari 均支持）。
4. 之后从桌面图标启动，全屏运行，与原生 App 无异；断网也能用。

---

## 目录结构

```
md-notebook/
├── index.html          # 页面骨架
├── style.css           # 静纸主题样式
├── db.js               # IndexedDB 数据层
├── app.js              # 核心交互
├── sw.js               # Service Worker（离线缓存)
├── manifest.json       # PWA 清单
├── vendor/
│   └── marked.min.js   # Markdown 解析器（本地内嵌）
├── icons/
│   ├── icon-192.png    # 桌面图标
│   └── icon-512.png    # 大尺寸图标 / 启动画面
└── README.md
```

---

## 功能

| 类型 | 说明 |
|------|------|
| 新建 | 右下 **+** 按钮 |
| 自动保存 | 停止输入 600 ms 后自动落库，返回时兜底再存一次 |
| 搜索 | 顶部搜索框，标题与正文同时匹配 |
| 排序 | 按最后修改时间倒序，最新的置顶 |
| 预览 | 编辑页顶部 👁 图标切换 |
| 长按删除 | 列表页长按笔记 0.5 秒显示"删除"按钮 |
| 导出全部 | 菜单 → 📤 导出为带时间戳的 `.json` |
| 导入备份 | 菜单 → 📥 选择 `.json`，同 ID 覆盖 |
| 字体大小 | 菜单 → 🔤，循环切换小/中/大，记住选择 |

---

## 数据 & 安全

- **存储位置**：浏览器 IndexedDB，数据库名 `md-notebook`，表 `notes`。
- **不上云、不上报**：本项目无任何网络请求，浏览器 DevTools → Network 可自证。
- **XSS 防护**：预览渲染阶段过滤 `<script>`、`on*=` 事件属性、`javascript:` 伪协议。
- **备份建议**：定期用"导出全部"备份 JSON 文件到网盘或电脑。清缓存、卸载浏览器会丢数据。

---

## Git

`.gitignore` 已配好（忽略常见系统文件与编辑器缓存）。用 VSCode 内置 Git 或命令行都可：

```bash
git init
git add .
git commit -m "init: md-notebook v1"
```

---

## 自定义

### 换颜色 / 字体
所有主题变量在 `style.css` 顶部 `:root`（如果之后要抽离主题变量）；当前直接改：
- 背景 `#f6f2ea` → 米白
- 文字 `#2b2621` → 棕黑
- 分隔线 `#ebe2cf`
- 按钮激活 `#e0d3b8`
- 标题字体 `Noto Serif SC, Songti SC, serif`

### 换图标
替换 `icons/icon-192.png` 和 `icons/icon-512.png`（保持正方形、透明背景更佳）。

### 强制刷新
改代码后 SW 会缓存旧文件。修改 `sw.js` 顶部的 `CACHE_VERSION`（如 `md-notebook-v2`）即可让所有客户端下次访问时自动清缓存。

---

## 技术栈

- 原生 HTML + CSS + JS，零框架
- [marked](https://github.com/markedjs/marked) v12.0.2（MIT）—— Markdown 解析
- IndexedDB —— 数据持久化
- Service Worker —— 离线缓存
- Web App Manifest —— 添加到桌面

---

## 许可

个人使用，无限制。第三方依赖 marked 采用 MIT 协议。
