/**
 * 游戏注册中心单元测试（GameRegistry）
 * 验证插件注册、重复 ID 与空 ID 防护、按 order 排序检索以及 vue-router 路由自动派生能力。
 */
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import { GameRegistry, gameRegistry } from '@/games/registry'
import type { GamePlugin } from '@/games/types'

const DummyComponent = defineComponent({ template: '<div />' })

function makePlugin(id: string, order?: number): GamePlugin {
  return {
    meta: {
      id,
      name: { 'zh-CN': `测试-${id}`, 'en-US': `Test-${id}` },
      description: { 'zh-CN': '描述', 'en-US': 'Description' },
      tags: [{ 'zh-CN': '测试', 'en-US': 'Test' }],
      controls: [
        {
          keys: { 'zh-CN': 'Space', 'en-US': 'Space' },
          action: { 'zh-CN': '确认', 'en-US': 'Confirm' },
        },
      ],
      highScoreKey: `${id}_best`,
      scoreUnit: { 'zh-CN': '分', 'en-US': 'pts' },
      cover: {
        accentColor: '#ff3e9d',
        secondaryColor: '#00f0ff',
        pattern: 'custom',
      },
      order,
    },
    component: async () => DummyComponent,
  }
}

describe('GameRegistry', () => {
  it('应正确注册游戏、按 order 升序排列并支持按 ID 查询', () => {
    const registry = new GameRegistry()
    registry.registerAll([
      makePlugin('ink-roguelike', 3),
      makePlugin('neon-tetris', 1),
      makePlugin('cosmic-billiards', 2),
    ])

    const all = registry.getAll()
    expect(all.map((g) => g.meta.id)).toEqual([
      'neon-tetris',
      'cosmic-billiards',
      'ink-roguelike',
    ])
    expect(registry.has('neon-tetris')).toBe(true)
    expect(registry.has('unknown')).toBe(false)
    expect(registry.getById('cosmic-billiards')?.meta.highScoreKey).toBe('cosmic-billiards_best')
    expect(registry.getAllMeta()).toHaveLength(3)
  })

  it('应拒绝空 ID 或重复注册同 ID 的游戏插件', () => {
    const registry = new GameRegistry()
    expect(() => registry.register(makePlugin('   '))).toThrowError(/empty/i)

    registry.register(makePlugin('neon-tetris', 1))
    expect(() => registry.register(makePlugin('neon-tetris', 2))).toThrowError(/already registered/i)
  })

  it('应根据已注册游戏自动构建对应的 vue-router 路由表', () => {
    const registry = new GameRegistry()
    registry.registerAll([
      makePlugin('cosmic-billiards', 2),
      makePlugin('neon-tetris', 1),
    ])

    const routes = registry.buildRoutes()
    expect(routes).toHaveLength(2)
    expect(routes[0]).toMatchObject({
      path: '/play/neon-tetris',
      name: 'game-neon-tetris',
      meta: {
        gameId: 'neon-tetris',
      },
    })
    expect(routes[1]).toMatchObject({
      path: '/play/cosmic-billiards',
      name: 'game-cosmic-billiards',
      meta: {
        gameId: 'cosmic-billiards',
      },
    })
  })

  it('全局 gameRegistry 单例应已正确注册 3 款预设游戏且无重复 highScoreKey', () => {
    const allMeta = gameRegistry.getAllMeta()
    expect(allMeta.map((m) => m.id)).toEqual([
      'neon-tetris',
      'cosmic-billiards',
      'ink-roguelike',
    ])

    const scoreKeys = new Set(allMeta.map((m) => m.highScoreKey))
    expect(scoreKeys.size).toBe(3)
    for (const meta of allMeta) {
      expect(meta.controls.length).toBeGreaterThan(0)
      expect(meta.tags.length).toBeGreaterThan(0)
    }
  })
})
