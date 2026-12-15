/**
 * 《水墨肉鸽》核心战斗与多波次闯关引擎（纯 TypeScript，与 Vue/Canvas 解耦）
 * 涵盖：
 * - 四大武学攻击方式：青霜快剑、八方墨阵、落雷墨柱、泼墨长枪
 * - 被动「御剑护体」灵剑绕身格挡弹幕、「墨雷引」天雷共鸣、以及满能绝技「墨莲破阵」
 * - 多波次增援（每关 2~3 波，带水墨召唤预警阵），让每轮体验饱满持久
 * - 房间制障碍安全区、Space 墨影冲刺无敌帧与过关 3 选 1 卷轴祝福
 */

import { calculateDamage, computePlayerStats, rollScrollChoices } from './scrolls'
import {
  ARENA_HEIGHT,
  ARENA_PADDING,
  ARENA_WIDTH,
  type AttackStyle,
  type DamagePopup,
  type DashAfterimage,
  type EnemyKind,
  type InkEnemy,
  type InkObstacle,
  type InkPhase,
  type InkPlayerState,
  type InkProjectile,
  type InkStepEvents,
  type LotusUltimateEffect,
  type PlayerComputedStats,
  type ScrollDefinition,
  type ScrollId,
  type SlashEffect,
  type SpawnPortal,
  type SpearBeamEffect,
  type ThunderEffect,
} from './types'

export interface InkMoveInput {
  moveX: number
  moveY: number
  aimAngle: number
  attacking: boolean
  dashRequested: boolean
  /** 请求释放绝技「墨莲破阵」 */
  ultimateRequested?: boolean
  /** 开启后若场上存在敌人，自动索敌并朝最近妖兽方向施放招式 */
  autoAim?: boolean
}

/** 招式随关卡等级解锁阶梯配置 */
export const STYLE_UNLOCK_STAGE: Record<AttackStyle, number> = {
  sword: 1,
  ink_ring: 2,
  spear_wave: 3,
  ink_thunder: 4,
}

/**
 * 根据当前关卡等级计算已解锁的所有武学攻击方式
 */
export function getUnlockedStylesForStage(stageNum: number): AttackStyle[] {
  const styles: AttackStyle[] = ['sword']
  if (stageNum >= STYLE_UNLOCK_STAGE.ink_ring) styles.push('ink_ring')
  if (stageNum >= STYLE_UNLOCK_STAGE.spear_wave) styles.push('spear_wave')
  if (stageNum >= STYLE_UNLOCK_STAGE.ink_thunder) styles.push('ink_thunder')
  return styles
}

/** 计算点到线段 (ax,ay)->(bx,by) 的最短距离，用于泼墨长枪贯穿通道碰撞判定 */
function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const vx = bx - ax
  const vy = by - ay
  const len2 = vx * vx + vy * vy
  if (len2 < 1e-5) return Math.hypot(px - ax, py - ay)
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len2))
  const projX = ax + t * vx
  const projY = ay + t * vy
  return Math.hypot(px - projX, py - projY)
}

/** 将角度标准化到 [-PI, PI] 区间，用于扇形挥砍夹角比较 */
function normalizeAngleDiff(a: number, b: number): number {
  let diff = a - b
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2
  return Math.abs(diff)
}

/**
 * 水墨肉鸽核心引擎类
 */
export class InkRoguelikeEngine {
  public phase: InkPhase = 'playing'
  public stage = 1
  public currentWave = 1
  public totalWaves = 2
  public score = 0
  public kills = 0

  public player!: InkPlayerState
  public scrollStacks: Partial<Record<ScrollId, number>> = {}
  public stats!: PlayerComputedStats
  public pendingChoices: ScrollDefinition[] = []

  public obstacles: InkObstacle[] = []
  public enemies: InkEnemy[] = []
  public projectiles: InkProjectile[] = []
  public popups: DamagePopup[] = []
  public slashEffects: SlashEffect[] = []
  public thunderEffects: ThunderEffect[] = []
  public spearBeams: SpearBeamEffect[] = []
  public lotusEffects: LotusUltimateEffect[] = []
  public spawnPortals: SpawnPortal[] = []
  public afterimages: DashAfterimage[] = []
  /** 自动索敌当前锁定的敌人 ID */
  public lockedTargetId: number | null = null

  /** 待触发的后续波次配置队列（每波对应召唤门数量与时间间隔） */
  public pendingWaveQueue: Array<{ count: number; includeBossMob: boolean }> = []
  private waveCooldownSec = 0

  /** 护体灵剑对同一敌人的独立伤害间隔映射，防止每帧重复扣血秒怪 */
  private orbitHitCooldowns = new Map<number, number>()
  private nextEntityId = 1
  private readonly rng: () => number

  constructor(rng: () => number = Math.random) {
    this.rng = rng
    this.reset()
  }

  /**
   * 重置整局水墨冒险
   */
  reset(): void {
    this.phase = 'playing'
    this.stage = 1
    this.score = 0
    this.kills = 0
    this.scrollStacks = {}
    this.stats = computePlayerStats(this.scrollStacks)
    this.pendingChoices = []
    this.popups = []
    this.slashEffects = []
    this.thunderEffects = []
    this.spearBeams = []
    this.lotusEffects = []
    this.spawnPortals = []
    this.afterimages = []
    this.orbitHitCooldowns.clear()
    this.lockedTargetId = null

    this.player = {
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT / 2,
      radius: 15,
      hp: 100,
      maxHp: 100,
      aimAngle: 0,
      unlockedStyles: getUnlockedStylesForStage(1),
      styleCooldowns: {
        sword: 0,
        ink_ring: 0,
        spear_wave: 0,
        ink_thunder: 0,
      },
      attackCount: 0,
      dashTimerSec: 0,
      dashCooldownLeftSec: 0,
      dashDirX: 1,
      dashDirY: 0,
      invulnTimerSec: 0,
      ultimateCharge: 35,
      orbitAngle: 0,
    }

    this.generateStage(1)
  }

  /**
   * 获取各招式当前的满冷却间隔（秒）
   */
  getStyleMaxCooldown(style: AttackStyle): number {
    switch (style) {
      case 'sword':
        return this.stats.attackCooldownSec
      case 'ink_ring':
        return this.stats.attackCooldownSec * 2.1
      case 'spear_wave':
        return this.stats.attackCooldownSec * 1.8
      case 'ink_thunder':
        return this.stats.attackCooldownSec * 2.3
    }
  }

  /**
   * 为指定关卡生成地形障碍物与多波次妖兽配置
   * 每关包含 2~3 波妖兽，拉长战斗节奏并营造波次递进感。
   */
  generateStage(stageNum: number): void {
    this.stage = stageNum
    this.enemies = []
    this.projectiles = []
    this.obstacles = []
    this.spawnPortals = []
    this.orbitHitCooldowns.clear()

    // 玩家回到中心安全位置，保留当前血量与卷轴属性，并按关卡解锁对应武学招式
    this.player.x = ARENA_WIDTH / 2
    this.player.y = ARENA_HEIGHT / 2
    this.player.dashTimerSec = 0
    this.player.unlockedStyles = getUnlockedStylesForStage(stageNum)
    this.player.styleCooldowns = {
      sword: 0,
      ink_ring: 0,
      spear_wave: 0,
      ink_thunder: 0,
    }

    // 生成 2~4 块太湖石水墨障碍物（远离中心 130px 以上）
    const obsCount = 2 + (stageNum % 3)
    let attempts = 0
    while (this.obstacles.length < obsCount && attempts < 40) {
      attempts += 1
      const r = 24 + this.rng() * 14
      const x = ARENA_PADDING + 70 + this.rng() * (ARENA_WIDTH - ARENA_PADDING * 2 - 140)
      const y = ARENA_PADDING + 60 + this.rng() * (ARENA_HEIGHT - ARENA_PADDING * 2 - 120)
      if (Math.hypot(x - this.player.x, y - this.player.y) < 130) continue
      const overlaps = this.obstacles.some((o) => Math.hypot(o.x - x, o.y - y) < o.radius + r + 48)
      if (!overlaps) {
        this.obstacles.push({ x, y, radius: r, seed: this.rng() * 100 })
      }
    }

    const isBossStage = stageNum % 3 === 0
    if (isBossStage) {
      this.spawnEnemy('boss', stageNum)
    }

    // 划分波次队列：第 1 关 2 波，第 2 关起 3 波，使每轮体验更充实
    this.totalWaves = stageNum === 1 ? 2 : 3
    this.currentWave = 1
    this.waveCooldownSec = 9.5

    const firstWaveCount = isBossStage
      ? 3 + Math.floor(stageNum / 3)
      : Math.min(10, 5 + stageNum)

    for (let i = 0; i < firstWaveCount; i++) {
      this.spawnEnemy(this.pickMobKind(stageNum), stageNum)
    }

    this.pendingWaveQueue = []
    for (let w = 2; w <= this.totalWaves; w++) {
      this.pendingWaveQueue.push({
        count: isBossStage ? 3 + Math.floor(stageNum / 3) : Math.min(12, 4 + stageNum + w),
        includeBossMob: isBossStage,
      })
    }
  }

  private pickMobKind(stageNum: number): EnemyKind {
    const roll = this.rng()
    if (stageNum >= 2 && roll > 0.62) return 'kite'
    if (stageNum >= 2 && roll < 0.28) return 'golem'
    if (stageNum === 1 && roll > 0.72) return 'kite'
    return 'bamboo'
  }

  /** 在远离玩家的安全边缘挑点 */
  private pickEdgeSpawnPoint(): { x: number; y: number } {
    let x = ARENA_PADDING + 40
    let y = ARENA_PADDING + 40
    for (let attempt = 0; attempt < 25; attempt++) {
      const edge = Math.floor(this.rng() * 4)
      if (edge === 0) {
        x = ARENA_PADDING + 30 + this.rng() * (ARENA_WIDTH - ARENA_PADDING * 2 - 60)
        y = ARENA_PADDING + 30
      } else if (edge === 1) {
        x = ARENA_PADDING + 30 + this.rng() * (ARENA_WIDTH - ARENA_PADDING * 2 - 60)
        y = ARENA_HEIGHT - ARENA_PADDING - 30
      } else if (edge === 2) {
        x = ARENA_PADDING + 30
        y = ARENA_PADDING + 30 + this.rng() * (ARENA_HEIGHT - ARENA_PADDING * 2 - 60)
      } else {
        x = ARENA_WIDTH - ARENA_PADDING - 30
        y = ARENA_PADDING + 30 + this.rng() * (ARENA_HEIGHT - ARENA_PADDING * 2 - 60)
      }
      if (Math.hypot(x - this.player.x, y - this.player.y) > 180) break
    }
    return { x, y }
  }

  /** 在指定或随机边缘位置生成单个妖兽（适度提升血量以拉长战斗深度） */
  private spawnEnemy(kind: EnemyKind, stageNum: number, pos?: { x: number; y: number }): void {
    const scale = 1 + (stageNum - 1) * 0.25
    const { x, y } = pos ?? this.pickEdgeSpawnPoint()

    if (kind === 'boss') {
      const hp = Math.round(420 * scale)
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        x,
        y,
        radius: 30,
        hp,
        maxHp: hp,
        speed: 80 + stageNum * 3,
        damage: Math.round(18 * (1 + (stageNum - 1) * 0.12)),
        actionTimerSec: 1.8,
        slowTimerSec: 0,
        hitFlashSec: 0,
      })
    } else if (kind === 'golem') {
      const hp = Math.round(125 * scale)
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        x,
        y,
        radius: 20,
        hp,
        maxHp: hp,
        speed: 60,
        damage: Math.round(16 * (1 + (stageNum - 1) * 0.1)),
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      })
    } else if (kind === 'kite') {
      const hp = Math.round(54 * scale)
      this.enemies.push({
        id: this.nextEntityId++,
        kind,
        x,
        y,
        radius: 13,
        hp,
        maxHp: hp,
        speed: 108,
        damage: Math.round(11 * (1 + (stageNum - 1) * 0.1)),
        actionTimerSec: 1.5 + this.rng() * 0.8,
        slowTimerSec: 0,
        hitFlashSec: 0,
      })
    } else {
      const hp = Math.round(68 * scale)
      this.enemies.push({
        id: this.nextEntityId++,
        kind: 'bamboo',
        x,
        y,
        radius: 14,
        hp,
        maxHp: hp,
        speed: 96 + stageNum * 2,
        damage: Math.round(12 * (1 + (stageNum - 1) * 0.1)),
        actionTimerSec: 0,
        slowTimerSec: 0,
        hitFlashSec: 0,
      })
    }
  }

  /**
   * 查找距离水墨剑客最近的活跃敌人（用于自动攻击索敌与视图锁定标记）
   */
  findNearestEnemy(): InkEnemy | null {
    let nearest: InkEnemy | null = null
    let minDist2 = Number.POSITIVE_INFINITY
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      const dx = enemy.x - this.player.x
      const dy = enemy.y - this.player.y
      const d2 = dx * dx + dy * dy
      if (d2 < minDist2) {
        minDist2 = d2
        nearest = enemy
      }
    }
    return nearest
  }

  /**
   * 推进水墨肉鸽主物理与战斗步进
   */
  step(dtSec: number, input: InkMoveInput): InkStepEvents {
    const events: InkStepEvents = {
      slashed: false,
      dashed: false,
      thunderStruck: false,
      ultimateCast: false,
      hits: [],
      explosions: [],
      playerHurt: false,
      stageCleared: false,
      gameOver: false,
    }

    if (this.phase !== 'playing' || dtSec <= 0) {
      return events
    }

    const dt = Math.min(dtSec, 0.05)

    // 索敌方向判定：开启 autoAim 且场上有敌人时，自动朝向最近妖兽
    const nearest = this.findNearestEnemy()
    if (input.autoAim && nearest) {
      this.lockedTargetId = nearest.id
      this.player.aimAngle = Math.atan2(nearest.y - this.player.y, nearest.x - this.player.x)
    } else {
      this.lockedTargetId = null
      this.player.aimAngle = input.aimAngle
    }

    // 1. 更新所有武学招式的独立冷却计时器，以及冲刺/无敌帧冷却
    for (const style of this.player.unlockedStyles) {
      this.player.styleCooldowns[style] = Math.max(0, this.player.styleCooldowns[style] - dt)
    }
    this.player.dashCooldownLeftSec = Math.max(0, this.player.dashCooldownLeftSec - dt)
    this.player.invulnTimerSec = Math.max(0, this.player.invulnTimerSec - dt)

    // 2. 触发墨影冲刺（带无敌帧）
    if (input.dashRequested && this.player.dashCooldownLeftSec <= 0 && this.player.dashTimerSec <= 0) {
      const len = Math.hypot(input.moveX, input.moveY)
      if (len > 0.01) {
        this.player.dashDirX = input.moveX / len
        this.player.dashDirY = input.moveY / len
      } else {
        this.player.dashDirX = Math.cos(this.player.aimAngle)
        this.player.dashDirY = Math.sin(this.player.aimAngle)
      }
      this.player.dashTimerSec = 0.18
      this.player.invulnTimerSec = Math.max(this.player.invulnTimerSec, 0.26)
      this.player.dashCooldownLeftSec = this.stats.dashCooldownSec
      events.dashed = true
    }

    // 3. 绝技「墨莲破阵」释放（充能满 100 时触发）
    if (input.ultimateRequested && this.player.ultimateCharge >= 100) {
      this.castLotusUltimate(events)
    }

    // 4. 玩家位移与太湖石障碍/边界推离
    if (this.player.dashTimerSec > 0) {
      this.player.dashTimerSec = Math.max(0, this.player.dashTimerSec - dt)
      this.afterimages.push({
        x: this.player.x,
        y: this.player.y,
        aimAngle: this.player.aimAngle,
        lifeSec: 0,
        maxLifeSec: 0.24,
      })
      const dashSpeed = this.stats.moveSpeed * 2.85
      this.player.x += this.player.dashDirX * dashSpeed * dt
      this.player.y += this.player.dashDirY * dashSpeed * dt
    } else {
      const moveLen = Math.hypot(input.moveX, input.moveY)
      if (moveLen > 0.01) {
        const nx = input.moveX / moveLen
        const ny = input.moveY / moveLen
        this.player.x += nx * this.stats.moveSpeed * dt
        this.player.y += ny * this.stats.moveSpeed * dt
      }
    }
    this.constrainEntityToArena(this.player)

    // 5. 所有已解锁且冷却就绪的武学招式同时齐发
    if (input.attacking) {
      this.performUnlockedAttacks(events)
    }

    // 6. 更新被动「御剑护体」环绕灵剑
    this.updateOrbitSwords(dt, events)

    // 7. 更新敌人 AI 与弹幕
    this.updateEnemies(dt, events)
    this.updateProjectiles(dt, events)

    // 8. 推进波次增援预警阵与生成
    this.updateWaveSpawning(dt)

    // 9. 清理死亡敌人并推进特效计时
    this.cleanupDeadEnemies()
    this.updateVisualTimers(dt)

    if (this.player.hp <= 0) {
      this.player.hp = 0
      this.phase = 'game_over'
      events.gameOver = true
      return events
    }

    // 全部波次、召唤阵与场上妖兽均清空后才算过关
    if (this.enemies.length === 0 && this.pendingWaveQueue.length === 0 && this.spawnPortals.length === 0) {
      this.score += 180 * this.stage
      this.pendingChoices = rollScrollChoices(this.scrollStacks, 3, this.rng)
      if (this.pendingChoices.length > 0) {
        this.phase = 'scroll_choice'
      } else {
        this.player.hp = Math.min(this.player.maxHp, this.player.hp + 25)
        this.generateStage(this.stage + 1)
      }
      events.stageCleared = true
    }

    return events
  }

  /**
   * 玩家选择三选一水墨卷轴后应用增益并进入下一关
   */
  chooseScroll(scrollId: ScrollId): boolean {
    if (this.phase !== 'scroll_choice') return false
    const matched = this.pendingChoices.find((s) => s.id === scrollId)
    if (!matched) return false

    this.scrollStacks[scrollId] = (this.scrollStacks[scrollId] ?? 0) + 1
    this.stats = computePlayerStats(this.scrollStacks)

    if (scrollId === 'ink_recovery') {
      this.player.maxHp += 20
      this.player.hp = Math.min(this.player.maxHp, this.player.hp + 35)
    }

    this.pendingChoices = []
    this.phase = 'playing'
    this.generateStage(this.stage + 1)
    return true
  }

  /**
   * 齐发所有已解锁且冷却就绪的武学攻击方式，并触发「墨雷引」天雷共鸣
   */
  private performUnlockedAttacks(events: InkStepEvents): void {
    let anyAttackTriggered = false

    for (const style of this.player.unlockedStyles) {
      if (this.player.styleCooldowns[style] > 0) continue

      this.player.styleCooldowns[style] = this.getStyleMaxCooldown(style)
      anyAttackTriggered = true

      if (style === 'sword') {
        this.castQuickSwordAttack(events)
      } else if (style === 'ink_ring') {
        this.castInkRingAttack(events)
      } else if (style === 'spear_wave') {
        this.castSpearWaveAttack(events)
      } else if (style === 'ink_thunder') {
        this.castThunderAttack(events)
      }
    }

    if (anyAttackTriggered) {
      this.player.attackCount += 1
      // 被动「墨雷引」：每 N 次攻击轮次额外向附近敌人劈下一道天雷
      if (this.stats.thunderTriggerEvery > 0 && this.player.attackCount % this.stats.thunderTriggerEvery === 0) {
        const target = this.findNearestEnemy()
        if (target) {
          this.strikeThunderAt(target.x, target.y, Math.round(this.stats.baseDamage * 1.15), 54, events)
        }
      }
    }
  }

  /** 式一 · 青霜快剑：扇形斩击 + 飞剑 */
  private castQuickSwordAttack(events: InkStepEvents): void {
    events.slashed = true

    this.slashEffects.push({
      x: this.player.x,
      y: this.player.y,
      angle: this.player.aimAngle,
      radius: this.stats.slashRadius,
      arcRad: this.stats.slashArcRad,
      lifeSec: 0,
      maxLifeSec: 0.16,
    })

    const halfArc = this.stats.slashArcRad * 0.5
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      const dx = enemy.x - this.player.x
      const dy = enemy.y - this.player.y
      const dist = Math.hypot(dx, dy)
      if (dist > this.stats.slashRadius + enemy.radius) continue

      const angleToEnemy = Math.atan2(dy, dx)
      if (dist < this.player.radius + enemy.radius || normalizeAngleDiff(angleToEnemy, this.player.aimAngle) <= halfArc) {
        this.applyDamageToEnemy(enemy, this.stats.baseDamage, true, events)
      }
    }

    const count = this.stats.swordCount
    const spreadStep = count > 1 ? 0.16 : 0
    for (let i = 0; i < count; i++) {
      const offset = (i - (count - 1) / 2) * spreadStep
      const angle = this.player.aimAngle + offset
      const speed = 530
      this.projectiles.push({
        id: this.nextEntityId++,
        fromPlayer: true,
        variant: 'sword',
        x: this.player.x + Math.cos(angle) * 18,
        y: this.player.y + Math.sin(angle) * 18,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 7,
        damage: Math.round(this.stats.baseDamage * 0.72),
        pierceLeft: count > 1 ? 2 : 1,
        lifeSec: 0.85,
        spinAngle: angle,
        hitEnemyIds: [],
      })
    }
  }

  /** 式二 · 八方墨阵：360° 周身震击波 + 环形飞旋剑轮 */
  private castInkRingAttack(events: InkStepEvents): void {
    events.slashed = true

    const ringRadius = this.stats.slashRadius * 1.28
    this.slashEffects.push({
      x: this.player.x,
      y: this.player.y,
      angle: 0,
      radius: ringRadius,
      arcRad: Math.PI * 2,
      isRing: true,
      lifeSec: 0,
      maxLifeSec: 0.24,
    })

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      const dx = enemy.x - this.player.x
      const dy = enemy.y - this.player.y
      const dist = Math.hypot(dx, dy)
      if (dist <= ringRadius + enemy.radius) {
        this.applyDamageToEnemy(enemy, Math.round(this.stats.baseDamage * 0.95), true, events)
        // 轻微震退效果，为走位创造空间
        if (dist > 1 && enemy.kind !== 'boss') {
          enemy.x += (dx / dist) * 16
          enemy.y += (dy / dist) * 16
          this.constrainEntityToArena(enemy)
        }
      }
    }

    // 向四周散射旋转水墨剑轮
    const wheelCount = 3 + this.stats.swordCount
    for (let i = 0; i < wheelCount; i++) {
      const a = this.player.aimAngle + (Math.PI * 2 * i) / wheelCount
      const speed = 340
      this.projectiles.push({
        id: this.nextEntityId++,
        fromPlayer: true,
        variant: 'chakram',
        x: this.player.x + Math.cos(a) * 20,
        y: this.player.y + Math.sin(a) * 20,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        radius: 10,
        damage: Math.round(this.stats.baseDamage * 0.65),
        pierceLeft: 2,
        lifeSec: 0.72,
        spinAngle: a,
        hitEnemyIds: [],
      })
    }
  }

  /** 式三 · 落雷墨柱：锁定附近多名妖兽天降朱砂雷霆 */
  private castThunderAttack(events: InkStepEvents): void {
    const strikeCount = Math.min(4, 1 + Math.floor(this.stats.swordCount / 2))
    const rangeScale = this.stats.slashRadius / 84
    const strikeRadius = Math.round(62 * rangeScale)
    const strikeDamage = Math.round(this.stats.baseDamage * 1.38)

    // 优先按距离从近到远排序锁定目标
    const sorted = [...this.enemies]
      .filter((e) => e.hp > 0)
      .sort(
        (a, b) =>
          Math.hypot(a.x - this.player.x, a.y - this.player.y) -
          Math.hypot(b.x - this.player.x, b.y - this.player.y),
      )

    if (sorted.length === 0) {
      const tx = Math.min(ARENA_WIDTH - ARENA_PADDING, Math.max(ARENA_PADDING, this.player.x + Math.cos(this.player.aimAngle) * 150))
      const ty = Math.min(ARENA_HEIGHT - ARENA_PADDING, Math.max(ARENA_PADDING, this.player.y + Math.sin(this.player.aimAngle) * 150))
      this.strikeThunderAt(tx, ty, strikeDamage, strikeRadius, events)
      return
    }

    for (let i = 0; i < Math.min(strikeCount, sorted.length); i++) {
      const target = sorted[i]
      this.strikeThunderAt(target.x, target.y, strikeDamage, strikeRadius, events)
    }
  }

  /** 在指定坐标劈下朱砂墨雷造成范围伤害 */
  private strikeThunderAt(
    x: number,
    y: number,
    damage: number,
    radius: number,
    events: InkStepEvents,
  ): void {
    events.thunderStruck = true
    this.thunderEffects.push({
      x,
      y,
      radius,
      lifeSec: 0,
      maxLifeSec: 0.28,
    })

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      if (Math.hypot(enemy.x - x, enemy.y - y) <= radius + enemy.radius) {
        this.applyDamageToEnemy(enemy, damage, true, events)
      }
    }
  }

  /** 式四 · 泼墨长枪：直线超长贯穿枪气，强力破敌与消弹 */
  private castSpearWaveAttack(events: InkStepEvents): void {
    events.slashed = true

    const rangeScale = this.stats.slashRadius / 84
    const length = Math.round(330 * rangeScale)
    const width = Math.round((34 + this.stats.swordCount * 7) * rangeScale)
    const angle = this.player.aimAngle

    const endX = this.player.x + Math.cos(angle) * length
    const endY = this.player.y + Math.sin(angle) * length

    this.spearBeams.push({
      x: this.player.x,
      y: this.player.y,
      angle,
      length,
      width,
      lifeSec: 0,
      maxLifeSec: 0.2,
    })

    const halfWidth = width * 0.5
    const spearDamage = Math.round(this.stats.baseDamage * 1.48)
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      const dist = pointToSegmentDistance(enemy.x, enemy.y, this.player.x, this.player.y, endX, endY)
      if (dist <= halfWidth + enemy.radius) {
        this.applyDamageToEnemy(enemy, spearDamage, true, events)
      }
    }

    // 枪气可同时震碎路径上的敌方朱砂弹幕
    this.projectiles = this.projectiles.filter((p) => {
      if (p.fromPlayer) return true
      const dist = pointToSegmentDistance(p.x, p.y, this.player.x, this.player.y, endX, endY)
      return dist > halfWidth + p.radius
    })
  }

  /**
   * 释放绝技「墨莲破阵」：清扫周围弹幕并对全屏/大范围内敌人造成毁灭墨莲冲击
   */
  castLotusUltimate(events?: InkStepEvents): boolean {
    if (this.phase !== 'playing' || this.player.ultimateCharge < 100) return false
    this.player.ultimateCharge = 0
    this.player.invulnTimerSec = Math.max(this.player.invulnTimerSec, 0.5)

    const maxRadius = 290
    this.lotusEffects.push({
      x: this.player.x,
      y: this.player.y,
      maxRadius,
      lifeSec: 0,
      maxLifeSec: 0.48,
    })

    // 震碎大范围内的敌方弹幕
    this.projectiles = this.projectiles.filter(
      (p) => p.fromPlayer || Math.hypot(p.x - this.player.x, p.y - this.player.y) > maxRadius,
    )

    const stepEvents: InkStepEvents = events ?? {
      slashed: false,
      dashed: false,
      thunderStruck: false,
      ultimateCast: true,
      hits: [],
      explosions: [],
      playerHurt: false,
      stageCleared: false,
      gameOver: false,
    }
    stepEvents.ultimateCast = true

    const ultDamage = Math.round(this.stats.baseDamage * 3.6)
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      const dx = enemy.x - this.player.x
      const dy = enemy.y - this.player.y
      const dist = Math.hypot(dx, dy)
      if (dist <= maxRadius + enemy.radius) {
        this.applyDamageToEnemy(enemy, ultDamage, true, stepEvents, false)
        if (dist > 1 && enemy.kind !== 'boss') {
          enemy.x += (dx / dist) * 36
          enemy.y += (dy / dist) * 36
          this.constrainEntityToArena(enemy)
        }
      }
    }
    return true
  }

  /**
   * 更新「御剑护体」环绕灵剑：围绕剑客旋转，斩伤近敌并击落敌方弹幕
   */
  private updateOrbitSwords(dt: number, events: InkStepEvents): void {
    // 递减灵剑独立命中冷却
    for (const [eid, cd] of this.orbitHitCooldowns.entries()) {
      if (cd - dt <= 0) {
        this.orbitHitCooldowns.delete(eid)
      } else {
        this.orbitHitCooldowns.set(eid, cd - dt)
      }
    }

    const count = this.stats.orbitSwordCount
    if (count <= 0) return

    this.player.orbitAngle = (this.player.orbitAngle + dt * 3.8) % (Math.PI * 2)
    const orbitRadius = 48

    for (let i = 0; i < count; i++) {
      const a = this.player.orbitAngle + (Math.PI * 2 * i) / count
      const sx = this.player.x + Math.cos(a) * orbitRadius
      const sy = this.player.y + Math.sin(a) * orbitRadius

      // 拦截击落敌方朱砂弹幕
      this.projectiles = this.projectiles.filter(
        (p) => p.fromPlayer || Math.hypot(p.x - sx, p.y - sy) > 15 + p.radius,
      )

      // 斩击碰触的妖兽
      for (const enemy of this.enemies) {
        if (enemy.hp <= 0 || this.orbitHitCooldowns.has(enemy.id)) continue
        if (Math.hypot(enemy.x - sx, enemy.y - sy) <= enemy.radius + 14) {
          this.orbitHitCooldowns.set(enemy.id, 0.35)
          this.applyDamageToEnemy(enemy, Math.round(this.stats.baseDamage * 0.65), true, events)
        }
      }
    }
  }

  /**
   * 推进多波次增援与水墨召唤预警阵倒计时
   */
  private updateWaveSpawning(dt: number): void {
    // 1. 激活倒计时完成的召唤阵，生成妖兽
    const remainingPortals: SpawnPortal[] = []
    for (const portal of this.spawnPortals) {
      portal.timerSec -= dt
      if (portal.timerSec <= 0) {
        this.spawnEnemy(portal.kind, this.stage, { x: portal.x, y: portal.y })
      } else {
        remainingPortals.push(portal)
      }
    }
    this.spawnPortals = remainingPortals

    // 2. 若还有后续波次，推进波次冷却；若场上当前已无怪则迅速压缩冷却至 0.6s 触发下一波
    if (this.pendingWaveQueue.length > 0) {
      if (this.enemies.length === 0 && this.spawnPortals.length === 0 && this.waveCooldownSec > 0.6) {
        this.waveCooldownSec = 0.6
      }
      this.waveCooldownSec -= dt
      if (this.waveCooldownSec <= 0) {
        const nextWave = this.pendingWaveQueue.shift()!
        this.currentWave += 1
        this.waveCooldownSec = 10.5

        for (let i = 0; i < nextWave.count; i++) {
          const pt = this.pickEdgeSpawnPoint()
          this.spawnPortals.push({
            kind: this.pickMobKind(this.stage),
            x: pt.x,
            y: pt.y,
            timerSec: 0.75,
            totalSec: 0.75,
          })
        }
      }
    }
  }

  /**
   * 对敌人造成伤害，并处理浓墨减速、绝技充能与朱砂印记暴击爆炸
   */
  private applyDamageToEnemy(
    enemy: InkEnemy,
    rawDamage: number,
    allowCleaveEffects: boolean,
    events: InkStepEvents,
    grantUltCharge = true,
  ): void {
    const { damage, isCrit } = calculateDamage(rawDamage, this.stats.critChance, this.rng)
    enemy.hp -= damage
    enemy.hitFlashSec = 0.1

    if (grantUltCharge) {
      this.player.ultimateCharge = Math.min(
        100,
        this.player.ultimateCharge + 2.8 * this.stats.ultimateChargeMultiplier,
      )
    }

    if (allowCleaveEffects && this.stats.slowDurationSec > 0) {
      enemy.slowTimerSec = Math.max(enemy.slowTimerSec, this.stats.slowDurationSec)
    }

    events.hits.push({ x: enemy.x, y: enemy.y, damage, isCrit })
    this.popups.push({
      x: enemy.x + (this.rng() - 0.5) * 14,
      y: enemy.y - enemy.radius - 6,
      amount: damage,
      isCrit,
      lifeSec: 0,
      maxLifeSec: 0.65,
    })

    // 朱砂印记：暴击触发范围溅射爆炸（不递归触发暴击爆炸，避免死循环）
    if (allowCleaveEffects && isCrit && this.stats.critExplosionDamage > 0) {
      events.explosions.push({
        x: enemy.x,
        y: enemy.y,
        radius: this.stats.critExplosionRadius,
      })
      for (const other of this.enemies) {
        if (other.id === enemy.id || other.hp <= 0) continue
        const d = Math.hypot(other.x - enemy.x, other.y - enemy.y)
        if (d <= this.stats.critExplosionRadius + other.radius) {
          other.hp -= this.stats.critExplosionDamage
          other.hitFlashSec = 0.1
          this.popups.push({
            x: other.x,
            y: other.y - other.radius - 6,
            amount: this.stats.critExplosionDamage,
            isCrit: true,
            lifeSec: 0,
            maxLifeSec: 0.55,
          })
        }
      }
    }
  }

  /** 更新敌人移动、远程攻击与对玩家的接触伤害 */
  private updateEnemies(dt: number, events: InkStepEvents): void {
    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue
      enemy.hitFlashSec = Math.max(0, enemy.hitFlashSec - dt)
      enemy.slowTimerSec = Math.max(0, enemy.slowTimerSec - dt)

      const dx = this.player.x - enemy.x
      const dy = this.player.y - enemy.y
      const dist = Math.hypot(dx, dy) || 1
      const effectiveSpeed = enemy.speed * (enemy.slowTimerSec > 0 ? this.stats.slowFactor : 1)

      if (enemy.kind === 'kite') {
        const dirSign = dist < 170 ? -0.6 : dist > 260 ? 1 : 0.2
        enemy.x += (dx / dist) * effectiveSpeed * dirSign * dt
        enemy.y += (dy / dist) * effectiveSpeed * dirSign * dt

        enemy.actionTimerSec -= dt
        if (enemy.actionTimerSec <= 0) {
          enemy.actionTimerSec = 2.1
          const speed = 220
          this.projectiles.push({
            id: this.nextEntityId++,
            fromPlayer: false,
            variant: 'enemy_orb',
            x: enemy.x,
            y: enemy.y,
            vx: (dx / dist) * speed,
            vy: (dy / dist) * speed,
            radius: 6,
            damage: enemy.damage,
            pierceLeft: 1,
            lifeSec: 2.2,
            spinAngle: 0,
            hitEnemyIds: [],
          })
        }
      } else {
        enemy.x += (dx / dist) * effectiveSpeed * dt
        enemy.y += (dy / dist) * effectiveSpeed * dt

        if (enemy.kind === 'boss') {
          enemy.actionTimerSec -= dt
          if (enemy.actionTimerSec <= 0) {
            enemy.actionTimerSec = 2.3
            for (let k = 0; k < 8; k++) {
              const a = (Math.PI * 2 * k) / 8 + this.stage * 0.2
              const speed = 200
              this.projectiles.push({
                id: this.nextEntityId++,
                fromPlayer: false,
                variant: 'enemy_orb',
                x: enemy.x,
                y: enemy.y,
                vx: Math.cos(a) * speed,
                vy: Math.sin(a) * speed,
                radius: 7,
                damage: enemy.damage,
                pierceLeft: 1,
                lifeSec: 2.4,
                spinAngle: 0,
                hitEnemyIds: [],
              })
            }
          }
        }
      }

      this.constrainEntityToArena(enemy)

      if (this.player.invulnTimerSec <= 0) {
        const pd = Math.hypot(this.player.x - enemy.x, this.player.y - enemy.y)
        if (pd < this.player.radius + enemy.radius) {
          this.damagePlayer(enemy.damage, events)
        }
      }
    }
  }

  /** 更新飞剑、剑轮与敌方弹幕 */
  private updateProjectiles(dt: number, events: InkStepEvents): void {
    const alive: InkProjectile[] = []

    for (const p of this.projectiles) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.lifeSec -= dt
      if (p.variant === 'chakram') {
        p.spinAngle += dt * 16
      }

      if (
        p.lifeSec <= 0 ||
        p.x < ARENA_PADDING ||
        p.x > ARENA_WIDTH - ARENA_PADDING ||
        p.y < ARENA_PADDING ||
        p.y > ARENA_HEIGHT - ARENA_PADDING
      ) {
        continue
      }

      const hitRock = this.obstacles.some((o) => Math.hypot(p.x - o.x, p.y - o.y) < o.radius + p.radius * 0.5)
      if (hitRock) continue

      if (p.fromPlayer) {
        let destroyed = false
        for (const enemy of this.enemies) {
          if (enemy.hp <= 0 || p.hitEnemyIds.includes(enemy.id)) continue
          if (Math.hypot(p.x - enemy.x, p.y - enemy.y) <= p.radius + enemy.radius) {
            p.hitEnemyIds.push(enemy.id)
            this.applyDamageToEnemy(enemy, p.damage, true, events)
            p.pierceLeft -= 1
            if (p.pierceLeft <= 0) {
              destroyed = true
              break
            }
          }
        }
        if (!destroyed) alive.push(p)
      } else {
        if (Math.hypot(p.x - this.player.x, p.y - this.player.y) <= p.radius + this.player.radius) {
          if (this.player.invulnTimerSec <= 0) {
            this.damagePlayer(p.damage, events)
          }
          continue
        }
        alive.push(p)
      }
    }

    this.projectiles = alive
  }

  /** 对玩家施加伤害并开启受击短暂无敌保护 */
  private damagePlayer(amount: number, events: InkStepEvents): void {
    if (this.player.invulnTimerSec > 0) return
    this.player.hp = Math.max(0, this.player.hp - amount)
    this.player.invulnTimerSec = 0.55
    events.playerHurt = true
  }

  /** 将实体限制在安全舞台与太湖石障碍之外 */
  private constrainEntityToArena(entity: { x: number; y: number; radius: number }): void {
    const minX = ARENA_PADDING + entity.radius
    const maxX = ARENA_WIDTH - ARENA_PADDING - entity.radius
    const minY = ARENA_PADDING + entity.radius
    const maxY = ARENA_HEIGHT - ARENA_PADDING - entity.radius

    entity.x = Math.min(maxX, Math.max(minX, entity.x))
    entity.y = Math.min(maxY, Math.max(minY, entity.y))

    for (const obs of this.obstacles) {
      const dx = entity.x - obs.x
      const dy = entity.y - obs.y
      const minDist = entity.radius + obs.radius
      const dist = Math.hypot(dx, dy)
      if (dist < minDist) {
        const nx = dist > 0.001 ? dx / dist : 1
        const ny = dist > 0.001 ? dy / dist : 0
        entity.x = obs.x + nx * minDist
        entity.y = obs.y + ny * minDist
      }
    }
  }

  /** 结算死亡敌人积分、击杀数与绝技充能 */
  private cleanupDeadEnemies(): void {
    const alive: InkEnemy[] = []
    for (const e of this.enemies) {
      if (e.hp <= 0) {
        this.kills += 1
        this.score += e.kind === 'boss' ? 350 : e.kind === 'golem' ? 75 : 35
        this.player.ultimateCharge = Math.min(
          100,
          this.player.ultimateCharge + 7.5 * this.stats.ultimateChargeMultiplier,
        )
      } else {
        alive.push(e)
      }
    }
    this.enemies = alive
  }

  /** 推进伤害飘字与各招式视觉特效计时 */
  private updateVisualTimers(dt: number): void {
    this.popups = this.popups.filter((p) => {
      p.lifeSec += dt
      p.y -= 28 * dt
      return p.lifeSec < p.maxLifeSec
    })
    this.slashEffects = this.slashEffects.filter((s) => {
      s.lifeSec += dt
      return s.lifeSec < s.maxLifeSec
    })
    this.thunderEffects = this.thunderEffects.filter((t) => {
      t.lifeSec += dt
      return t.lifeSec < t.maxLifeSec
    })
    this.spearBeams = this.spearBeams.filter((b) => {
      b.lifeSec += dt
      return b.lifeSec < b.maxLifeSec
    })
    this.lotusEffects = this.lotusEffects.filter((l) => {
      l.lifeSec += dt
      return l.lifeSec < l.maxLifeSec
    })
  }
}
