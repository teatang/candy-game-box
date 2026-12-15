/**
 * 通用格式化与交互数学辅助模块
 * 包含游玩时长格式化、3D 卡片微倾斜透视计算以及可测试的游戏会话时长追踪器（PlayTimeTracker）。
 */

import { type SupportedLocale, StorageManager, storage as defaultStorage } from './storage'

/**
 * 将累计游玩秒数格式化为可读的中/英文时长文本
 * @param totalSeconds 总秒数
 * @param locale 语言代码
 */
export function formatPlayTime(totalSeconds: number, locale: SupportedLocale): string {
  const safeSeconds = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0))
  const hours = Math.floor(safeSeconds / 3600)
  const minutes = Math.floor((safeSeconds % 3600) / 60)
  const seconds = safeSeconds % 60

  if (locale === 'zh-CN') {
    if (hours > 0) return `${hours} 小时 ${minutes} 分钟`
    if (minutes > 0) return `${minutes} 分钟 ${seconds} 秒`
    return `${seconds} 秒`
  }

  if (hours > 0) return `${hours}h ${minutes}m`
  if (minutes > 0) return `${minutes}m ${seconds}s`
  return `${seconds}s`
}

/** 3D 卡片微倾斜结果 */
export interface TiltResult {
  /** CSS perspective transform 字符串 */
  transform: string
  /** 鼠标高光相对卡片左边缘百分比（0 ~ 100） */
  glowX: number
  /** 鼠标高光相对卡片顶边缘百分比（0 ~ 100） */
  glowY: number
}

/**
 * 计算卡片悬停时的 3D 微倾斜角度与流光追踪坐标
 * 原理：将指针相对卡片中心的归一化偏移 [-1, 1] 映射到 [-maxDeg, maxDeg]，
 * 鼠标偏右时绕 Y 轴正向旋转，鼠标偏上时绕 X 轴正向旋转，产生自然的物理按压/抬起感。
 */
export function computeTiltTransform(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  maxDeg = 7,
): TiltResult {
  if (rect.width <= 0 || rect.height <= 0) {
    return {
      transform: 'perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)',
      glowX: 50,
      glowY: 50,
    }
  }

  const relX = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  const relY = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height))

  // 归一化到 [-1, 1]
  const normX = (relX - 0.5) * 2
  const normY = (relY - 0.5) * 2

  const rotateY = Number((normX * maxDeg).toFixed(2))
  const rotateX = Number((-normY * maxDeg).toFixed(2))

  return {
    transform: `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale3d(1.018, 1.018, 1.018)`,
    glowX: Math.round(relX * 100),
    glowY: Math.round(relY * 100),
  }
}

/**
 * 游玩会话时长追踪器
 * 在游戏进行期间精确累计活跃时长（自动剔除暂停期间），并在停止或刷新时写入 StorageManager。
 */
export class PlayTimeTracker {
  private activeStartMs: number | null = null
  private accumulatedMs = 0
  private readonly storageManager: StorageManager
  private readonly nowProvider: () => number

  constructor(options?: {
    storageManager?: StorageManager
    nowProvider?: () => number
  }) {
    this.storageManager = options?.storageManager ?? defaultStorage
    this.nowProvider = options?.nowProvider ?? (() => Date.now())
  }

  /** 开始或恢复计时 */
  start(): void {
    if (this.activeStartMs !== null) return
    this.activeStartMs = this.nowProvider()
  }

  /** 暂停计时（将已产生的时间片段冻结到 accumulatedMs） */
  pause(): void {
    if (this.activeStartMs === null) return
    const delta = Math.max(0, this.nowProvider() - this.activeStartMs)
    this.accumulatedMs += delta
    this.activeStartMs = null
  }

  /**
   * 结算并将满整秒的游玩时长提交到本地持久化存储
   * @returns 本次提交的整秒数
   */
  flush(): number {
    if (this.activeStartMs !== null) {
      const now = this.nowProvider()
      this.accumulatedMs += Math.max(0, now - this.activeStartMs)
      this.activeStartMs = now
    }
    const wholeSeconds = Math.floor(this.accumulatedMs / 1000)
    if (wholeSeconds > 0) {
      this.accumulatedMs -= wholeSeconds * 1000
      this.storageManager.addPlayTime(wholeSeconds)
    }
    return wholeSeconds
  }

  /** 停止计时并结算剩余时长 */
  stop(): number {
    this.pause()
    return this.flush()
  }
}
