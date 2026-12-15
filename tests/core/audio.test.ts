/**
 * Web Audio 程序化音效合成器单元测试（SoundEngine）
 * 通过注入模拟的 AudioContextLike 验证静音阻断、状态唤醒、振荡器/噪声节点创建与全音效预设播放。
 */
import { describe, expect, it, vi } from 'vitest'
import { type AudioContextLike, SoundEngine, type SoundEffectType } from '@/core/audio'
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

/** 创建可观测调用次数的 Mock AudioContext */
function createMockAudioContext(initialState: 'running' | 'suspended' = 'running') {
  const resume = vi.fn().mockResolvedValue(undefined)
  const oscStart = vi.fn()
  const oscStop = vi.fn()
  const bufferStart = vi.fn()

  const createOscillator = vi.fn(() => ({
    type: 'sine',
    frequency: {
      setValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
    start: oscStart,
    stop: oscStop,
  }))

  const createGain = vi.fn(() => ({
    gain: {
      setValueAtTime: vi.fn(),
      linearRampToValueAtTime: vi.fn(),
      exponentialRampToValueAtTime: vi.fn(),
    },
    connect: vi.fn(),
  }))

  const createBuffer = vi.fn((_channels: number, length: number) => ({
    getChannelData: () => new Float32Array(length),
  }))

  const createBufferSource = vi.fn(() => ({
    buffer: null,
    connect: vi.fn(),
    start: bufferStart,
  }))

  const ctx = {
    currentTime: 0,
    state: initialState,
    sampleRate: 44100,
    destination: {} as AudioNode,
    resume,
    createOscillator,
    createGain,
    createBuffer,
    createBufferSource,
  } as unknown as AudioContextLike

  return {
    ctx,
    spies: {
      resume,
      createOscillator,
      createGain,
      createBuffer,
      createBufferSource,
      oscStart,
      bufferStart,
    },
  }
}

describe('SoundEngine', () => {
  it('处于静音或音量为 0 时不应创建或触发音频节点', () => {
    const storageManager = createMemoryStorage()
    const { ctx, spies } = createMockAudioContext()
    const factory = vi.fn(() => ctx)
    const engine = new SoundEngine({ contextFactory: factory, storageManager })

    engine.setMuted(true)
    engine.play('click')
    expect(factory).not.toHaveBeenCalled()

    engine.setMuted(false)
    engine.setVolume(0)
    engine.play('click')
    expect(factory).not.toHaveBeenCalled()
    expect(spies.createOscillator).not.toHaveBeenCalled()
  })

  it('当 AudioContext 处于 suspended 状态时应自动调用 resume() 并触发振荡器', () => {
    const storageManager = createMemoryStorage()
    const { ctx, spies } = createMockAudioContext('suspended')
    const engine = new SoundEngine({ contextFactory: () => ctx, storageManager })

    engine.play('tetris')
    expect(spies.resume).toHaveBeenCalledTimes(1)
    // tetris 预设包含 4 个和弦音符
    expect(spies.createOscillator).toHaveBeenCalledTimes(4)
    expect(spies.oscStart).toHaveBeenCalledTimes(4)
  })

  it('切换静音与音量设置应正确持久化到 StorageManager', () => {
    const storageManager = createMemoryStorage()
    const { ctx } = createMockAudioContext()
    const engine = new SoundEngine({ contextFactory: () => ctx, storageManager })

    expect(engine.isMuted()).toBe(false)
    expect(engine.toggleMute()).toBe(true)
    expect(storageManager.getAudioSettings().muted).toBe(true)

    engine.setVolume(0.45)
    expect(engine.getVolume()).toBe(0.45)
    expect(storageManager.getAudioSettings().volume).toBe(0.45)
  })

  it('应能正常合成并播放全部内置音效类型而不抛出错误', () => {
    const storageManager = createMemoryStorage()
    const { ctx, spies } = createMockAudioContext('running')
    const engine = new SoundEngine({ contextFactory: () => ctx, storageManager })

    const allEffects: SoundEffectType[] = [
      'click',
      'hover',
      'move',
      'rotate',
      'drop',
      'clear',
      'tetris',
      'hit',
      'pocket',
      'slash',
      'dash',
      'levelUp',
      'gameOver',
      'victory',
    ]

    for (const effect of allEffects) {
      expect(() => engine.play(effect, 1.1)).not.toThrow()
    }

    // slash 和 dash 均会创建白噪声脉冲缓冲
    expect(spies.createBufferSource).toHaveBeenCalledTimes(2)
    expect(spies.bufferStart).toHaveBeenCalledTimes(2)
  })
})
