/**
 * 《星际物理桌球》2D 刚体碰撞物理与 8 球规则引擎（纯 TypeScript，与 Vue/Canvas 解耦）
 * 核心物理实现：
 * 1. 亚步长（Sub-stepping）固定细分：将单帧拆分为多个微小物理步，防止高速母球穿透球体或库边。
 * 2. 刚体等质量弹性碰撞：基于圆心连线法向量进行位置穿透分离，再计算法向冲量满足动量守恒，
 *    保持切向速度不变并乘以球间恢复系数（BALL_RESTITUTION）。
 * 3. 库边反弹与袋口吸附：在非袋口区域触发库边弹性反射，进入袋口捕获半径后判定进袋。
 * 4. 射线球体碰撞预测（predictAimTrajectory）：精确计算瞄准延长线、目标球弹射切线与母球折射轨迹。
 * 5. 完整 8 球单人限时清台与双人本地对战规则状态机。
 */

import {
  type AimPrediction,
  BALL_COLORS,
  BALL_RADIUS,
  BALL_RESTITUTION,
  type BallGroup,
  type BallState,
  type BilliardsMode,
  type BilliardsStepEvents,
  CUSHION_RESTITUTION,
  MAX_SHOT_SPEED,
  PLAYFIELD_BOTTOM,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  PLAYFIELD_TOP,
  STOP_SPEED_THRESHOLD,
  TABLE_FRICTION_PER_SEC,
  TABLE_HEIGHT,
  TABLE_POCKETS,
  type TurnPhase,
} from './types'

const SUB_STEPS = 8
const SOLO_TIME_LIMIT_SEC = 180

/** 根据球号映射所属球组 */
export function getBallGroup(id: number): BallGroup {
  if (id === 0) return 'cue'
  if (id === 8) return 'eight'
  return id < 8 ? 'solid' : 'stripe'
}

/**
 * 射线圆碰撞预测函数（纯函数，可直接用于绘制瞄准线与单元测试）
 * 原理：母球沿单位方向 (dx, dy) 移动时，等价于将“点射线”打向半径为 2*R 的其他球与内缩 R 的库边矩形，
 * 求取最小正向碰撞参数 tMin，再根据碰撞法线推算目标球受撞方向与母球切向偏转方向。
 */
export function predictAimTrajectory(
  cueBall: Pick<BallState, 'x' | 'y'>,
  angleRad: number,
  balls: readonly BallState[],
): AimPrediction {
  const dx = Math.cos(angleRad)
  const dy = Math.sin(angleRad)

  // 1. 计算与四条内缩库边的碰撞距离 tCushion
  const minX = PLAYFIELD_LEFT + BALL_RADIUS
  const maxX = PLAYFIELD_RIGHT - BALL_RADIUS
  const minY = PLAYFIELD_TOP + BALL_RADIUS
  const maxY = PLAYFIELD_BOTTOM - BALL_RADIUS

  let tMin = Number.POSITIVE_INFINITY
  let hitType: 'ball' | 'cushion' = 'cushion'
  let hitNormalX = 0
  let hitNormalY = 0

  if (dx > 1e-6) {
    const t = (maxX - cueBall.x) / dx
    if (t > 0 && t < tMin) {
      tMin = t
      hitNormalX = -1
      hitNormalY = 0
    }
  } else if (dx < -1e-6) {
    const t = (minX - cueBall.x) / dx
    if (t > 0 && t < tMin) {
      tMin = t
      hitNormalX = 1
      hitNormalY = 0
    }
  }

  if (dy > 1e-6) {
    const t = (maxY - cueBall.y) / dy
    if (t > 0 && t < tMin) {
      tMin = t
      hitNormalX = 0
      hitNormalY = -1
    }
  } else if (dy < -1e-6) {
    const t = (minY - cueBall.y) / dy
    if (t > 0 && t < tMin) {
      tMin = t
      hitNormalX = 0
      hitNormalY = 1
    }
  }

  // 2. 检测与所有活跃彩球的圆-射线相交（扩展半径为 2 * BALL_RADIUS）
  const combinedR = BALL_RADIUS * 2
  const combinedR2 = combinedR * combinedR
  let hitBall: BallState | null = null

  for (const ball of balls) {
    if (!ball.active || ball.id === 0) continue
    const ocX = cueBall.x - ball.x
    const ocY = cueBall.y - ball.y
    const b = ocX * dx + ocY * dy
    const c = ocX * ocX + ocY * ocY - combinedR2
    // 若射线背离目标球且当前未重叠，跳过
    if (c > 0 && b > 0) continue
    const disc = b * b - c
    if (disc < 0) continue
    const t = Math.max(0, -b - Math.sqrt(disc))
    if (t < tMin) {
      tMin = t
      hitType = 'ball'
      hitBall = ball
    }
  }

  const safeT = Number.isFinite(tMin) ? tMin : 0
  const hitX = cueBall.x + dx * safeT
  const hitY = cueBall.y + dy * safeT

  if (hitType === 'ball' && hitBall) {
    // 碰撞瞬间从母球心指向目标球心的连线方向即为目标球受撞后的行进方向
    const nx = hitBall.x - hitX
    const ny = hitBall.y - hitY
    const len = Math.hypot(nx, ny) || 1
    const tDirX = nx / len
    const tDirY = ny / len

    // 弹性等质量正碰后，母球剩余速度近似沿碰撞切线方向（去掉法向分量）
    const dot = dx * tDirX + dy * tDirY
    const remX = dx - dot * tDirX
    const remY = dy - dot * tDirY
    const remLen = Math.hypot(remX, remY)

    return {
      hitX,
      hitY,
      hitType: 'ball',
      targetBall: {
        id: hitBall.id,
        x: hitBall.x,
        y: hitBall.y,
        dirX: tDirX,
        dirY: tDirY,
      },
      cueDeflectDir: remLen > 0.05
        ? { dirX: remX / remLen, dirY: remY / remLen }
        : undefined,
    }
  }

  // 撞到库边后的镜面反射预测方向
  const dotN = dx * hitNormalX + dy * hitNormalY
  const refX = dx - 2 * dotN * hitNormalX
  const refY = dy - 2 * dotN * hitNormalY

  return {
    hitX,
    hitY,
    hitType: 'cushion',
    cueDeflectDir: { dirX: refX, dirY: refY },
  }
}

/**
 * 星际物理桌球引擎类
 */
export class BilliardsEngine {
  public mode: BilliardsMode = 'solo'
  public phase: TurnPhase = 'aiming'
  public balls: BallState[] = []

  /** 玩家 1 与玩家 2 的得分（单人模式仅使用 playerScores[0]） */
  public playerScores: [number, number] = [0, 0]
  /** 当前击球玩家索引：0=玩家1，1=玩家2 */
  public currentPlayer: 0 | 1 = 0
  /** 双人模式花色归属（null 表示尚未定组） */
  public playerGroups: ['solid' | 'stripe' | null, 'solid' | 'stripe' | null] = [null, null]

  /** 连杆进球计数 */
  public streak = 0
  /** 单人限时挑战剩余秒数 */
  public soloTimeLeftSec = SOLO_TIME_LIMIT_SEC
  /** 获胜者：0=玩家1/单人胜利，1=玩家2胜利，-1=单人失败 */
  public winner: 0 | 1 | -1 | null = null
  /** 结束原因标识（供界面展示精确提示） */
  public endReason: 'cleared' | 'timeout' | 'early_eight' | 'eight_with_foul' | null = null

  /** 本回合过程记录，供停球后执行规则结算 */
  private turnPocketedIds: number[] = []
  private firstHitBallId: number | null = null

  constructor(mode: BilliardsMode = 'solo') {
    this.reset(mode)
  }

  /**
   * 重置整局桌球并摆好标准三角形 15 颗彩球 + 白球
   */
  reset(mode: BilliardsMode = this.mode): void {
    this.mode = mode
    this.phase = 'aiming'
    this.playerScores = [0, 0]
    this.currentPlayer = 0
    this.playerGroups = [null, null]
    this.streak = 0
    this.soloTimeLeftSec = SOLO_TIME_LIMIT_SEC
    this.winner = null
    this.endReason = null
    this.turnPocketedIds = []
    this.firstHitBallId = null

    this.balls = this.createRack()
  }

  /**
   * 生成开球台面阵型：白球在左侧开球线，15 颗彩球按标准 5 行三角阵排布，8 号居正中，两底角为一全一花
   */
  private createRack(): BallState[] {
    const list: BallState[] = [
      {
        id: 0,
        group: 'cue',
        x: PLAYFIELD_LEFT + (PLAYFIELD_RIGHT - PLAYFIELD_LEFT) * 0.25,
        y: TABLE_HEIGHT / 2,
        vx: 0,
        vy: 0,
        color: BALL_COLORS[0],
        active: true,
      },
    ]

    // 15 颗球的三角排布编号顺序（中心 index 4 为 8 号，底角 10 与 14 为 2 全色与 9 花色）
    const rackOrder = [
      1,
      9, 2,
      3, 8, 10,
      11, 4, 12, 5,
      6, 13, 14, 7, 15,
    ]
    const apexX = PLAYFIELD_LEFT + (PLAYFIELD_RIGHT - PLAYFIELD_LEFT) * 0.72
    const apexY = TABLE_HEIGHT / 2
    // 微小间隙 0.5px 防止开球前初始接触抖动
    const spacing = BALL_RADIUS * 2 + 0.6
    const dx = spacing * Math.cos(Math.PI / 6)

    let idx = 0
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col <= row; col++) {
        const id = rackOrder[idx++]
        const x = apexX + row * dx
        const y = apexY + (col - row / 2) * spacing
        list.push({
          id,
          group: getBallGroup(id),
          x,
          y,
          vx: 0,
          vy: 0,
          color: BALL_COLORS[id],
          active: true,
        })
      }
    }

    return list
  }

  /** 获取母球（白球）引用 */
  getCueBall(): BallState {
    return this.balls[0]
  }

  /** 获取当前剩余活跃彩球数量（不含白球） */
  getRemainingColorBallsCount(): number {
    return this.balls.filter((b) => b.active && b.id !== 0).length
  }

  /** 检查所有活跃球是否均已完全静止 */
  areAllBallsStopped(): boolean {
    return this.balls.every((b) => !b.active || (b.vx === 0 && b.vy === 0))
  }

  /** 判断当前对局是否已结束（避免外部调用 step() 后 TS 过度收窄 phase 类型） */
  isFinished(): boolean {
    return this.phase === 'finished'
  }

  /**
   * 执行击球出杆
   * @param angleRad 瞄准弧度
   * @param power 击球力度（0 ~ 1）
   */
  shoot(angleRad: number, power: number): boolean {
    if (this.phase !== 'aiming') return false
    const cue = this.getCueBall()
    if (!cue.active) return false

    const clampedPower = Math.min(1, Math.max(0.06, power))
    const speed = clampedPower * MAX_SHOT_SPEED
    cue.vx = Math.cos(angleRad) * speed
    cue.vy = Math.sin(angleRad) * speed

    this.phase = 'shooting'
    this.turnPocketedIds = []
    this.firstHitBallId = null
    return true
  }

  /**
   * 犯规后重置白球位置（Ball-in-Hand）
   * 校验坐标位于台面安全边界内且不与任何其他活跃球重叠。
   */
  placeCueBall(x: number, y: number): boolean {
    if (this.phase !== 'ballInHand') return false
    const minX = PLAYFIELD_LEFT + BALL_RADIUS + 1
    const maxX = PLAYFIELD_RIGHT - BALL_RADIUS - 1
    const minY = PLAYFIELD_TOP + BALL_RADIUS + 1
    const maxY = PLAYFIELD_BOTTOM - BALL_RADIUS - 1

    const cx = Math.min(maxX, Math.max(minX, x))
    const cy = Math.min(maxY, Math.max(minY, y))

    const minDist2 = (BALL_RADIUS * 2 + 1) ** 2
    for (const ball of this.balls) {
      if (!ball.active || ball.id === 0) continue
      const dx = cx - ball.x
      const dy = cy - ball.y
      if (dx * dx + dy * dy < minDist2) {
        return false
      }
    }

    const cue = this.getCueBall()
    cue.x = cx
    cue.y = cy
    cue.vx = 0
    cue.vy = 0
    cue.active = true
    this.phase = 'aiming'
    return true
  }

  /**
   * 推进物理与规则时间步
   * @param dtSec 帧间隔时间（秒）
   */
  step(dtSec: number): BilliardsStepEvents {
    const events: BilliardsStepEvents = {
      collisions: [],
      pocketed: [],
      turnSettled: false,
    }
    if (this.phase === 'finished' || dtSec <= 0) {
      return events
    }

    const clampedDt = Math.min(dtSec, 0.05)

    // 单人模式在瞄准/运动/摆球期间均进行倒计时（暂停由外部控制不调用 step）
    if (this.mode === 'solo') {
      this.soloTimeLeftSec = Math.max(0, this.soloTimeLeftSec - clampedDt)
      if (this.soloTimeLeftSec === 0) {
        this.phase = 'finished'
        this.winner = -1
        this.endReason = 'timeout'
        return events
      }
    }

    if (this.phase !== 'shooting') {
      return events
    }

    const subDt = clampedDt / SUB_STEPS
    for (let s = 0; s < SUB_STEPS; s++) {
      this.integratePositions(subDt)
      this.resolvePocketCaptures(events)
      this.resolveCushionCollisions()
      this.resolveBallCollisions(events)
      this.applyFriction(subDt)
    }

    if (this.areAllBallsStopped()) {
      this.settleTurn(events)
    }

    return events
  }

  /** 积分球体位移 */
  private integratePositions(dt: number): void {
    for (const b of this.balls) {
      if (!b.active) continue
      b.x += b.vx * dt
      b.y += b.vy * dt
    }
  }

  /**
   * 检测球体是否落入 6 个袋口
   * 当球心进入袋口中心捕获半径内即视为进袋，立即从桌面移除以免卡在袋角边界。
   */
  private resolvePocketCaptures(events: BilliardsStepEvents): void {
    for (const ball of this.balls) {
      if (!ball.active) continue
      for (const pocket of TABLE_POCKETS) {
        const dx = ball.x - pocket.x
        const dy = ball.y - pocket.y
        if (dx * dx + dy * dy <= pocket.radius * pocket.radius) {
          ball.active = false
          ball.vx = 0
          ball.vy = 0
          this.turnPocketedIds.push(ball.id)
          events.pocketed.push({ ball: { ...ball }, pocketX: pocket.x, pocketY: pocket.y })
          break
        }
      }
    }
  }

  /** 检测并处理球体与四条库边的弹性反弹 */
  private resolveCushionCollisions(): void {
    const minX = PLAYFIELD_LEFT + BALL_RADIUS
    const maxX = PLAYFIELD_RIGHT - BALL_RADIUS
    const minY = PLAYFIELD_TOP + BALL_RADIUS
    const maxY = PLAYFIELD_BOTTOM - BALL_RADIUS

    for (const b of this.balls) {
      if (!b.active) continue
      // 若球正在接近袋口缺口（距离任意袋口 < pocket.radius + 4），放行以便平滑进袋
      const nearPocket = TABLE_POCKETS.some((p) => {
        const dx = b.x - p.x
        const dy = b.y - p.y
        return dx * dx + dy * dy < (p.radius + 4) ** 2
      })
      if (nearPocket) continue

      if (b.x < minX) {
        b.x = minX
        if (b.vx < 0) b.vx = -b.vx * CUSHION_RESTITUTION
      } else if (b.x > maxX) {
        b.x = maxX
        if (b.vx > 0) b.vx = -b.vx * CUSHION_RESTITUTION
      }

      if (b.y < minY) {
        b.y = minY
        if (b.vy < 0) b.vy = -b.vy * CUSHION_RESTITUTION
      } else if (b.y > maxY) {
        b.y = maxY
        if (b.vy > 0) b.vy = -b.vy * CUSHION_RESTITUTION
      }
    }
  }

  /**
   * 处理所有活跃球之间的刚体弹性碰撞（等质量动量守恒）
   * 步骤：
   * 1. 若两球心距小于 2R，按穿透深度各沿连线反向退让一半，彻底消除粘连。
   * 2. 计算法向相对速度 vRel = (vB - vA) · n，仅在彼此靠近（vRel < 0）时施加冲量，
   *    法向冲量大小 j = -(1 + e) * vRel / 2，更新 vA -= j * n, vB += j * n。
   */
  private resolveBallCollisions(events: BilliardsStepEvents): void {
    const minDist = BALL_RADIUS * 2
    const minDist2 = minDist * minDist

    for (let i = 0; i < this.balls.length; i++) {
      const a = this.balls[i]
      if (!a.active) continue

      for (let j = i + 1; j < this.balls.length; j++) {
        const b = this.balls[j]
        if (!b.active) continue

        const dx = b.x - a.x
        const dy = b.y - a.y
        const dist2 = dx * dx + dy * dy
        if (dist2 >= minDist2) continue

        const dist = Math.sqrt(dist2) || 0.001
        const nx = dx / dist
        const ny = dy / dist

        // 1. 穿透位置分离
        const overlap = (minDist - dist) * 0.5
        a.x -= nx * overlap
        a.y -= ny * overlap
        b.x += nx * overlap
        b.y += ny * overlap

        // 记录白球本回合首碰球号（用于双人 8 球犯规判定）
        if (this.firstHitBallId === null) {
          if (a.id === 0) this.firstHitBallId = b.id
          else if (b.id === 0) this.firstHitBallId = a.id
        }

        // 2. 法向速度交换（冲量解算）
        const rvx = b.vx - a.vx
        const rvy = b.vy - a.vy
        const velAlongNormal = rvx * nx + rvy * ny
        if (velAlongNormal >= 0) continue

        const impulse = -(1 + BALL_RESTITUTION) * velAlongNormal * 0.5
        a.vx -= impulse * nx
        a.vy -= impulse * ny
        b.vx += impulse * nx
        b.vy += impulse * ny

        const impactSpeed = Math.abs(velAlongNormal)
        if (impactSpeed > 25) {
          events.collisions.push({
            x: (a.x + b.x) * 0.5,
            y: (a.y + b.y) * 0.5,
            intensity: Math.min(1.5, Math.max(0.25, impactSpeed / 550)),
          })
        }
      }
    }
  }

  /** 应用台面滚动摩擦阻尼，低速时干脆静止 */
  private applyFriction(dt: number): void {
    const damping = Math.exp(-TABLE_FRICTION_PER_SEC * dt * 2.2)
    for (const b of this.balls) {
      if (!b.active) continue
      b.vx *= damping
      b.vy *= damping
      const speed2 = b.vx * b.vx + b.vy * b.vy
      if (speed2 < STOP_SPEED_THRESHOLD * STOP_SPEED_THRESHOLD) {
        b.vx = 0
        b.vy = 0
      }
    }
  }

  /**
   * 停球后执行回合规则结算（单人清台与双人 8 球）
   */
  private settleTurn(events: BilliardsStepEvents): void {
    events.turnSettled = true

    const cueScratched = this.turnPocketedIds.includes(0)
    const eightPocketed = this.turnPocketedIds.includes(8)
    const colorIds = this.turnPocketedIds.filter((id) => id !== 0 && id !== 8)

    if (this.mode === 'solo') {
      this.settleSoloTurn(cueScratched, eightPocketed, colorIds, events)
    } else {
      this.settleVersusTurn(cueScratched, eightPocketed, colorIds, events)
    }
  }

  /** 单人限时清台规则结算 */
  private settleSoloTurn(
    cueScratched: boolean,
    eightPocketed: boolean,
    colorIds: number[],
    events: BilliardsStepEvents,
  ): void {
    // 除黑 8 与白球外是否还剩其他彩球
    const remainingNonEight = this.balls.filter((b) => b.active && b.id !== 0 && b.id !== 8).length

    if (eightPocketed) {
      if (remainingNonEight > 0) {
        // 尚有彩球未清台就提前打进黑 8 -> 判负
        this.phase = 'finished'
        this.winner = -1
        this.endReason = 'early_eight'
        return
      }
      if (cueScratched) {
        // 黑 8 与白球同时进袋 -> 判负
        this.phase = 'finished'
        this.winner = -1
        this.endReason = 'eight_with_foul'
        return
      }
      // 合法清台获胜！加基础分 + 剩余秒数时间奖励
      this.playerScores[0] += 500 + Math.round(this.soloTimeLeftSec * 5)
      this.phase = 'finished'
      this.winner = 0
      this.endReason = 'cleared'
      return
    }

    if (colorIds.length > 0 && !cueScratched) {
      this.streak += colorIds.length
      const gain = colorIds.length * 100 + (this.streak > 1 ? (this.streak - 1) * 40 : 0)
      this.playerScores[0] += gain
      if (this.streak >= 2) {
        events.notice = 'combo_streak'
      }
    } else {
      this.streak = 0
    }

    if (cueScratched) {
      this.playerScores[0] = Math.max(0, this.playerScores[0] - 50)
      this.soloTimeLeftSec = Math.max(0, this.soloTimeLeftSec - 10)
      this.phase = 'ballInHand'
      events.notice = 'foul_scratch'
    } else {
      this.phase = 'aiming'
    }
  }

  /** 双人同屏 8 球对战规则结算 */
  private settleVersusTurn(
    cueScratched: boolean,
    eightPocketed: boolean,
    colorIds: number[],
    events: BilliardsStepEvents,
  ): void {
    const p = this.currentPlayer
    const opp: 0 | 1 = p === 0 ? 1 : 0
    const myGroup = this.playerGroups[p]

    // 统计当前玩家己方花色是否已全部清空
    const myGroupRemaining = myGroup
      ? this.balls.filter((b) => b.active && b.group === myGroup).length
      : Number.POSITIVE_INFINITY

    if (eightPocketed) {
      // 只有当己方已确定花色且已清光己方彩球、并且母球未洗袋时，打进黑 8 才算胜利
      if (myGroup !== null && myGroupRemaining === 0 && !cueScratched) {
        this.playerScores[p] += 500
        this.phase = 'finished'
        this.winner = p
        this.endReason = 'cleared'
      } else {
        this.phase = 'finished'
        this.winner = opp
        this.endReason = cueScratched ? 'eight_with_foul' : 'early_eight'
      }
      return
    }

    // 犯规判定：母球洗袋、未碰任何球、或已定花色后首碰非己方允许球组
    let foul = cueScratched || this.firstHitBallId === null
    if (!foul && myGroup !== null && this.firstHitBallId !== null) {
      const hitGroup = getBallGroup(this.firstHitBallId)
      if (myGroupRemaining > 0 && hitGroup !== myGroup) {
        foul = true
      } else if (myGroupRemaining === 0 && hitGroup !== 'eight') {
        foul = true
      }
    }

    // 定花色（开台首次合法打进彩球且未犯规时）
    if (!foul && myGroup === null && colorIds.length > 0) {
      const firstGroup = getBallGroup(colorIds[0])
      if (firstGroup === 'solid' || firstGroup === 'stripe') {
        this.playerGroups[p] = firstGroup
        this.playerGroups[opp] = firstGroup === 'solid' ? 'stripe' : 'solid'
        events.notice = 'group_assigned'
      }
    }

    const effectiveGroup = this.playerGroups[p]
    const pocketedOwn = effectiveGroup
      ? colorIds.some((id) => getBallGroup(id) === effectiveGroup)
      : colorIds.length > 0

    if (!foul && colorIds.length > 0) {
      this.playerScores[p] += colorIds.length * 100
    }

    if (foul) {
      this.streak = 0
      this.currentPlayer = opp
      this.phase = cueScratched ? 'ballInHand' : 'aiming'
      events.notice = cueScratched ? 'foul_scratch' : 'foul_wrong_ball'
    } else if (pocketedOwn) {
      // 合法打进己方球，继续保留击球权
      this.streak += 1
      this.phase = 'aiming'
      if (!events.notice && this.streak >= 2) {
        events.notice = 'combo_streak'
      }
    } else {
      // 未进球，和平换手
      this.streak = 0
      this.currentPlayer = opp
      this.phase = 'aiming'
    }
  }
}
