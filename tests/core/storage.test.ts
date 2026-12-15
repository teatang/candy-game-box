/**
 * 本地持久化存储管理器单元测试（StorageManager）
 * 覆盖玩家档案、游玩时长累计、最高分刷新机制、游戏进度/设置读写、损坏 JSON 容错及主题/语言配置。
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { STORAGE_KEYS, type StorageAdapter, StorageManager } from '@/core/storage'

/** 创建内存 Mock 存储适配器，确保测试之间完全隔离 */
function createMockAdapter(): StorageAdapter & { rawMap: Map<string, string> } {
  const rawMap = new Map<string, string>()
  return {
    rawMap,
    getItem: (key) => rawMap.get(key) ?? null,
    setItem: (key, value) => {
      rawMap.set(key, value)
    },
    removeItem: (key) => {
      rawMap.delete(key)
    },
  }
}

describe('StorageManager', () => {
  let adapter: ReturnType<typeof createMockAdapter>
  let manager: StorageManager

  beforeEach(() => {
    adapter = createMockAdapter()
    manager = new StorageManager(adapter)
  })

  it('应正确读写玩家昵称并执行空白裁剪与长度限制', () => {
    expect(manager.getProfile().nickname).toBe('CandyPlayer')

    const updated = manager.setNickname('  NeonMaster  ')
    expect(updated.nickname).toBe('NeonMaster')
    expect(manager.getProfile().nickname).toBe('NeonMaster')

    // 空字符串应回退到默认昵称
    const fallback = manager.setNickname('   ')
    expect(fallback.nickname).toBe('CandyPlayer')

    // 超长昵称应截断至 24 个字符
    const longName = 'A'.repeat(40)
    expect(manager.setNickname(longName).nickname).toHaveLength(24)
  })

  it('应正确累加游玩时长并忽略无效或负数增量', () => {
    manager.addPlayTime(45)
    manager.addPlayTime(15)
    expect(manager.getProfile().totalPlaySeconds).toBe(60)

    // 负数、0、NaN 不应修改已有总时长
    manager.addPlayTime(-20)
    manager.addPlayTime(0)
    manager.addPlayTime(Number.NaN)
    expect(manager.getProfile().totalPlaySeconds).toBe(60)
  })

  it('应仅在分数严格高于历史最高分时更新纪录', () => {
    expect(manager.getHighScore('tetris_best')).toBe(0)

    const first = manager.updateHighScore('tetris_best', 1200)
    expect(first).toEqual({ isNewRecord: true, highScore: 1200 })

    // 相同分数不算新纪录
    const same = manager.updateHighScore('tetris_best', 1200)
    expect(same).toEqual({ isNewRecord: false, highScore: 1200 })

    // 更低分数不覆盖最高纪录
    const lower = manager.updateHighScore('tetris_best', 800)
    expect(lower).toEqual({ isNewRecord: false, highScore: 1200 })

    // 无效负数分数忽略
    const invalid = manager.updateHighScore('tetris_best', -50)
    expect(invalid).toEqual({ isNewRecord: false, highScore: 1200 })

    // 刷新更高分
    const higher = manager.updateHighScore('tetris_best', 2500)
    expect(higher).toEqual({ isNewRecord: true, highScore: 2500 })
  })

  it('应支持各游戏的独立关卡进度与设置存取，并在缺少字段时合并默认值', () => {
    manager.saveGameProgress('ink-roguelike', { highestStage: 5 })
    const progress = manager.getGameProgress('ink-roguelike', { highestStage: 1, runs: 0 })
    expect(progress).toEqual({ highestStage: 5, runs: 0 })

    manager.saveGameSettings('cosmic-billiards', { mode: 'versus', guideLine: false })
    const settings = manager.getGameSettings('cosmic-billiards', { mode: 'solo', guideLine: true })
    expect(settings).toEqual({ mode: 'versus', guideLine: false })
  })

  it('应自动钳制音频音量至 [0, 1] 区间并持久化静音开关', () => {
    const savedOver = manager.saveAudioSettings({ volume: 1.8, muted: true })
    expect(savedOver).toEqual({ volume: 1, muted: true })

    const savedUnder = manager.saveAudioSettings({ volume: -0.5 })
    expect(savedUnder).toEqual({ volume: 0, muted: true })
  })

  it('当存储中的 JSON 损坏时应优雅降级至默认值而不抛出异常', () => {
    adapter.setItem(STORAGE_KEYS.PROFILE, '{broken_json')
    adapter.setItem(STORAGE_KEYS.HIGH_SCORES, 'not-json')
    adapter.setItem(STORAGE_KEYS.AUDIO, '<<<>>>')

    expect(manager.getProfile().nickname).toBe('CandyPlayer')
    expect(manager.getAllHighScores()).toEqual({})
    expect(manager.getAudioSettings()).toEqual({ muted: false, volume: 0.7 })
  })

  it('应正确保存和读取主题、语言并在 clearAll 时清空数据', () => {
    expect(manager.getTheme()).toBe('dark')
    expect(manager.getLocale()).toBe('zh-CN')

    manager.setTheme('light')
    manager.setLocale('en-US')
    expect(manager.getTheme()).toBe('light')
    expect(manager.getLocale()).toBe('en-US')

    manager.clearAll()
    expect(manager.getTheme()).toBe('dark')
    expect(manager.getLocale()).toBe('zh-CN')
  })
})
