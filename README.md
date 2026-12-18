# FocalDeck · 焦境视台

<p align="center">
  <img src="assets/logo.svg" width="88" height="88" alt="FocalDeck Logo">
</p>

一款独立原创的 **Manifest V3** Chrome 扩展（v2.1.0），可将网页中的视频、内嵌 `iframe` 播放器、Shadow DOM 组件、直播画面或任意页面区域提取到纯净的独立悬浮视台（`popup` 窗口），并在返回或关闭时无损还原回原标签页。

---

## 核心特性

- **全新 Bento 三页签工作台（视台 / 预设 / 已存）**：
  - **视台（Stage）**：不对称双卡片主入口（选取焦点 / 整页视台）+ **智能媒体探测与一键弹视频**（自动检测当前页可见 `<video>` / `<iframe>` 主画面并一键弹出）+ 当前停靠与尺寸预设状态条。
  - **预设（Presets）**：`自动 / 360p / 480p / 720p / 方形 / 自定义` 一键尺寸胶囊、带可视化预览窗口的**迷你显示器停靠面板**（四角或居中停靠）以及标签副本、自动聚焦与角标开关。
  - **已存（Saved）**：展示本页已保存的视台卡片（带自动识别的元素语义名称与选择器摘要），悬停/聚焦实时高亮预览，支持一键启动、角标开关与删除。
  - 采用 **Cinema Crimson + OLED 深色 / 浅色 Bento** 双主题自适应配色（CSS `light-dark()`），全部交互与焦点状态满足无障碍规范。
- **顶部居中浮岛控制条（Floating Command Pill）**：
  - 分离状态下默认收敛为顶部居中 4px 绯红细条，悬停或键盘聚焦时平滑展开为毛玻璃药丸工具栏，按「返回与层级 / 媒体控制 / 视台工具」清晰分组，并内置支持一键复制的原生 `<dialog>` 直达链接弹窗。
- **影院级悬浮 HUD 播放器（Cinema HUD）**：
  - 无原生 `controls` 的 `<video>` 自动接管，带原生 `controls` 的视频也可在浮岛工具栏一键接管；
  - 悬浮胶囊式控制栏支持 `0.1× ~ 9.9×` 倍速步进、滚轮音量调节、标准全屏与画中画（PiP）联动；
  - 升级**双页签调色与画幅面板（调色 Color / 画幅 Frame）**，实时展示饱和度/亮度/对比度/模糊/旋转/缩放数值，并支持缩放后的交互式视口拖拽；
  - 快照截图自动隐藏浮岛栏、HUD 栏与调色面板；退出分离时 100% 恢复原视频行内 `transform`/`filter`（含优先级）、`controls`、倍速、音量与静音状态。
- **零复制 DOM 隔离与现代页面兼容**：
  - 保持原始播放进度、登录态与 JS 运行上下文；支持跨源重定向及嵌套 `iframe`（含 `about:blank` / `about:srcdoc`）与 `Shadow DOM` 内部元素隔离；
  - 采用单共享直接节点 `MutationObserver` 两阶段防饥饿守护，自动修复被宿主页改写的隔离类并检测目标/视频动态替换。
- **可靠窗口生命周期与串行存储**：
  - 按完整页面 URL（去除 `#focal=` 等 hash）隔离保存最多 3 条视台记录与锁定的窗口位置/尺寸，所有写入经 Service Worker 按 key 串行队列执行；
  - 弹窗创建失败自动回滚清理副本标签与占位窗；单标签页空白占位窗固定不抢焦点；书签严格限定在专用文件夹 `FocalDeck Stages`（中文 `FocalDeck 视台收藏`）内管理。

---

## 环境要求

- **Chrome / Chromium 134 及以上版本**（`minimum_chrome_version: "134"`）。

---

## 安装方式（开发者模式）

1. 克隆或下载本仓库到本地。
2. 在 Chrome 地址栏打开 `chrome://extensions/`。
3. 开启右上角 **开发者模式（Developer mode）**。
4. 点击 **加载已解压的扩展程序（Load unpacked）**，选择项目根目录。

---

## 快捷键与右键菜单

可在 `chrome://extensions/shortcuts` 中自定义以下默认快捷键：

| 快捷键 | 命令 | 功能 |
| --- | --- | --- |
| `Alt + Shift + S` | `start-pick` | 进入/退出 FocalDeck 焦点选取模式（滚轮可微调父/子容器） |
| `Alt + Shift + E` | `separate-tab` | 将整个标签页打开为独立视台 |
| `Alt + Shift + B` | `restore-tab` | 将当前视台还原回主窗口 |

右键菜单同步提供：**选取焦点**、**一键弹出主视频**、**整页视台** 与 **返回主窗口** 快捷入口。

---

## 项目结构

```text
.
├── manifest.json                 # MV3 清单（v2.1.0，ES Module Service Worker）
├── LICENSE                       # MIT 开源协议
├── README.md                     # 项目说明文档
├── assets/                       # 极简无外框影院光圈播放 Logo 与 16/32/48/128 PNG 图标
├── _locales/                     # 原创中英文语言包（en / zh_CN）
└── src/
    ├── shared/
    │   ├── constants.js          # 尺寸预设、消息常量、默认配置与 URL 校验工具
    │   └── storage.js            # 按 key 串行队列的本地存储层
    ├── background/
    │   ├── service-worker.js     # Service Worker 主控、路由、菜单、快捷键与子帧按需注入
    │   ├── window-manager.js     # 窗口编排、占位窗、完整回滚、还原与定时巡检
    │   └── bookmark-store.js     # 专用书签文件夹管理
    ├── content/
    │   ├── isolation.css         # 宿主最小隔离样式表（focal-stage-*）
    │   ├── icons.js              # 原创矢量 SVG 图标集（globalThis.__FocalDeck）
    │   ├── selector.js           # CSS 路径与人类可读元素标签生成器
    │   ├── isolator.js           # DOM 隔离引擎与两阶段防饥饿 Observer 守护
    │   ├── picker.js             # Shadow DOM 绯红光学取景器与高亮预览
    │   ├── overlay-ui.js         # 顶部居中浮岛控制条、直达链接弹窗与页面快捷角标
    │   ├── media-player.js       # 悬浮影院 HUD 播放器与双页签调色/画幅工作室
    │   ├── frame-agent.js        # 按需注入子帧的媒体探测与跨帧控制代理
    │   └── page-entry.js         # 顶层协调器、可见媒体探测与一键弹视频
    └── popup/
        ├── popup.html            # 340px Bento 三页签工作台页面
        ├── popup.css             # Cinema Crimson + OLED/Light Bento 样式系统
        └── popup.js              # ES Module 工作台控制器
```

---

## 权限与隐私

- **纯本地零遥测**：本扩展不连接任何远程服务器，不收集或上传任何浏览数据与个人信息。
- **最小权限范围**：仅在普通 `http://` 与 `https://` 网页启用（自动排除 `chrome://` 与 Chrome 应用商店页）；全部注入式 UI 封装于独立 Shadow DOM 中，`web_accessible_resources` 仅暴露 `src/content/isolation.css` 与弹窗任务栏高分图标资源 `assets/icon-*.png`。

---

## 开源协议

本项目全部代码、文案与视觉资产均为独立原创实现，采用 [MIT License](LICENSE) 开源。
