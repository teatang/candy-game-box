/**
 * 可扩展游戏注册中心类型定义模块
 * 规范化所有小游戏的元数据（meta.ts）、多语言文案、操作按键说明及插件化加载接口，
 * 确保新增游戏时只需遵守此契约即可自动接入首页大厅与路由系统。
 */

import type { Component } from 'vue'

/** 双语文本结构（中英文） */
export interface LocalizedText {
  'zh-CN': string
  'en-US': string
}

/** 单条游戏操作按键说明 */
export interface ControlHint {
  /** 按键或交互方式标签（如 "WASD / 方向键" 或 "Space"） */
  keys: LocalizedText
  /** 对应的操作描述 */
  action: LocalizedText
}

/** 游戏动态缩略图/主题配色配置 */
export interface GameCoverTheme {
  /** 主霓虹强调色（CSS 颜色值） */
  accentColor: string
  /** 辅助渐变色 */
  secondaryColor: string
  /** 缩略图渲染风格标识，供大厅动态 Canvas 缩略图绘制使用 */
  pattern: 'tetris' | 'billiards' | 'ink' | 'custom'
}

/** 游戏元数据（每个游戏目录 src/games/<game-id>/meta.ts 必须导出此结构） */
export interface GameMeta {
  /** 唯一游戏标识（同时作为路由 slug 与目录名，例如 'neon-tetris'） */
  id: string
  /** 游戏名称（中/英文） */
  name: LocalizedText
  /** 一句话简介（中/英文） */
  description: LocalizedText
  /** 游戏类型标签（例如 ['益智', '经典']） */
  tags: LocalizedText[]
  /** 操作说明列表（展示在通用游戏顶栏“操作说明”弹窗中） */
  controls: ControlHint[]
  /** 持久化最高分键名（传给 StorageManager.getHighScore） */
  highScoreKey: string
  /** 分数展示单位（如 '分' / 'pts'、'关' / 'stages'） */
  scoreUnit: LocalizedText
  /** 封面视觉主题与动态缩略图类型 */
  cover: GameCoverTheme
  /** 排序权重（数值越小越靠前） */
  order?: number
}

/** 完整游戏插件定义 */
export interface GamePlugin {
  /** 游戏静态元数据 */
  meta: GameMeta
  /** 异步懒加载 Vue 游戏视图容器组件，优化首屏加载体积 */
  component: () => Promise<Component>
}
