/**
 * 《星际物理桌球》核心物理与 8 球规则引擎单元测试
 * 覆盖初始摆球合法性、2D 刚体动量碰撞、库边反弹与摩擦停球、进袋判定、白球犯规重置、
 * 射线碰撞折射预测（predictAimTrajectory）以及单/双人 8 球胜负判定。
 */
import { describe, expect, it } from 'vitest'
import { BilliardsEngine, predictAimTrajectory } from '@/games/cosmic-billiards/engine'
import {
  BALL_RADIUS,
  PLAYFIELD_BOTTOM,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  PLAYFIELD_TOP,
  TABLE_POCKETS,
} from '@/games/cosmic-billiards/types'

/** 推进物理步进直至所有球静止或达到最大模拟步数 */
function simulateUntilSettled(engine: BilliardsEngine, maxSteps = 400) {
  for (let i = 0; i < maxSteps; i++) {
    const events = engine.step(1 / 60)
    if (events.turnSettled || engine.phase === 'finished') {
      return events
    }
  }
  return null
}

describe('BilliardsEngine', () => {
  it('初始开球阵型应包含 16 颗球且互不重叠、全部位于台面有效区域内', () => {
    const engine = new BilliardsEngine('solo')
    expect(engine.balls).toHaveLength(16)

    for (let i = 0; i < engine.balls.length; i++) {
      const a = engine.balls[i]
      expect(a.active).toBe(true)
      expect(a.x).toBeGreaterThanOrEqual(PLAYFIELD_LEFT + BALL_RADIUS)
      expect(a.x).toBeLessThanOrEqual(PLAYFIELD_RIGHT - BALL_RADIUS)
      expect(a.y).toBeGreaterThanOrEqual(PLAYFIELD_TOP + BALL_RADIUS)
      expect(a.y).toBeLessThanOrEqual(PLAYFIELD_BOTTOM - BALL_RADIUS)

      for (let j = i + 1; j < engine.balls.length; j++) {
        const b = engine.balls[j]
        const dist = Math.hypot(a.x - b.x, a.y - b.y)
        expect(dist).toBeGreaterThanOrEqual(BALL_RADIUS * 2 - 0.01)
      }
    }
  })

  it('应满足 2D 刚体等质量正碰动量传递与摩擦减速停球', () => {
    const engine = new BilliardsEngine('solo')
    // 仅保留母球与 1 号目标球处于同一水平线上进行正碰测试
    for (const b of engine.balls) {
      b.active = b.id === 0 || b.id === 1
    }
    const cue = engine.getCueBall()
    const ball1 = engine.balls.find((b) => b.id === 1)!
    cue.x = 250
    cue.y = 230
    ball1.x = 340
    ball1.y = 230

    engine.shoot(0, 0.7)

    let collisionDetected = false
    for (let i = 0; i < 300; i++) {
      const ev = engine.step(1 / 60)
      if (ev.collisions.length > 0) {
        collisionDetected = true
      }
      if (ev.turnSettled) break
    }

    expect(collisionDetected).toBe(true)
    // 1 号球沿 +X 方向明显向前运动并停下，母球因几乎正碰而远落后于 1 号球
    expect(ball1.x).toBeGreaterThan(420)
    expect(ball1.x).toBeGreaterThan(cue.x + 80)
    expect(engine.areAllBallsStopped()).toBe(true)
    expect(engine.phase).toBe('aiming')
  })

  it('撞击库边应发生弹性反弹而非穿出边界', () => {
    const engine = new BilliardsEngine('solo')
    for (const b of engine.balls) {
      b.active = b.id === 0
    }
    const cue = engine.getCueBall()
    cue.x = PLAYFIELD_RIGHT - 35
    cue.y = 230

    // 朝右库边（避开中袋/角袋）高速击球
    engine.shoot(0, 0.8)
    simulateUntilSettled(engine)

    expect(cue.x).toBeGreaterThanOrEqual(PLAYFIELD_LEFT + BALL_RADIUS)
    expect(cue.x).toBeLessThanOrEqual(PLAYFIELD_RIGHT - BALL_RADIUS)
    // 反弹后应向左移回
    expect(cue.x).toBeLessThan(PLAYFIELD_RIGHT - 40)
  })

  it('白球进袋应判定犯规进入 ballInHand，且 placeCueBall 禁止与他球重叠', () => {
    const engine = new BilliardsEngine('solo')
    const cue = engine.getCueBall()
    const target = engine.balls.find((b) => b.id === 1)!
    const pocket = TABLE_POCKETS[1] // 上中袋

    // 把白球对准上中袋击打
    cue.x = pocket.x
    cue.y = pocket.y + 42
    engine.shoot(-Math.PI / 2, 0.45)
    simulateUntilSettled(engine)

    expect(cue.active).toBe(false)
    expect(engine.phase).toBe('ballInHand')

    // 试图把白球放到与 1 号球完全重叠的位置应被拒绝
    expect(engine.placeCueBall(target.x, target.y)).toBe(false)
    expect(engine.phase).toBe('ballInHand')

    // 放到空旷合法区域应成功恢复 aiming 状态
    expect(engine.placeCueBall(PLAYFIELD_LEFT + 80, PLAYFIELD_BOTTOM - 80)).toBe(true)
    expect(cue.active).toBe(true)
    expect(engine.phase).toBe('aiming')
  })

  it('predictAimTrajectory 应正确预测命中目标球或库边的折射路线', () => {
    const engine = new BilliardsEngine('solo')
    for (const b of engine.balls) {
      b.active = b.id === 0 || b.id === 2
    }
    const cue = engine.getCueBall()
    const ball2 = engine.balls.find((b) => b.id === 2)!
    cue.x = 200
    cue.y = 200
    ball2.x = 320
    // 稍微偏上以产生斜向切球折射
    ball2.y = 200 - BALL_RADIUS

    const hitPred = predictAimTrajectory(cue, 0, engine.balls)
    expect(hitPred.hitType).toBe('ball')
    expect(hitPred.targetBall?.id).toBe(2)
    expect(hitPred.targetBall!.dirX).toBeGreaterThan(0)
    expect(hitPred.targetBall!.dirY).toBeLessThan(0)
    expect(hitPred.cueDeflectDir).toBeDefined()

    // 朝空旷左库边瞄准应预测库边反射
    const wallPred = predictAimTrajectory(cue, Math.PI, engine.balls)
    expect(wallPred.hitType).toBe('cushion')
    expect(wallPred.hitX).toBeCloseTo(PLAYFIELD_LEFT + BALL_RADIUS, 1)
    expect(wallPred.cueDeflectDir?.dirX).toBeGreaterThan(0)
  })

  it('单人模式提前打进黑 8 判负，清完所有彩球后打进黑 8 获胜', () => {
    // 1. 尚有彩球时打进黑 8 -> 判负
    const loseEngine = new BilliardsEngine('solo')
    const pocket = TABLE_POCKETS[1]
    const cue1 = loseEngine.getCueBall()
    const eight1 = loseEngine.balls.find((b) => b.id === 8)!
    cue1.x = pocket.x
    cue1.y = pocket.y + 85
    eight1.x = pocket.x
    eight1.y = pocket.y + 42
    loseEngine.shoot(-Math.PI / 2, 0.5)
    simulateUntilSettled(loseEngine)

    expect(loseEngine.phase).toBe('finished')
    expect(loseEngine.winner).toBe(-1)
    expect(loseEngine.endReason).toBe('early_eight')

    // 2. 清空其余彩球后打进黑 8 -> 获胜并获得时间奖励分
    const winEngine = new BilliardsEngine('solo')
    for (const b of winEngine.balls) {
      b.active = b.id === 0 || b.id === 8
    }
    const cue2 = winEngine.getCueBall()
    const eight2 = winEngine.balls.find((b) => b.id === 8)!
    cue2.x = pocket.x
    cue2.y = pocket.y + 85
    eight2.x = pocket.x
    eight2.y = pocket.y + 42
    winEngine.shoot(-Math.PI / 2, 0.5)
    simulateUntilSettled(winEngine)

    expect(winEngine.phase).toBe('finished')
    expect(winEngine.winner).toBe(0)
    expect(winEngine.endReason).toBe('cleared')
    expect(winEngine.playerScores[0]).toBeGreaterThan(500)
  })

  it('双人 8 球模式应正确分配花色并在打错球时换手', () => {
    const engine = new BilliardsEngine('versus')
    for (const b of engine.balls) {
      b.active = b.id === 0 || b.id === 1 || b.id === 9 || b.id === 8
    }
    const pocket = TABLE_POCKETS[1]
    const cue = engine.getCueBall()
    const solid1 = engine.balls.find((b) => b.id === 1)!
    const stripe9 = engine.balls.find((b) => b.id === 9)!

    // 把 9 号放到空旷处，让玩家 1 打进 1 号全色球完成定组
    stripe9.x = 700
    stripe9.y = 320
    cue.x = pocket.x
    cue.y = pocket.y + 85
    solid1.x = pocket.x
    solid1.y = pocket.y + 42
    engine.shoot(-Math.PI / 2, 0.5)
    simulateUntilSettled(engine)

    expect(engine.playerGroups).toEqual(['solid', 'stripe'])
    expect(engine.currentPlayer).toBe(0) // 合法进球继续保留球权

    // 玩家 1 错打 9 号花色球，未进球且先碰非己方球 -> 犯规换手给玩家 2
    cue.x = 580
    cue.y = 320
    engine.shoot(0, 0.35)
    simulateUntilSettled(engine)

    expect(engine.currentPlayer).toBe(1)
  })
})
