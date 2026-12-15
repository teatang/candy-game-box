/**
 * 国际化语言包与路由系统回归测试
 * 校验中英文文案键结构 100% 对等无缺漏，以及路由表对已注册游戏与兜底路径的解析能力。
 */
import { describe, expect, it } from 'vitest'
import { i18n, setAppLocale, toggleAppLocale } from '@/i18n'
import en from '@/i18n/en'
import zh from '@/i18n/zh'
import { router } from '@/router'

/** 递归收集嵌套对象的所有点分路径键 */
function collectKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeys(v as Record<string, unknown>, path))
    } else {
      keys.push(path)
    }
  }
  return keys.sort()
}

describe('i18n & Router Regression', () => {
  it('简体中文与英文语言包应包含完全一致的翻译键集合', () => {
    const zhKeys = collectKeys(zh)
    const enKeys = collectKeys(en)
    expect(zhKeys).toEqual(enKeys)
    expect(zhKeys.length).toBeGreaterThan(40)
  })

  it('toggleAppLocale 与 setAppLocale 应在中英文间正确切换', () => {
    setAppLocale('zh-CN')
    expect(i18n.global.locale.value).toBe('zh-CN')

    const next = toggleAppLocale()
    expect(next).toBe('en-US')
    expect(i18n.global.locale.value).toBe('en-US')

    setAppLocale('zh-CN')
    expect(i18n.global.locale.value).toBe('zh-CN')
  })

  it('router 应正确匹配大厅及 3 款游戏路由，并将未知路径重定向回大厅', () => {
    expect(router.resolve('/').name).toBe('lobby')
    expect(router.resolve('/play/neon-tetris').name).toBe('game-neon-tetris')
    expect(router.resolve('/play/cosmic-billiards').name).toBe('game-cosmic-billiards')
    expect(router.resolve('/play/ink-roguelike').name).toBe('game-ink-roguelike')

    const unknown = router.resolve('/non-existent-path')
    expect(unknown.redirectedFrom ?? unknown.matched[0]?.redirect).toBeDefined()
  })
})
