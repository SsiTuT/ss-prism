# Privacy Policy — Prism Edge

**Last Updated**: 2026-12-18

Prism Edge ("the Extension") respects your privacy and is designed to operate locally within your browser.

## 1. Data Stored Locally
All user data is stored exclusively on your local device using browser storage (`chrome.storage.local`, `localStorage`, and `IndexedDB`):
- Desktop shortcuts, Dock items, custom Panels, sticky widgets (Todo, Note, Countdown), layout coordinates, and configuration snapshots.
- Appearance preferences and imported local wallpaper media files.
- Optional AI API configurations (Base URL, API Key, model name, and prompts) entered by the user.

**We do not collect, transmit, sell, or store any of your personal data on any developer-controlled server.**

## 2. Browser Permissions & Third-Party Requests
- **Bookmarks (`bookmarks`)**: Read and modified locally only when you use the built-in Bookmarks manager or Launchpad search. Bookmark data is never uploaded to external servers.
- **User-Configured AI Endpoints (`https://*/*`)**: When you explicitly submit an AI query, your prompt and active conversation context are sent directly from your browser to the API endpoint you configured, using your own API key.
- **Website Favicons & Optional Weather**: The Extension may request public favicon images for your saved shortcut URLs and optional temperature text from `wttr.in` if the weather toggle is enabled.
- **Localhost (`127.0.0.1` / `localhost`)**: Accessed only to communicate with an optional local wallpaper helper or local AI server (such as Ollama) running on your own machine.

## 3. Data Control & Deletion
You can export, import, or reset all settings at any time inside **Settings → Layout**, or uninstall the Extension to remove all locally stored extension data.

---

# 隐私政策（中文）

Prism Edge 是一款以本地运行为核心的 Microsoft Edge 新标签页扩展：
1. **本地存储**：所有快捷方式、自定义 Panel、便签内容、布局快照、外观配置、本地导入的壁纸及你手动填写的 AI API Key，均仅保存在你的本地浏览器中（`chrome.storage.local` / `IndexedDB`），**不会上传至任何开发者服务器**。
2. **权限说明**：`bookmarks` 仅用于在本地展示和管理你的 Edge 书签；网络请求仅在你主动发起 AI 问答（直连你自己配置的接口）、加载图标或开启状态栏天气时发生。
3. **数据控制**：你可随时在「设置 → 布局」中导出、清空或重置全部数据，卸载扩展即可彻底清除所有本地数据。
