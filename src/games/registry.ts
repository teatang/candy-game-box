/**
 * 模块化、插件化的游戏注册中心（Game Registry）
 * 统一管理所有已接入的游戏插件，提供注册、去重校验、排序检索及路由自动生成能力。
 * 首页大厅与 vue-router 均从此注册中心动态读取游戏清单，实现“注册即上线”。
 */

import type { RouteRecordRaw } from 'vue-router'
import { cosmicBilliardsMeta } from './cosmic-billiards/meta'
import { inkRoguelikeMeta } from './ink-roguelike/meta'
import { neonTetrisMeta } from './neon-tetris/meta'
import type { GameMeta, GamePlugin } from './types'

/**
 * 游戏注册中心类
 * 抽离为独立类以便在单元测试中构造隔离实例，验证重复注册、排序及路由派生逻辑。
 */
export class GameRegistry {
  private readonly plugins = new Map<string, GamePlugin>()

  /**
   * 注册单个游戏插件
   * @param plugin 游戏插件定义
   * @throws 当游戏 ID 为空或已存在同 ID 游戏时抛出错误，防止路由与高分键静默冲突
   */
  register(plugin: GamePlugin): this {
    const id = plugin.meta.id.trim()
    if (!id) {
      throw new Error('Game id cannot be empty')
    }
    if (this.plugins.has(id)) {
      throw new Error(`Game "${id}" is already registered`)
    }
    this.plugins.set(id, plugin)
    return this
  }

  /**
   * 批量注册多个游戏插件
   */
  registerAll(plugins: GamePlugin[]): this {
    for (const plugin of plugins) {
      this.register(plugin)
    }
    return this
  }

  /**
   * 获取全部已注册游戏插件（按 meta.order 升序排列，未指定则默认排后）
   */
  getAll(): GamePlugin[] {
    return Array.from(this.plugins.values()).sort(
      (a, b) => (a.meta.order ?? 999) - (b.meta.order ?? 999),
    )
  }

  /**
   * 获取全部游戏元数据列表
   */
  getAllMeta(): GameMeta[] {
    return this.getAll().map((p) => p.meta)
  }

  /**
   * 根据游戏 ID 查询插件定义
   */
  getById(id: string): GamePlugin | undefined {
    return this.plugins.get(id)
  }

  /**
   * 检查指定 ID 游戏是否已注册
   */
  has(id: string): boolean {
    return this.plugins.has(id)
  }

  /**
   * 自动将已注册游戏转换为 vue-router 子路由配置
   * 路由路径格式为 `/play/<game-id>`，并附带游戏元数据到 route.meta。
   */
  buildRoutes(): RouteRecordRaw[] {
    return this.getAll().map((plugin) => ({
      path: `/play/${plugin.meta.id}`,
      name: `game-${plugin.meta.id}`,
      component: plugin.component,
      meta: {
        gameId: plugin.meta.id,
        gameMeta: plugin.meta,
      },
    }))
  }
}

/**
 * 全局游戏注册中心单例
 * 所有小游戏均在此按模块注册，大厅与路由自动派生卡片及 `/play/<id>` 页面。
 */
export const gameRegistry = new GameRegistry().registerAll([
  {
    meta: neonTetrisMeta,
    component: () => import('./neon-tetris/NeonTetrisView.vue'),
  },
  {
    meta: cosmicBilliardsMeta,
    component: () => import('./cosmic-billiards/CosmicBilliardsView.vue'),
  },
  {
    meta: inkRoguelikeMeta,
    component: () => import('./ink-roguelike/InkRoguelikeView.vue'),
  },
])
