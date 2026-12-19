<div align="center">

# ◈ SsPrism

**高颜值毛玻璃与动态壁纸浏览器新标签页（支持 Edge / Chrome / 夸克 PC / Firefox）**

支持本地视频与 Wallpaper Engine 动态壁纸 · 真实磨砂质感 · 自由桌面与自定义 Panel · 应用启动台 · 书签联动 · 多轮 AI 联网搜索

![Status](https://img.shields.io/badge/Version-v1.0.0%20Beta-f9e2af?style=flat-square)
![Edge](https://img.shields.io/badge/Microsoft%20Edge-Supported-0078D7?style=flat-square&logo=microsoftedge&logoColor=white)
![Chrome](https://img.shields.io/badge/Google%20Chrome-Supported-4285F4?style=flat-square&logo=googlechrome&logoColor=white)
![Firefox](https://img.shields.io/badge/Firefox-Supported-FF7139?style=flat-square&logo=firefoxbrowser&logoColor=white)
![Platform](https://img.shields.io/badge/OS-Windows%20%7C%20Linux-a6e3a1?style=flat-square)
![Style](https://img.shields.io/badge/Theme-Catppuccin%20Mocha-b4befe?style=flat-square)

</div>

> [!WARNING]
> **Beta 预览版声明**：**SsPrism** 目前处于 **Beta** 阶段，部分高级功能（如 AI 插件侧联网搜索 / 网页抓取、自定义多 Panel 复杂布局、Firefox 适配等）仍在持续打磨与完善中，可能存在少量边角体验瑕疵。欢迎在使用中通过 [Issues](https://github.com/SsiTuT/ss-prism/issues) 反馈问题或建议！

---

## 🗺️ 功能架构一览（可视化图解）

### 1. 桌面交互与动态壁纸工作流

<p align="center">
  <img src="docs/workflow-desktop.svg" alt="SsPrism 桌面与动态壁纸工作流" width="100%" />
</p>

### 2. AI 联网增强与多轮对话流程 `BETA`

<p align="center">
  <img src="docs/workflow-ai.svg" alt="SsPrism AI 联网增强流程 (Beta)" width="100%" />
</p>

---

## ✨ 核心特性

| 模块 | 功能亮点 |
| :--- | :--- |
| **🎬 动态壁纸引擎** | 内置动态极光背景；支持导入本地 MP4 / WebM 视频与图片（自动懒加载缩略图）、授权本地壁纸目录，或配合本地轻量服务自动扫描 Steam **Wallpaper Engine** 壁纸库；支持收藏置顶、标签筛选、5 种填充方式（填充/适应/拉伸/平铺/居中）与焦点位置微调、全部随机/随机收藏（含每次新开标签页自动随机）、Web 壁纸点击互动及切后台自动暂停省电。 |
| **🧊 毛玻璃与磨砂质感** | 自动提取当前壁纸主色调作为界面光晕；支持自由调节毛玻璃模糊度、透明度、**真实磨砂颗粒质感**、壁纸压暗遮罩、四周暗角与双风格开场动画；双击空白处一键进入纯净欣赏模式。 |
| **🧩 自由桌面与自定义 Panel** | 每个快捷图标完全独立，支持上传自定义本地图片与缩放；直接拖动即可自由摆放、同类型自动对齐，靠近底部 Dock 或自定义毛玻璃 Panel 时自动轻微磁吸并实时预览落点；支持创建多个自定义 Panel（独立调节透明度、模糊、圆角、四角自由拉伸宽高与任意行列拓展）。 |
| **⊞ 全屏应用启动台** | 底部 Dock 左侧内置 macOS 风格全屏毛玻璃启动台，默认清爽展示起始页全部应用，支持按自定义 Panel / 书签分组浏览及全局即时模糊搜索。 |
| **📊 极客状态栏 & 桌面小标签** | 顶部 Catppuccin 风格等宽状态栏，集成 AI 模型用量与耗时速度、壁纸状态、今日/本周时间进度条、实时温度、线性书签入口与自动版本更新提醒；支持桌面自由拖放毛玻璃 **待办清单 / 备忘便签 / 倒数日** 小标签。 |
| **✦ 多轮 AI 联网搜索 `BETA`** | 双模搜索框支持多引擎切换与任意兼容 OpenAI 格式的自定义 AI 接口，支持保存多套模型方案、高对比度回答框配色自定义与多轮连续追问；内置 **🌐 联网增强（Beta）**，支持 **免费内置抓取** 或接入 **DeepSeek Search & Fetch API（`/v1/tools/search` & `/v1/tools/fetch`）**，让任意模型都能读取网页/GitHub 并检索实时信息。 |
| **🔖 书签管理 & 配置快照** | 原生联动浏览器书签，支持折叠/展开全部、实时搜索、增删改及一键生成桌面图标或 Panel；支持命名配置快照一键切换与 JSON 完整导出/导入恢复。 |

---

## 🚀 安装与启用

前往本仓库的 [**Releases 页面**](https://github.com/SsiTuT/ss-prism/releases) 下载对应浏览器的压缩包（或直接克隆本仓库）：

### Microsoft Edge / Google Chrome / 夸克浏览器 PC 版（通用）
1. 下载 `ssprism-chromium-v*.zip` 并解压到本地文件夹（或使用仓库内的 `extension/` 文件夹）。
2. 地址栏打开 `edge://extensions`（Edge）或 `chrome://extensions`（Chrome / 夸克 PC）。
3. 开启 **开发人员模式 / 开发者模式**。
4. 点击 **加载解压缩的扩展**，选择解压后的文件夹，新建标签页即可使用。

> [!NOTE]
> **夸克浏览器 PC 版兼容性说明**：
> - 夸克 PC 版与 Edge / Chrome **共用同一个 `ssprism-chromium-v*.zip` 安装包**，无需单独版本（夸克手机端不支持桌面扩展）。
> - 由于夸克 PC 版默认锁定了原生 `chrome_url_overrides.newtab` 接管（会强行打开 `chrome://new-tab-page/`），SsPrism 已内置后台自动重定向兼容机制：按 `Ctrl+T` 或点 `+` 新建标签页时会自动跳转至 SsPrism（跳转瞬间可能略有闪动属正常现象）；同时也可以将右上角扩展栏的 **SsPrism 图标** 固定，点击一键直达。

### Mozilla Firefox `BETA`
1. **永久安装（推荐）**：前往 Releases 下载已通过 Mozilla 签名的 **`ssprism-firefox-v*-signed.xpi`**，直接拖进 Firefox 浏览器窗口即可永久安装（重启不失效）。
2. **开发者临时调试**：也可下载 `ssprism-firefox-v*.zip`，在 `about:debugging#/runtime/this-firefox` → **临时载入附加组件** 中选择加载。

### 使用动态壁纸（两种方式自由选择）

- **方式一：直接导入本地壁纸**
  - 点击右下角 **⚙** 打开设置 → **壁纸库**，可直接 **导入本地视频/图片**，或点击 **选择壁纸文件夹** 授权本地壁纸目录。

- **方式二：联动 Steam Wallpaper Engine（可选，支持 Windows & Linux）**
  - 进入本项目的 `local-helper` 文件夹：
    - **Windows**：双击 `start-helper.bat` 临时启动，或双击 `install-autostart.bat` 设为开机静默自启（取消运行 `uninstall-autostart.bat`）。
    - **Linux**：运行 `chmod +x *.sh && ./start-helper.sh` 临时启动，或运行 `./install-autostart.sh` 注册 `systemd --user` / XDG 开机自启（取消运行 `./uninstall-autostart.sh`，自动支持原生、Flatpak 与 Snap 版 Steam 目录）。
  - 服务启动后，在扩展 **壁纸库** 中点击 **刷新 / 重连服务**，即可自动读取本地 Wallpaper Engine 壁纸库并流畅播放。
  - **类型兼容说明**：原生支持 **Video（视频）** 与 **Web（网页互动）** 类型动态壁纸；Wallpaper Engine 专有闭源格式的 **Scene（场景）** 壁纸仅显示其静态 / GIF 封面预览图。

---

## ⌨️ 常用交互与快捷键

| 操作 / 快捷键 | 功能说明 |
| :--- | :--- |
| **直接拖动图标** | 进入自由编辑模式，自由摆放图标；靠近 Dock 或 Panel 自动磁吸放入，拖出即落回桌面 |
| **右键桌面 / 图标 / Panel** | 呼出毛玻璃快捷菜单（添加图标、新建 Panel、添加便签、随机/切换壁纸、管理书签等） |
| **双击空白处** / 右下角 `✦` | 进入或退出 **纯净壁纸欣赏模式** |
| **`Tab`** / 输入 `? 问题` | 在搜索框中快速切换 **网页搜索 / AI 联网问答** |
| **`Alt + A`** / Dock 左侧 `⊞` | 打开或关闭 **全屏应用启动台（Launchpad）** |
| **`Ctrl + B`** | 打开或关闭 **书签管理面板** |
| **`Ctrl + ,`** | 打开或关闭 **SsPrism Studio 设置面板** |
| **`Esc`** | 关闭弹窗、启动台、设置抽屉或退出编辑 / 纯净模式 |

---

## 📁 目录概览

```text
ss-prism/
├── extension/       # Edge / Chrome / Firefox 扩展本体
└── local-helper/    # 可选本地轻量服务（Windows & Linux 自动扫描 Steam Wallpaper Engine 壁纸）
```
