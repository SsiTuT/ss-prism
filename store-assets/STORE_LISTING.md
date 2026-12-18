# SsPrism — Microsoft Edge Add-ons 上架资料

可直接复制粘贴到 [Microsoft Partner Center (Edge Add-ons)](https://partner.microsoft.com/dashboard/microsoftedge) 的对应表单中。

> **Privacy Policy URL（可直接填进 Partner Center）**：  
> `https://github.com/WssiEr/ss-prism/blob/main/store-assets/PRIVACY_POLICY.md`

---

## 一、中文商店信息（zh-CN）

### 扩展名称
`SsPrism — 动态壁纸与极客新标签页`

### 简短说明（Short Description）
支持本地视频动态壁纸、毛玻璃与磨砂颗粒质感、自由拖拽 Panel、Catppuccin 状态栏、书签管理、启动台与多轮 AI 搜索的极客新标签页。

### 详细说明（Description）
SsPrism 是一款专为高颜值桌面美学与高效极客体验打造的 Microsoft Edge 新标签页扩展：

✨ **动态壁纸引擎（开箱即用）**
- 内置极光动态背景，支持直接导入本地 MP4 / WebM 视频与高清图片（浏览器持久缓存），也支持一键授权本地壁纸目录（兼容 Wallpaper Engine 视频与网页壁纸结构）。
- 支持收藏置顶、分类筛选标签、关键词搜索、定时轮播，以及切后台自动暂停视频的节能优化。
- 支持可选的本地轻量配套服务（自动扫描 Steam Wallpaper Engine 目录并流式播放）。

🧊 **毛玻璃、磨砂质感与自适应主题**
- 实时提取壁纸主色调作为界面光晕，提供毛玻璃模糊度、透明度、真实磨砂颗粒质感、暗角与双风格开场动画调节。
- 双击空白处或点击右下角 `✦` 一键进入纯净壁纸欣赏模式。

🧩 **自由桌面、自定义 Panel 与启动台**
- 独立桌面图标自由拖拽摆放、支持上传自定义本地图片与缩放比例，拖动靠近底部 Dock 或自定义 Panel 时自动轻微磁吸并实时预览落点。
- 支持创建多个自定义毛玻璃 Panel（独立调节透明度/模糊/圆角/四角拉伸/自动拓展行列），同类型组件拖动时提供辅助对齐线。
- 底部 Dock 左侧内置 macOS 风格全屏应用启动台（`Alt + A`），秒搜起始页应用与 Edge 书签。
- 支持自由拖动桌面毛玻璃便签小标签（待办清单 / 备忘便签 / 倒数日）以及配置快照与 JSON 完整导入导出。

⚡ **Catppuccin 极客状态栏 & 多轮 AI 联网搜索**
- 顶部等宽毛玻璃状态栏，实时显示 AI 模型用量与耗时、壁纸状态、今日/本周时间进度条、实时温度与书签入口。
- 双模搜索框（`Tab` 或 `? ` 切换）：支持多引擎搜索与兼容 OpenAI 格式的自定义 AI 接口，支持保存多套模型方案、自定义高对比度回答框配色及多轮连续追问。
- 原生联动 Edge 书签（`Ctrl + B`），支持折叠/展开全部、搜索、增删改以及一键导入到桌面或生成 Panel。

### 推荐关键词（Search Terms，最多 7 个）
`newtab`, `动态壁纸`, `wallpaper`, `glassmorphism`, `毛玻璃`, `AI search`, `launchpad`

---

## 二、English Listing (en-US)

### Name
`SsPrism — Live Wallpaper & Geek New Tab`

### Short Description
A sleek glassmorphism New Tab featuring local live wallpapers, frosted matte texture, draggable Panels, Launchpad, bookmarks manager, and multi-turn AI search.

### Description
SsPrism transforms your Microsoft Edge New Tab into a refined, customizable workspace:
- **Live Wallpapers**: Built-in aurora backdrop plus local MP4/WebM/image import and local folder access (with favorites pinning, tag filtering, background-tab auto-pause, and optional local companion server support).
- **Glassmorphism & Frosted Grain**: Live dynamic accent extraction from wallpapers, adjustable blur, opacity, tactile frosted grain texture, opening animations, and 1-click Pure Mode.
- **Free Desktop, Custom Panels & Launchpad**: Freely position independent icons, snap them magnetically into the Dock or customizable frosted Panels, add floating Todo/Note/Countdown widgets, and open a macOS-style fullscreen App Launchpad (`Alt+A`).
- **Catppuccin Status Bar, Bookmarks & Multi-Turn AI**: Monospace status bar with time progress & metrics, native Edge bookmarks manager (`Ctrl+B`) with one-click Panel import, and dual-mode search supporting custom OpenAI-compatible AI profiles with multi-turn follow-up.

---

## 三、给审核人员的说明（Notes for Certification — 英文必填推荐）

```text
SsPrism is a standalone Manifest V3 New Tab extension. All core features work out-of-the-box without requiring any external software.

Permission justifications:
1. "storage": Persists user preferences, shortcuts, custom Panels, sticky widgets, configuration snapshots, and user-supplied AI API profiles locally in chrome.storage.local (and local wallpaper files in IndexedDB).
2. "bookmarks": Powers the built-in Edge Bookmarks drawer (Ctrl+B) and Launchpad search (Alt+A), allowing users to search, create, rename, delete, and import their own bookmarks into desktop shortcuts or Panels.
3. "host_permissions":
   - "https://*/*": Required because users can configure any custom OpenAI-compatible AI endpoint URL (e.g., OpenAI, DeepSeek, OpenRouter, Gemini, or self-hosted HTTPS endpoints), fetch site favicons, and optionally fetch weather from wttr.in.
   - "http://127.0.0.1/*" and "http://localhost/*": Used only if the user opts in to connect a local Ollama AI server or the optional local wallpaper helper.

Privacy: No telemetry, analytics, or user data is ever sent to the developer. All settings and API keys remain strictly local in the browser.
```
