# SsPrism — 动态壁纸与极客新标签页

融合 **Wallpaper Engine 动态壁纸（方案 A + 方案 B）**、**Catppuccin Mocha 毛玻璃状态栏**、**自定义 Panel & 桌面便签**、**macOS 风格启动台**、**Edge 书签管理** 与 **多轮 AI 联网双模搜索** 的 Microsoft Edge 扩展。

## 目录结构

- `extension/` — Edge Manifest V3 扩展本体（开箱即用，支持纯前端方案 A）
- `local-helper/` — 零依赖 Node.js 本地轻量服务（方案 B，自动扫描 Steam `431960` 目录并支持 HTTP Range 流式播放）

## 1. 在 Edge 中安装扩展

1. 打开 Edge 浏览器，在地址栏输入 `edge://extensions`
2. 打开右上角 **开发人员模式**
3. 点击 **加载解压缩的扩展**，选择本项目的 `extension` 文件夹
4. 新建一个标签页即可看到效果

## 2. 使用动态壁纸（方案 A + B 结合）

### 方案 A：纯浏览器使用（无需后台）
点击右下角 **⚙ 设置** → **壁纸库**：
- **导入本地视频 / 图片**：支持 MP4 / WebM / 图片，持久缓存在浏览器中。
- **选择壁纸文件夹**：直接授权一次本地 Wallpaper Engine 目录（`...\steamapps\workshop\content\431960`）。

### 方案 B：本地轻量服务（自动扫描 431960）
- 临时启动：双击 `local-helper/start-helper.bat`
- 开机静默自启（配置一次永久生效）：双击 `local-helper/install-autostart.bat`（如需取消，运行 `uninstall-autostart.bat`）

## 3. 快捷键与交互

- `Tab`（搜索框聚焦时）或输入 `? 你的问题`：一键切换 **普通搜索 / AI 联网问答**
- `双击空白处` 或点击右下角 `✦`：进入 / 退出 **纯净壁纸欣赏模式**
- `Ctrl + ,`：打开 / 关闭设置面板
- `Esc`：关闭 AI 卡片、设置面板或退出纯净模式

## 4. 打包发给别人使用

- 只需要发给别人 `extension/` 打包后的 `.zip`（或扩展包）即可直接用方案 A 与 AI/状态栏功能。
- 如对方也想用方案 B 自动扫描 Steam，将 `local-helper/` 一起打包（或用 `pkg` / `bun build --compile` 把 `server.mjs` 编译成单文件 `.exe`）。
