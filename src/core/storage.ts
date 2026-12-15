/**
 * 本地持久化存储管理模块（localStorage 封装）
 * 统一管理玩家档案（昵称、总游玩时长）、各游戏最高分、关卡进度、全局音频/主题/语言设置。
 * 所有读写操作均带命名空间隔离与异常兜底处理，保证无后端环境下的数据一致性与容错性。
 */

/** 支持的界面语言代码 */
export type SupportedLocale = 'zh-CN' | 'en-US'

/** 支持的主题模式：深色赛博糖果（默认）或亮色糖果 */
export type ThemeMode = 'dark' | 'light'

/** 全局音频设置 */
export interface AudioSettings {
  /** 是否静音 */
  muted: boolean
  /** 全局音量（0.0 ~ 1.0） */
  volume: number
}

/** 玩家本地档案数据结构 */
export interface PlayerProfile {
  /** 玩家昵称 */
  nickname: string
  /** 累计游玩总时长（单位：秒） */
  totalPlaySeconds: number
  /** 档案创建时间（ISO 字符串） */
  createdAt: string
}

/** 通用持久化存储接口（便于测试环境注入内存 Mock 或浏览器 localStorage） */
export interface StorageAdapter {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** 存储键名常量（统一前缀避免与其他应用冲突） */
export const STORAGE_KEYS = {
  PROFILE: 'candy_box:profile',
  HIGH_SCORES: 'candy_box:high_scores',
  GAME_PROGRESS: 'candy_box:game_progress',
  GAME_SETTINGS: 'candy_box:game_settings',
  AUDIO: 'candy_box:audio',
  THEME: 'candy_box:theme',
  LOCALE: 'candy_box:locale',
} as const

/** 默认玩家档案 */
const DEFAULT_PROFILE: PlayerProfile = {
  nickname: 'CandyPlayer',
  totalPlaySeconds: 0,
  createdAt: '2026-01-01T00:00:00.000Z',
}

/** 默认音频配置 */
const DEFAULT_AUDIO: AudioSettings = {
  muted: false,
  volume: 0.7,
}

/**
 * 创建基于内存的回退存储适配器
 * 当运行在无 DOM 环境或隐私模式禁用 localStorage 时，保证应用不会崩溃。
 */
function createMemoryStorage(): StorageAdapter {
  const store = new Map<string, string>()
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
    removeItem: (key) => {
      store.delete(key)
    },
  }
}

/**
 * 获取安全的 StorageAdapter 实例
 * 优先探测全局 localStorage 是否可用（某些浏览器隐身模式访问 localStorage 会抛 SecurityError）。
 */
function resolveDefaultStorage(): StorageAdapter {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      const testKey = '__candy_storage_probe__'
      globalThis.localStorage.setItem(testKey, '1')
      globalThis.localStorage.removeItem(testKey)
      return globalThis.localStorage
    }
  } catch {
    // 浏览器禁用存储时降级为内存存储，避免白屏
  }
  return createMemoryStorage()
}

/**
 * 游戏盒统一本地存储管理器
 */
export class StorageManager {
  private readonly adapter: StorageAdapter

  /**
   * @param adapter 可选存储适配器，默认自动探测浏览器 localStorage
   */
  constructor(adapter?: StorageAdapter) {
    this.adapter = adapter ?? resolveDefaultStorage()
  }

  /**
   * 安全读取并反序列化 JSON 数据
   * 当键不存在或 JSON 损坏时返回默认值，防止脏数据阻断游戏加载。
   */
  private readJson<T>(key: string, fallback: T): T {
    try {
      const raw = this.adapter.getItem(key)
      if (!raw) return fallback
      return JSON.parse(raw) as T
    } catch {
      return fallback
    }
  }

  /**
   * 安全序列化并写入 JSON 数据
   */
  private writeJson<T>(key: string, value: T): void {
    try {
      this.adapter.setItem(key, JSON.stringify(value))
    } catch {
      // 存储配额溢出或受限时静默降级，不影响当前游戏帧运行
    }
  }

  // ==================== 玩家档案 ====================

  /** 获取玩家本地档案 */
  getProfile(): PlayerProfile {
    const stored = this.readJson<Partial<PlayerProfile>>(STORAGE_KEYS.PROFILE, {})
    return {
      nickname: typeof stored.nickname === 'string' && stored.nickname.trim() ? stored.nickname : DEFAULT_PROFILE.nickname,
      totalPlaySeconds: typeof stored.totalPlaySeconds === 'number' && stored.totalPlaySeconds >= 0 ? stored.totalPlaySeconds : 0,
      createdAt: typeof stored.createdAt === 'string' ? stored.createdAt : new Date().toISOString(),
    }
  }

  /** 更新玩家昵称（自动裁剪首尾空白并限制长度） */
  setNickname(nickname: string): PlayerProfile {
    const sanitized = nickname.trim().slice(0, 24) || DEFAULT_PROFILE.nickname
    const profile = { ...this.getProfile(), nickname: sanitized }
    this.writeJson(STORAGE_KEYS.PROFILE, profile)
    return profile
  }

  /**
   * 累加游玩时长（单位：秒）
   * 仅接受正整数/正数增量，避免误传负数导致总时长倒退。
   */
  addPlayTime(seconds: number): PlayerProfile {
    if (!Number.isFinite(seconds) || seconds <= 0) {
      return this.getProfile()
    }
    const profile = this.getProfile()
    profile.totalPlaySeconds = Math.round(profile.totalPlaySeconds + seconds)
    this.writeJson(STORAGE_KEYS.PROFILE, profile)
    return profile
  }

  // ==================== 最高分管理 ====================

  /** 获取所有游戏的最高分映射表（key 为游戏 highScoreKey） */
  getAllHighScores(): Record<string, number> {
    const raw = this.readJson<Record<string, unknown>>(STORAGE_KEYS.HIGH_SCORES, {})
    const result: Record<string, number> = {}
    for (const [k, v] of Object.entries(raw)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
        result[k] = v
      }
    }
    return result
  }

  /** 获取指定游戏最高分 */
  getHighScore(scoreKey: string): number {
    return this.getAllHighScores()[scoreKey] ?? 0
  }

  /**
   * 尝试更新指定游戏最高分
   * 仅当新分数严格大于历史最高分时才覆写，返回是否刷新纪录与最新最高分。
   */
  updateHighScore(scoreKey: string, score: number): { isNewRecord: boolean; highScore: number } {
    if (!Number.isFinite(score) || score < 0) {
      return { isNewRecord: false, highScore: this.getHighScore(scoreKey) }
    }
    const scores = this.getAllHighScores()
    const previous = scores[scoreKey] ?? 0
    if (score > previous) {
      scores[scoreKey] = score
      this.writeJson(STORAGE_KEYS.HIGH_SCORES, scores)
      return { isNewRecord: true, highScore: score }
    }
    return { isNewRecord: false, highScore: previous }
  }

  // ==================== 关卡进度与游戏独立设置 ====================

  /** 获取指定游戏的进度数据 */
  getGameProgress<T extends Record<string, unknown>>(gameId: string, fallback: T): T {
    const all = this.readJson<Record<string, unknown>>(STORAGE_KEYS.GAME_PROGRESS, {})
    const item = all[gameId]
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return { ...fallback, ...(item as Partial<T>) }
    }
    return fallback
  }

  /** 保存指定游戏的进度数据 */
  saveGameProgress<T extends Record<string, unknown>>(gameId: string, progress: T): void {
    const all = this.readJson<Record<string, unknown>>(STORAGE_KEYS.GAME_PROGRESS, {})
    all[gameId] = progress
    this.writeJson(STORAGE_KEYS.GAME_PROGRESS, all)
  }

  /** 获取指定游戏的独立设置 */
  getGameSettings<T extends Record<string, unknown>>(gameId: string, fallback: T): T {
    const all = this.readJson<Record<string, unknown>>(STORAGE_KEYS.GAME_SETTINGS, {})
    const item = all[gameId]
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      return { ...fallback, ...(item as Partial<T>) }
    }
    return fallback
  }

  /** 保存指定游戏的独立设置 */
  saveGameSettings<T extends Record<string, unknown>>(gameId: string, settings: T): void {
    const all = this.readJson<Record<string, unknown>>(STORAGE_KEYS.GAME_SETTINGS, {})
    all[gameId] = settings
    this.writeJson(STORAGE_KEYS.GAME_SETTINGS, all)
  }

  // ==================== 全局偏好设置（音效、主题、语言） ====================

  /** 获取全局音频设置 */
  getAudioSettings(): AudioSettings {
    const stored = this.readJson<Partial<AudioSettings>>(STORAGE_KEYS.AUDIO, {})
    const volume = typeof stored.volume === 'number' && Number.isFinite(stored.volume)
      ? Math.min(1, Math.max(0, stored.volume))
      : DEFAULT_AUDIO.volume
    return {
      muted: typeof stored.muted === 'boolean' ? stored.muted : DEFAULT_AUDIO.muted,
      volume,
    }
  }

  /** 保存全局音频设置（音量会自动钳制在 [0, 1] 区间） */
  saveAudioSettings(settings: Partial<AudioSettings>): AudioSettings {
    const current = this.getAudioSettings()
    const next: AudioSettings = {
      muted: settings.muted ?? current.muted,
      volume: settings.volume !== undefined
        ? Math.min(1, Math.max(0, settings.volume))
        : current.volume,
    }
    this.writeJson(STORAGE_KEYS.AUDIO, next)
    return next
  }

  /** 获取主题模式（默认深色赛博糖果 dark） */
  getTheme(): ThemeMode {
    const val = this.adapter.getItem(STORAGE_KEYS.THEME)
    return val === 'light' ? 'light' : 'dark'
  }

  /** 保存主题模式 */
  setTheme(theme: ThemeMode): void {
    this.adapter.setItem(STORAGE_KEYS.THEME, theme)
  }

  /** 获取语言设置（默认简体中文 zh-CN） */
  getLocale(): SupportedLocale {
    const val = this.adapter.getItem(STORAGE_KEYS.LOCALE)
    return val === 'en-US' ? 'en-US' : 'zh-CN'
  }

  /** 保存语言设置 */
  setLocale(locale: SupportedLocale): void {
    this.adapter.setItem(STORAGE_KEYS.LOCALE, locale)
  }

  /** 清空所有 Candy Game Box 持久化数据 */
  clearAll(): void {
    Object.values(STORAGE_KEYS).forEach((key) => {
      this.adapter.removeItem(key)
    })
  }
}

/** 全局单例存储管理器 */
export const storage = new StorageManager()
