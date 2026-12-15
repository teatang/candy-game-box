/**
 * 格式化、3D 倾斜透视计算与游玩时长追踪器单元测试
 */
import { describe, expect, it } from 'vitest'
import { computeTiltTransform, formatPlayTime, PlayTimeTracker } from '@/core/format'
import { type StorageAdapter, StorageManager } from '@/core/storage'

function createMemoryStorage(): StorageManager {
  const map = new Map<string, string>()
  const adapter: StorageAdapter = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }
  return new StorageManager(adapter)
}

describe('formatPlayTime', () => {
  it('应按中英文规则正确格式化秒、分、小时时长', () => {
    expect(formatPlayTime(0, 'zh-CN')).toBe('0 秒')
    expect(formatPlayTime(42, 'zh-CN')).toBe('42 秒')
    expect(formatPlayTime(125, 'zh-CN')).toBe('2 分钟 5 秒')
    expect(formatPlayTime(3720, 'zh-CN')).toBe('1 小时 2 分钟')

    expect(formatPlayTime(42, 'en-US')).toBe('42s')
    expect(formatPlayTime(125, 'en-US')).toBe('2m 5s')
    expect(formatPlayTime(3720, 'en-US')).toBe('1h 2m')
  })

  it('应对负数或 NaN 输入安全兜底为 0', () => {
    expect(formatPlayTime(-100, 'zh-CN')).toBe('0 秒')
    expect(formatPlayTime(Number.NaN, 'en-US')).toBe('0s')
  })
})

describe('computeTiltTransform', () => {
  it('指针位于卡片中心时旋转角应为 0 并居中高光', () => {
    const res = computeTiltTransform(150, 100, { left: 100, top: 50, width: 100, height: 100 }, 8)
    expect(res.glowX).toBe(50)
    expect(res.glowY).toBe(50)
    expect(res.transform).toContain('rotateX(0deg) rotateY(0deg)')
  })

  it('指针位于右下角时应产生正向 rotateY 与负向 rotateX 倾斜', () => {
    const res = computeTiltTransform(200, 150, { left: 100, top: 50, width: 100, height: 100 }, 8)
    expect(res.glowX).toBe(100)
    expect(res.glowY).toBe(100)
    expect(res.transform).toContain('rotateX(-8deg) rotateY(8deg)')
  })
})

describe('PlayTimeTracker', () => {
  it('应精确统计活跃游玩时长并剔除暂停区间', () => {
    const storageManager = createMemoryStorage()
    let now = 1000
    const tracker = new PlayTimeTracker({
      storageManager,
      nowProvider: () => now,
    })

    tracker.start()
    now += 4500 // 活跃 4.5s
    tracker.pause()
    now += 10000 // 暂停 10s，不应计入
    tracker.start()
    now += 2800 // 再活跃 2.8s，累计 7.3s

    const flushed = tracker.stop()
    expect(flushed).toBe(7)
    expect(storageManager.getProfile().totalPlaySeconds).toBe(7)
  })
})
