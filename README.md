# Candy Game Box（糖果游戏盒）

纯前端网页游戏合集项目，采用 **深色霓虹 / 赛博糖果（Dark Cyber-Candy）** 视觉风格（支持暗/亮双主题与中英双语切换），所有游戏逻辑、程序化音效与玩家数据均在浏览器本地运行，零后端依赖、开箱即用。

## ✨ 核心特性

- **酷炫赛博糖果游戏大厅（Lobby）**：
  - 动态渐变品牌标题、Canvas 60FPS 微光粒子 + 几何网格背景（`CyberBackground.vue`）。
  - 本地玩家档案卡片：支持在线编辑玩家昵称、查看累计游玩时长与各游戏最高纪录总览。
  - 3D 悬停微倾斜（Tilt）游戏卡片 + 鼠标流光边框 + 动态 Canvas 封面缩略图，末尾附带赛博磨砂「敬请期待」占位卡片。
- **可扩展插件化游戏注册中心（`src/games/registry.ts`）**：
  - 每个游戏目录独立封装 `meta.ts`、纯 TypeScript 核心逻辑引擎与 Vue 视图容器；新增游戏只需在 `registry.ts` 注册即可自动上线至大厅与路由。
- **通用游戏容器顶栏（`src/components/GameShell.vue`）**：
  - 统一提供「返回大厅」「暂停 / 继续」「重新开始」「全局音量调节」「操作说明弹窗」，并自动剔除暂停时间累计玩家游玩时长。
- **三款精品纯前端小游戏**：
  1. **霓虹俄罗斯方块（Neon Tetris）**：10×20 标准网格 + 2 行顶部缓冲、7-Bag 公平洗牌、SRS 超级旋转（含 5 级踢墙）、幽灵落点预览、Hold 暂存、Next 队列、单/双/三/Tetris 四消与 Combo 连击、消行霓虹粒子爆炸及微震屏。
  2. **星际物理桌球（Cosmic Billiards）**：8 亚步长 2D 刚体碰撞物理引擎、动量守恒、库边反弹、台面摩擦减速、实时瞄准折射预测虚线、拖拽蓄力球杆与力度/角度微调、撞击火星粒子与进袋动画，支持单人限时清台与双人同屏 8 球对战。
  3. **水墨肉鸽（Ink & Wash Roguelike）**：离屏缓存宣纸肌理、远山飞檐古亭、皴法太湖石与飘落竹叶花瓣；随关卡等级依次解锁**青霜快剑（1关）→ 八方墨阵（2关）→ 泼墨长枪（3关）→ 落雷墨柱（4关）**，所有已解锁武学各自独立冷却并**同帧齐发**；搭配御剑护体灵剑、绝技「墨莲破阵」（`R`）与自动御剑索敌（`Q` 切换），多波次增援召唤阵与每 3 关镇山墨王 Boss、8 种 3 选 1 水墨卷轴祝福。
- **程序化 Web Audio 音效器 & 本地存储**：
  - 通过原生 Web Audio API 实时合成 14 种音效（无需任何 MP3 资源）；所有最高分、设置与档案均基于 `localStorage` 封装持久化。

## 🛠 技术栈

- **核心框架**：Vue 3 (`<script setup lang="ts">`) + TypeScript（严格模式） + Vite
- **路由与国际化**：`vue-router` 4 + `vue-i18n` 11（支持简体中文 / English 实时切换）
- **UI 与样式**：Tailwind CSS v4 + `shadcn-vue` (`reka-ui` + `lucide-vue-next`)
- **图形与音效**：HTML5 Canvas 2D + 自定义 2D 物理步进引擎 + Web Audio API 程序化合成
- **测试框架**：Vitest + jsdom
- **包管理**：`pnpm`

## 📁 目录结构

```text
candy-game-box/
├── .github/
│   └── workflows/
│       └── deploy-pages.yml     # 推送 v* 标签自动部署至 GitHub Pages
├── .release-it.ts               # release-it 自动化版本发布配置
├── index.html                   # 页面入口
├── package.json                 # 项目依赖与脚本
├── pnpm-lock.yaml               # pnpm 锁定文件
├── components.json              # shadcn-vue 配置
├── tsconfig.json                # TypeScript 项目引用配置
├── tsconfig.app.json            # 应用源码严格 TS 配置
├── tsconfig.node.json           # Node 构建配置文件 TS 配置
├── vite.config.ts               # Vite 构建配置
├── vitest.config.ts             # Vitest 单元测试配置
├── LICENSE                      # MIT 开源协议（2026）
├── README.md                    # 项目文档
├── public/
│   └── favicon.svg              # 赛博糖果游戏盒矢量网站图标
├── src/
│   ├── main.ts                  # 应用初始化入口
│   ├── App.vue                  # 根组件（挂载动态背景与主题）
│   ├── style.css                # Tailwind v4 与赛博糖果主题变量
│   ├── env.d.ts                 # Vite 类型声明
│   ├── lib/
│   │   └── utils.ts             # shadcn-vue 类名合并工具
│   ├── components/
│   │   ├── ui/                  # shadcn-vue 基础组件（Button/Badge/Card/Dialog/Input/Slider/Switch）
│   │   ├── CandyLogoIcon.vue    # 定制赛博糖果手柄品牌图标
│   │   ├── CyberBackground.vue  # 60FPS 微光粒子与几何网格背景
│   │   ├── GameCoverCanvas.vue  # 游戏卡片动态 Canvas 缩略图
│   │   ├── GameLobbyCard.vue    # 3D 微倾斜与霓虹流光游戏卡片
│   │   ├── GameShell.vue        # 通用游戏容器顶栏与游玩时长统计
│   │   └── SoundControlDialog.vue # 全局音量与静音控制弹窗
│   ├── core/
│   │   ├── audio.ts             # Web Audio API 程序化音效合成引擎
│   │   ├── format.ts            # 时长格式化、3D 倾斜计算与游玩时长追踪器
│   │   ├── storage.ts           # localStorage 本地存储封装管理器
│   │   └── theme.ts             # 深色 / 亮色主题管理
│   ├── i18n/
│   │   ├── index.ts             # vue-i18n 初始化与语言切换
│   │   ├── zh.ts                # 简体中文文案
│   │   └── en.ts                # 英文文案
│   ├── games/
│   │   ├── types.ts             # 游戏元数据与插件契约类型
│   │   ├── registry.ts          # 可扩展游戏注册中心
│   │   ├── neon-tetris/         # 霓虹俄罗斯方块（types + SRS + engine + meta + NeonTetrisView）
│   │   ├── cosmic-billiards/    # 星际物理桌球（types + 2D 物理与规则 engine + meta + CosmicBilliardsView）
│   │   └── ink-roguelike/       # 水墨肉鸽（types + scrolls + engine + renderer + meta + InkRoguelikeView）
│   ├── router/
│   │   └── index.ts             # 路由配置（自动映射注册中心游戏）
│   └── views/
│       └── LobbyView.vue        # 游戏大厅首页视图
└── tests/
    ├── core/
    │   ├── audio.test.ts        # 音效合成器单元测试
    │   ├── format.test.ts       # 格式化、倾斜与时长追踪单元测试
    │   ├── i18n-router.test.ts  # 国际化键一致性与路由回归测试
    │   ├── registry.test.ts     # 游戏注册中心单元测试
    │   └── storage.test.ts      # 本地存储工具单元测试
    └── games/
        ├── cosmic-billiards.test.ts # 星际物理桌球碰撞与规则单元测试
        ├── ink-roguelike.test.ts    # 水墨肉鸽战斗、卷轴与关卡单元测试
        └── neon-tetris.test.ts      # 霓虹俄罗斯方块 SRS 与计分引擎单元测试
```

## 🎮 游戏操作按键说明

| 游戏名称 | 状态 | 核心操作按键 / 交互 |
| --- | --- | --- |
| 霓虹俄罗斯方块（Neon Tetris） | ✅ 已完成 | `←`/`→` 或 `A`/`D` 移动，`↑`/`X`/`W` 顺时针旋转，`Z` 逆时针旋转，`↓`/`S` 软降，`Space` 硬降，`C` Hold 暂存，`P` 暂停 |
| 星际物理桌球（Cosmic Billiards） | ✅ 已完成 | 鼠标/触屏拖拽球杆瞄准与蓄力拉线，松手击球；底部支持力度滑块与 `±0.3°`/`±2°` 角度微调；犯规后点击台面重置白球 |
| 水墨肉鸽（Ink & Wash Roguelike） | ✅ 已完成 | `WASD`/方向键移动，关卡升级解锁四大招式自动齐发，`R` 释放绝技墨莲，`Q` 切换自动/手动御剑，`Space` 墨影冲刺，`1`/`2`/`3` 选卷轴 |

## 🚀 本地安装与测试命令

```bash
# 安装依赖
pnpm install

# 启动本地开发服务器
pnpm dev

# 运行全部单元测试
pnpm test

# TypeScript 类型检查与生产构建
pnpm build

# 自动化版本发布（执行测试与构建 -> 更新版本/Tag -> 推送触发 GitHub Pages 部署）
pnpm release

# 发布预演（Dry Run，不实际写入提交或推送）
pnpm release:dry
```

> **GitHub Pages 首次启用提示**：在 GitHub 仓库的 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**，之后每次通过 `pnpm release` 推送 `v*` 标签即可自动构建并部署上线。

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源（Copyright (c) 2026）。
