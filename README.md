<div align="center">

# ◈ SsPrism

**高颜值毛玻璃与动态壁纸浏览器新标签页（支持 Edge / Chrome / Firefox）**

支持本地视频与 Wallpaper Engine 动态壁纸 · 真实磨砂质感 · 自由桌面与自定义 Panel · 应用启动台 · 书签联动 · 多轮 AI 搜索

![Edge](https://img.shields.io/badge/Microsoft%20Edge-Supported-0078D7?style=flat-square&logo=microsoftedge&logoColor=white)
![Chrome](https://img.shields.io/badge/Google%20Chrome-Supported-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![Firefox](https://img.shields.io/badge/Firefox-Supported-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)
![Platform](https://img.shields.io/badge/OS-Windows%20%7C%20Linux-a6e3a1?style=flat-square)
![Style](https://img.shields.io/badge/Theme-Catppuccin%20Mocha-b4befe?style=flat-square)

</div>

---

## ✨ 核心特性

| 模块 | 功能亮点 |
| :--- | :--- |
| **🎬 动态壁纸引擎** | 内置动态极光背景；支持导入本地 MP4 / WebM 视频与图片、授权本地壁纸目录，或配合本地轻量服务自动扫描 Steam **Wallpaper Engine** 创意工坊壁纸；支持收藏置顶、分类标签筛选、关键词搜索、定时轮播、Web 壁纸点击互动与切后台自动暂停省电。 |
| **🧊 毛玻璃与磨砂质感** | 自动提取当前壁纸主色调作为界面光晕；支持自由调节毛玻璃模糊度、透明度、**真实磨砂颗粒质感**、壁纸压暗遮罩、四周暗角与两种进入开场动画；双击空白处一键进入纯净欣赏模式。 |
| **🧩 自由桌面与自定义 Panel** | 每个快捷图标完全独立，可上传本地图片与调节缩放；直接拖动即可自由摆放、同类型自动对齐，靠近底部 Dock 或自定义毛玻璃 Panel 时自动轻微磁吸并实时预览落点；支持创建多个自定义 Panel（独立调节透明度、模糊、圆角、四角拉伸与任意行列拓展）。 |
| **⊞ 全屏应用启动台** | 底部 Dock 左侧内置 macOS 风格全屏毛玻璃启动台，默认清爽展示起始页全部应用，支持按自定义 Panel / 书签分组浏览及全局即时模糊搜索。 |
| **📊 极客状态栏 & 桌面小标签** | 顶部 Catppuccin 风格等宽状态栏，集成 AI 模型状态与耗时速度、壁纸服务状态、今日/本周时间进度条、实时温度与书签入口；支持在桌面自由摆放毛玻璃 **待办清单 / 备忘便签 / 倒数日** 小标签。 |
| **✦ 多轮 AI 搜索 & 书签管理** | 搜索框支持多引擎切换与兼容 OpenAI 格式的自定义 AI 接口，支持保存多套模型方案、高对比度回答框配色自定义与多轮连续追问；内置 **🌐 插件侧联网增强**（自动抓取你发送的网页正文与 GitHub 仓库 README，或在提问前检索实时网页摘要喂给任意模型，不依赖模型自身联网能力）；原生联动书签，支持折叠/展开全部、搜索、增删改及一键生成桌面图标或 Panel。 |
| **💾 配置快照与导入导出** | 支持保存多套命名桌面快照一键切换，以及完整 JSON 配置文件的导出与导入恢复。 |

---

## 🚀 安装与启用

前往本仓库的 [**Releases 页面**](https://github.com/SsiTuT/ss-prism/releases) 下载对应浏览器的压缩包（或直接克隆本仓库）：

### Microsoft Edge / Google Chrome（通用，零改动）
1. 下载 `ssprism-chromium-v*.zip` 并解压到本地文件夹（或使用仓库内的 `extension/` 文件夹）。
2. 地址栏打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome）。
3. 开启 **开发人员模式 / 开发者模式**。
4. 点击 **加载解压缩的扩展**，选择解压后的文件夹，新建标签页即可使用。

### Mozilla Firefox
1. 下载 `ssprism-firefox-v*.zip`（已内置 Firefox Manifest 适配）。
2. 地址栏打开 `about:debugging#/runtime/this-firefox` → **临时载入附加组件**，选择压缩包或解压后的 `manifest.json`（或通过 Firefox AMO 安装正式签名版）。

### 第二步：使用动态壁纸（两种方式自由选择）

- **方式一：直接导入本地壁纸**
  - 点击右下角 **⚙** 打开设置 → **壁纸库**，可直接 **导入本地视频/图片**，或点击 **选择壁纸文件夹** 授权本地壁纸目录。

- **方式二：联动 Steam Wallpaper Engine（可选，支持 Windows & Linux）**
  - 进入本项目的 `local-helper` 文件夹：
    - **Windows**：双击 `start-helper.bat` 临时启动，或双击 `install-autostart.bat` 设为开机静默自启（取消运行 `uninstall-autostart.bat`）。
    - **Linux**：运行 `chmod +x *.sh && ./start-helper.sh` 临时启动，或运行 `./install-autostart.sh` 注册 `systemd --user` / XDG 开机自启（取消运行 `./uninstall-autostart.sh`，自动支持原生、Flatpak 与 Snap 版 Steam 目录）。
  - 服务启动后，在扩展 **壁纸库** 中点击 **刷新 / 重连服务**，即可自动读取本地 Wallpaper Engine 壁纸库并流畅播放。

---

## ⌨️ 常用交互与快捷键

| 操作 / 快捷键 | 功能说明 |
| :--- | :--- |
| **直接拖动图标** | 进入自由编辑模式，自由摆放图标；靠近 Dock 或 Panel 自动磁吸放入，拖出即落回桌面 |
| **右键桌面 / 图标 / Panel** | 呼出毛玻璃快捷菜单（添加图标、新建 Panel、添加便签、切换壁纸、管理书签等） |
| **双击空白处** / 右下角 `✦` | 进入或退出 **纯净壁纸欣赏模式** |
| **`Tab`** / 输入 `? 问题` | 在搜索框中快速切换 **网页搜索 / AI 联网问答** |
| **`Alt + A`** / Dock 左侧 `⊞` | 打开或关闭 **全屏应用启动台（Launchpad）** |
| **`Ctrl + B`** | 打开或关闭 **Edge 书签管理面板** |
| **`Ctrl + ,`** | 打开或关闭 **SsPrism Studio 设置面板** |
| **`Esc`** | 关闭弹窗、启动台、设置抽屉或退出编辑 / 纯净模式 |

---

## 📁 目录概览

```text
ss-prism/
├── extension/       # Microsoft Edge 扩展本体
└── local-helper/    # 可选本地轻量服务（用于自动扫描 Steam Wallpaper Engine 壁纸）
```
