/**
 * Web Audio API 程序化音效合成引擎
 * 无需加载任何外部 MP3/WAV 资源，完全通过振荡器（OscillatorNode）、增益包络（GainNode）与白噪声缓冲
 * 实时合成清脆的赛博糖果 UI 点击、方块消除、桌球碰撞、水墨剑气、升级祝福等游戏音效。
 */

import { type AudioSettings, StorageManager, storage as defaultStorage } from './storage'

/** 内置音效类型枚举 */
export type SoundEffectType =
  | 'click'       // UI 按钮清脆点击
  | 'hover'       // 卡片轻微悬停提示音
  | 'move'        // 俄罗斯方块左右移动
  | 'rotate'      // 俄罗斯方块旋转
  | 'drop'        // 方块落底/硬降
  | 'clear'       // 消行基础音效
  | 'tetris'      // 四连消（Tetris）华丽和弦
  | 'hit'         // 桌球碰撞/受击反馈
  | 'pocket'      // 桌球进袋提示音
  | 'slash'       // 水墨剑客挥砍剑气
  | 'dash'        // 水墨冲刺破空声
  | 'levelUp'     // 升级/获得卷轴祝福上升琶音
  | 'gameOver'    // 游戏结束下行音阶
  | 'victory'     // 胜利欢呼和弦

/** 最小化的 AudioContext 接口抽象，方便在 Vitest 中无浏览器音频硬件时注入 Mock */
export interface AudioContextLike {
  readonly currentTime: number
  readonly state: string
  readonly sampleRate: number
  readonly destination: AudioNode
  resume(): Promise<void>
  createOscillator(): OscillatorNode
  createGain(): GainNode
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBuffer
  createBufferSource(): AudioBufferSourceNode
}

export type AudioContextFactory = () => AudioContextLike | null

/**
 * 默认浏览器 AudioContext 工厂函数
 * 使用延迟初始化策略，避免在用户尚未产生交互前触发浏览器的自动播放拦截警告。
 */
function defaultAudioContextFactory(): AudioContextLike | null {
  if (typeof window === 'undefined') return null
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!Ctor) return null
  return new Ctor()
}

/**
 * 程序化音效合成器类
 */
export class SoundEngine {
  private ctx: AudioContextLike | null = null
  private readonly ctxFactory: AudioContextFactory
  private readonly storageManager: StorageManager
  private settings: AudioSettings

  constructor(options?: {
    contextFactory?: AudioContextFactory
    storageManager?: StorageManager
  }) {
    this.ctxFactory = options?.contextFactory ?? defaultAudioContextFactory
    this.storageManager = options?.storageManager ?? defaultStorage
    this.settings = this.storageManager.getAudioSettings()
  }

  /** 获取当前音频设置副本 */
  getSettings(): AudioSettings {
    return { ...this.settings }
  }

  /** 是否处于静音状态 */
  isMuted(): boolean {
    return this.settings.muted
  }

  /** 获取当前全局音量（0.0 ~ 1.0） */
  getVolume(): number {
    return this.settings.volume
  }

  /** 切换静音状态并持久化 */
  toggleMute(): boolean {
    this.settings = this.storageManager.saveAudioSettings({ muted: !this.settings.muted })
    return this.settings.muted
  }

  /** 设置静音状态并持久化 */
  setMuted(muted: boolean): void {
    this.settings = this.storageManager.saveAudioSettings({ muted })
  }

  /** 设置全局音量并持久化 */
  setVolume(volume: number): void {
    this.settings = this.storageManager.saveAudioSettings({ volume })
  }

  /**
   * 懒加载并唤醒 AudioContext
   * 现代浏览器要求在用户手势事件内调用 resume() 才能解除 suspended 状态。
   */
  private ensureContext(): AudioContextLike | null {
    if (this.settings.muted || this.settings.volume <= 0) {
      return null
    }
    if (!this.ctx) {
      this.ctx = this.ctxFactory()
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {
        // 忽略在非手势上下文中调用 resume 的权限异常
      })
    }
    return this.ctx
  }

  /**
   * 播放单音包络辅助方法
   * 通过指数衰减（exponentialRampToValueAtTime）消除波形截断造成的“咔哒”爆音。
   */
  private playTone(
    ctx: AudioContextLike,
    options: {
      type: OscillatorType
      startFreq: number
      endFreq?: number
      duration: number
      delay?: number
      gain?: number
    },
  ): void {
    const startTime = ctx.currentTime + (options.delay ?? 0)
    const osc = ctx.createOscillator()
    const gainNode = ctx.createGain()

    osc.type = options.type
    osc.frequency.setValueAtTime(options.startFreq, startTime)
    if (options.endFreq !== undefined && options.endFreq !== options.startFreq) {
      // 指数频率滑音比线性滑音更符合人耳对音高的对数感知
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), startTime + options.duration)
    }

    const peakGain = Math.max(0.001, (options.gain ?? 0.25) * this.settings.volume)
    gainNode.gain.setValueAtTime(0.0001, startTime)
    gainNode.gain.linearRampToValueAtTime(peakGain, startTime + 0.01)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + options.duration)

    osc.connect(gainNode)
    gainNode.connect(ctx.destination)

    osc.start(startTime)
    osc.stop(startTime + options.duration + 0.02)
  }

  /**
   * 合成短促白噪声脉冲（用于模拟水墨挥砍风声、冲刺或桌球清脆碰撞）
   */
  private playNoiseBurst(ctx: AudioContextLike, duration: number, gain = 0.18): void {
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration))
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i++) {
      // 随时间线性衰减的白噪声，营造“破空”或“摩擦”质感
      data[i] = (Math.random() * 2 - 1) * (1 - i / length)
    }

    const source = ctx.createBufferSource()
    source.buffer = buffer

    const gainNode = ctx.createGain()
    const peakGain = Math.max(0.001, gain * this.settings.volume)
    gainNode.gain.setValueAtTime(peakGain, ctx.currentTime)
    gainNode.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration)

    source.connect(gainNode)
    gainNode.connect(ctx.destination)
    source.start(ctx.currentTime)
  }

  /**
   * 触发指定类型的程序化音效
   * @param effect 音效类型
   * @param intensity 可选强度系数（例如桌球撞击速度越快，音调与响度略高，范围 0.2 ~ 1.5）
   */
  play(effect: SoundEffectType, intensity = 1): void {
    const ctx = this.ensureContext()
    if (!ctx) return

    const clampedIntensity = Math.min(1.5, Math.max(0.2, intensity))

    switch (effect) {
      case 'click':
        this.playTone(ctx, { type: 'triangle', startFreq: 720, endFreq: 420, duration: 0.06, gain: 0.2 })
        break
      case 'hover':
        this.playTone(ctx, { type: 'sine', startFreq: 520, endFreq: 640, duration: 0.04, gain: 0.08 })
        break
      case 'move':
        this.playTone(ctx, { type: 'sine', startFreq: 340, endFreq: 380, duration: 0.04, gain: 0.12 })
        break
      case 'rotate':
        this.playTone(ctx, { type: 'triangle', startFreq: 480, endFreq: 680, duration: 0.07, gain: 0.16 })
        break
      case 'drop':
        this.playTone(ctx, { type: 'triangle', startFreq: 200, endFreq: 70, duration: 0.12, gain: 0.28 })
        break
      case 'clear':
        this.playTone(ctx, { type: 'sine', startFreq: 523.25, endFreq: 783.99, duration: 0.14, gain: 0.24 })
        this.playTone(ctx, { type: 'triangle', startFreq: 659.25, endFreq: 1046.5, duration: 0.18, delay: 0.05, gain: 0.2 })
        break
      case 'tetris':
        // C5 - E5 - G5 - C6 糖果霓虹上行琶音
        ;[523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          this.playTone(ctx, {
            type: 'triangle',
            startFreq: freq,
            endFreq: freq * 1.04,
            duration: 0.22,
            delay: idx * 0.055,
            gain: 0.24,
          })
        })
        break
      case 'hit':
        // 高频短促正弦 + 微量冲击模拟台球刚体撞击声
        this.playTone(ctx, {
          type: 'sine',
          startFreq: 900 + clampedIntensity * 350,
          endFreq: 220,
          duration: 0.055,
          gain: 0.25 * clampedIntensity,
        })
        break
      case 'pocket':
        this.playTone(ctx, { type: 'sine', startFreq: 392, endFreq: 587.33, duration: 0.12, gain: 0.22 })
        this.playTone(ctx, { type: 'triangle', startFreq: 587.33, endFreq: 880, duration: 0.18, delay: 0.07, gain: 0.22 })
        break
      case 'slash':
        this.playNoiseBurst(ctx, 0.11, 0.2)
        this.playTone(ctx, { type: 'sawtooth', startFreq: 420, endFreq: 130, duration: 0.12, gain: 0.14 })
        break
      case 'dash':
        this.playNoiseBurst(ctx, 0.14, 0.18)
        this.playTone(ctx, { type: 'sine', startFreq: 280, endFreq: 620, duration: 0.12, gain: 0.15 })
        break
      case 'levelUp':
        ;[440, 554.37, 659.25, 880].forEach((freq, idx) => {
          this.playTone(ctx, { type: 'sine', startFreq: freq, duration: 0.18, delay: idx * 0.06, gain: 0.22 })
        })
        break
      case 'gameOver':
        ;[392, 349.23, 311.13, 261.63].forEach((freq, idx) => {
          this.playTone(ctx, { type: 'sawtooth', startFreq: freq, endFreq: freq * 0.94, duration: 0.22, delay: idx * 0.1, gain: 0.16 })
        })
        break
      case 'victory':
        ;[523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((freq, idx) => {
          this.playTone(ctx, { type: 'triangle', startFreq: freq, duration: 0.28, delay: idx * 0.07, gain: 0.22 })
        })
        break
    }
  }
}

/** 全局单例音效合成器 */
export const soundEngine = new SoundEngine()
