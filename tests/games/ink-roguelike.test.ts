/**
 * 《水墨肉鸽》核心战斗、卷轴抽取与关卡生成引擎单元测试
 * 覆盖伤害公式、加权不重复卷轴抽取、Buff 属性叠加、障碍安全区与 Boss 生成、
 * 扇形斩击、朱砂暴击爆炸、浓墨减速、墨影冲刺无敌帧以及通关/死亡状态机转换。
 */
import { describe, expect, it } from 'vitest'
import { getUnlockedStylesForStage, InkRoguelikeEngine } from '@/games/ink-roguelike/engine'
import {
  calculateDamage,
  computePlayerStats,
  rollScrollChoices,
  SCROLL_CATALOG,
} from '@/games/ink-roguelike/scrolls'

const idleInput = {
  moveX: 0,
  moveY: 0,
  aimAngle: 0,
  attacking: false,
  dashRequested: false,
}

describe('InkRoguelike Scrolls & Combat Formulas', () => {
  it('calculateDamage 应正确应用基础伤害与暴击 1.85 倍率', () => {
    const normal = calculateDamage(20, 0.5, () => 0.9)
    expect(normal).toEqual({ damage: 20, isCrit: false })

    const crit = calculateDamage(20, 0.5, () => 0.1)
    expect(crit).toEqual({ damage: 37, isCrit: true })
  })

  it('rollScrollChoices 应每次抽取 3 张不重复卷轴并过滤已满层卷轴', () => {
    const choices = rollScrollChoices({}, 3, () => 0.35)
    expect(choices).toHaveLength(3)
    const ids = new Set(choices.map((c) => c.id))
    expect(ids.size).toBe(3)

    // 将除最后 2 种外的所有卷轴升至满层，仅剩 2 种可抽
    const maxed: Record<string, number> = {}
    for (const item of SCROLL_CATALOG.slice(0, SCROLL_CATALOG.length - 2)) {
      maxed[item.id] = item.maxStacks
    }
    const remainingChoices = rollScrollChoices(maxed, 3, () => 0.5)
    expect(remainingChoices).toHaveLength(2)
  })

  it('computePlayerStats 应随卷轴叠加正确提升飞剑数、范围、移速与暴击率', () => {
    const base = computePlayerStats({})
    const buffed = computePlayerStats({
      thousand_swords: 2,
      heavy_ink: 2,
      cinnabar_seal: 2,
      snow_step: 2,
      sword_heart: 2,
    })

    expect(buffed.swordCount).toBe(base.swordCount + 2)
    expect(buffed.slashRadius).toBeGreaterThan(base.slashRadius)
    expect(buffed.moveSpeed).toBeGreaterThan(base.moveSpeed)
    expect(buffed.dashCooldownSec).toBeLessThan(base.dashCooldownSec)
    expect(buffed.critChance).toBeGreaterThan(base.critChance)
    expect(buffed.critExplosionDamage).toBeGreaterThan(0)
    expect(buffed.slowFactor).toBeLessThan(1)
  })
})

describe('InkRoguelikeEngine', () => {
  it('关卡生成应保证中心安全区无障碍，且每第 3 关必定生成水墨 Boss', () => {
    const engine = new InkRoguelikeEngine(() => 0.42)
    expect(engine.stage).toBe(1)
    expect(engine.enemies.some((e) => e.kind === 'boss')).toBe(false)

    for (const obs of engine.obstacles) {
      expect(Math.hypot(obs.x - engine.player.x, obs.y - engine.player.y)).toBeGreaterThanOrEqual(130)
    }

    engine.generateStage(3)
    expect(engine.enemies.some((e) => e.kind === 'boss')).toBe(true)

    engine.generateStage(6)
    expect(engine.enemies.some((e) => e.kind === 'boss')).toBe(true)
  })

  it('挥砍应命中扇形前方敌人，并支持浓墨减速与朱砂暴击范围溅射', () => {
    // 使用固定 rng=0.01 保证必定触发暴击
    const engine = new InkRoguelikeEngine(() => 0.01)
    engine.obstacles = []
    engine.scrollStacks = { heavy_ink: 1, cinnabar_seal: 1, thousand_swords: 1 }
    engine.stats = computePlayerStats(engine.scrollStacks)

    // 放置 2 个紧邻的敌人：1 个在玩家正前方挥砍范围内，另 1 个在其旁侧爆炸溅射范围内
    engine.enemies = [
      {
        id: 101,
        kind: 'golem',
        x: engine.player.x + 50,
        y: engine.player.y,
        radius: 18,
        hp: 200,
        maxHp: 200,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
      {
        id: 102,
        kind: 'golem',
        x: engine.player.x + 70,
        y: engine.player.y + 45,
        radius: 18,
        hp: 200,
        maxHp: 200,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    const ev = engine.step(0.016, {
      ...idleInput,
      aimAngle: 0,
      attacking: true,
    })

    expect(ev.slashed).toBe(true)
    expect(ev.explosions.length).toBeGreaterThanOrEqual(1)
    // 万剑归宗 1 层 -> 发射 2 道飞剑
    expect(engine.projectiles.filter((p) => p.fromPlayer)).toHaveLength(2)
    // 主目标受到暴击伤害并附带浓墨减速
    expect(engine.enemies[0].hp).toBeLessThan(200)
    expect(engine.enemies[0].slowTimerSec).toBeGreaterThan(0)
    // 旁侧敌人受到朱砂暴击爆炸溅射
    expect(engine.enemies[1].hp).toBeLessThan(200)
  })

  it('墨影冲刺应赋予无敌帧，期间接触敌人不掉血', () => {
    const engine = new InkRoguelikeEngine(() => 0.5)
    engine.obstacles = []
    engine.enemies = [
      {
        id: 201,
        kind: 'bamboo',
        x: engine.player.x + 10,
        y: engine.player.y,
        radius: 16,
        hp: 100,
        maxHp: 100,
        speed: 0,
        damage: 25,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    const hpBefore = engine.player.hp
    const ev = engine.step(0.016, {
      ...idleInput,
      moveX: 1,
      dashRequested: true,
    })

    expect(ev.dashed).toBe(true)
    expect(ev.playerHurt).toBe(false)
    expect(engine.player.invulnTimerSec).toBeGreaterThan(0)
    expect(engine.player.hp).toBe(hpBefore)
  })

  it('清空全部波次敌人后应进入 scroll_choice，选择丹青回春后回血并进入下一关', () => {
    const engine = new InkRoguelikeEngine(() => 0.5)
    engine.obstacles = []
    engine.pendingWaveQueue = []
    engine.player.hp = 60
    engine.enemies = [
      {
        id: 301,
        kind: 'bamboo',
        x: engine.player.x + 30,
        y: engine.player.y,
        radius: 14,
        hp: 5,
        maxHp: 40,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    const ev = engine.step(0.016, { ...idleInput, attacking: true })
    expect(ev.stageCleared).toBe(true)
    expect(engine.phase).toBe('scroll_choice')
    expect(engine.pendingChoices).toHaveLength(3)

    // 强制在待选项中确保存在 ink_recovery 来验证回血效果
    engine.pendingChoices[0] = SCROLL_CATALOG.find((s) => s.id === 'ink_recovery')!
    expect(engine.chooseScroll('ink_recovery')).toBe(true)

    expect(engine.phase).toBe('playing')
    expect(engine.stage).toBe(2)
    expect(engine.player.maxHp).toBe(120)
    expect(engine.player.hp).toBe(95)
  })

  it('玩家血量归零时应触发 game_over，并可通过 reset 复原', () => {
    const engine = new InkRoguelikeEngine(() => 0.5)
    engine.obstacles = []
    engine.player.hp = 10
    engine.enemies = [
      {
        id: 401,
        kind: 'golem',
        x: engine.player.x + 5,
        y: engine.player.y,
        radius: 18,
        hp: 100,
        maxHp: 100,
        speed: 0,
        damage: 25,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    const ev = engine.step(0.016, idleInput)
    expect(ev.playerHurt).toBe(true)
    expect(ev.gameOver).toBe(true)
    expect(engine.phase).toBe('game_over')
    expect(engine.player.hp).toBe(0)

    engine.reset()
    expect(engine.phase).toBe('playing')
    expect(engine.stage).toBe(1)
    expect(engine.player.hp).toBe(100)
  })

  it('开启 autoAim 自动索敌后应自动锁定最近敌人挥砍并在冲刺时生成残影', () => {
    const engine = new InkRoguelikeEngine(() => 0.5)
    engine.obstacles = []
    engine.enemies = [
      {
        id: 501,
        kind: 'bamboo',
        x: engine.player.x + 240,
        y: engine.player.y,
        radius: 14,
        hp: 60,
        maxHp: 60,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
      {
        id: 502,
        kind: 'bamboo',
        x: engine.player.x,
        y: engine.player.y - 48, // 正上方更近的敌人
        radius: 14,
        hp: 60,
        maxHp: 60,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    // 传入 aimAngle = 0（向右），但开启 autoAim 应自动转向正上方 (-PI/2) 攻击 502 号敌人
    const ev = engine.step(0.016, {
      ...idleInput,
      aimAngle: 0,
      attacking: true,
      autoAim: true,
      dashRequested: true,
    })

    expect(ev.slashed).toBe(true)
    expect(ev.dashed).toBe(true)
    expect(engine.lockedTargetId).toBe(502)
    expect(engine.player.aimAngle).toBeCloseTo(-Math.PI / 2, 2)
    expect(engine.enemies[1].hp).toBeLessThan(60)
    expect(engine.afterimages.length).toBeGreaterThanOrEqual(1)
  })

  it('攻击方式应随关卡等级逐步解锁，且所有已解锁招式各自独立冷却并可同帧齐发', () => {
    expect(getUnlockedStylesForStage(1)).toEqual(['sword'])
    expect(getUnlockedStylesForStage(2)).toEqual(['sword', 'ink_ring'])
    expect(getUnlockedStylesForStage(3)).toEqual(['sword', 'ink_ring', 'spear_wave'])
    expect(getUnlockedStylesForStage(4)).toEqual(['sword', 'ink_ring', 'spear_wave', 'ink_thunder'])

    const engine = new InkRoguelikeEngine(() => 0.5)
    // 升至第 4 关解锁全部 4 种武学招式
    engine.generateStage(4)
    engine.obstacles = []
    engine.pendingWaveQueue = []
    engine.enemies = [
      {
        id: 601,
        kind: 'golem',
        x: engine.player.x + 210,
        y: engine.player.y,
        radius: 18,
        hp: 400,
        maxHp: 400,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
      {
        id: 602,
        kind: 'bamboo',
        x: engine.player.x - 60,
        y: engine.player.y,
        radius: 14,
        hp: 150,
        maxHp: 150,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]

    // 注入一颗路径上的敌方弹幕，验证长枪同时震碎弹幕
    engine.projectiles.push({
      id: 999,
      fromPlayer: false,
      variant: 'enemy_orb',
      x: engine.player.x + 120,
      y: engine.player.y,
      vx: -50,
      vy: 0,
      radius: 6,
      damage: 10,
      pierceLeft: 1,
      lifeSec: 2,
      spinAngle: 0,
      hitEnemyIds: [],
    })

    // 单步攻击：四大招式同时齐发！
    const ev = engine.step(0.016, { ...idleInput, aimAngle: 0, attacking: true })
    expect(ev.slashed).toBe(true)
    expect(ev.thunderStruck).toBe(true)
    // 同时产生快剑飞剑、八方墨阵剑轮、泼墨长枪光束与落雷墨柱
    expect(engine.projectiles.some((p) => p.variant === 'sword')).toBe(true)
    expect(engine.projectiles.some((p) => p.variant === 'chakram')).toBe(true)
    expect(engine.spearBeams).toHaveLength(1)
    expect(engine.thunderEffects.length).toBeGreaterThanOrEqual(1)
    expect(engine.projectiles.some((p) => p.id === 999)).toBe(false)
    // 身后与远处的敌人均同时受击
    expect(engine.enemies[0].hp).toBeLessThan(400)
    expect(engine.enemies[1].hp).toBeLessThan(150)
    // 四种招式独立进入冷却，且快剑冷却短于落雷冷却
    expect(engine.player.styleCooldowns.sword).toBeGreaterThan(0)
    expect(engine.player.styleCooldowns.ink_thunder).toBeGreaterThan(engine.player.styleCooldowns.sword)
  })

  it('御剑护体、绝技墨莲破阵与多波次增援机制应正常运作', () => {
    const engine = new InkRoguelikeEngine(() => 0.5)
    expect(engine.totalWaves).toBe(2)
    expect(engine.pendingWaveQueue).toHaveLength(1)

    // 模拟清光第 1 波后不会直接通关，而是激活第 2 波召唤预警阵
    engine.enemies = []
    engine.obstacles = []
    for (let i = 0; i < 20; i++) {
      engine.step(0.05, idleInput)
    }
    expect(engine.phase).toBe('playing')
    expect(engine.currentWave).toBe(2)
    expect(engine.spawnPortals.length).toBeGreaterThan(0)

    // 验证绝技「墨莲破阵」清弹幕与巨额伤害
    engine.player.ultimateCharge = 100
    engine.enemies = [
      {
        id: 701,
        kind: 'golem',
        x: engine.player.x + 120,
        y: engine.player.y,
        radius: 18,
        hp: 200,
        maxHp: 200,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]
    const ultEv = engine.step(0.016, { ...idleInput, ultimateRequested: true })
    expect(ultEv.ultimateCast).toBe(true)
    expect(engine.player.ultimateCharge).toBe(0)
    expect(engine.lotusEffects).toHaveLength(1)
    expect(engine.enemies[0].hp).toBeLessThan(200)

    // 验证「御剑护体」环绕灵剑自动斩击近距离妖兽
    engine.scrollStacks = { orbit_swords: 1 }
    engine.stats = computePlayerStats(engine.scrollStacks)
    engine.player.orbitAngle = 0
    engine.enemies = [
      {
        id: 702,
        kind: 'bamboo',
        x: engine.player.x + 48,
        y: engine.player.y,
        radius: 14,
        hp: 80,
        maxHp: 80,
        speed: 0,
        damage: 10,
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      },
    ]
    engine.step(0.016, idleInput)
    expect(engine.enemies[0].hp).toBeLessThan(80)
  })
})
