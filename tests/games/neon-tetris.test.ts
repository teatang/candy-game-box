/**
 * 《霓虹俄罗斯方块》核心引擎单元测试
 * 覆盖 7-Bag 公平洗牌、SRS 顺逆时针旋转与踢墙、幽灵落点、Hold 暂存、消行计分、Combo 连击、升级曲线及 Game Over 判定。
 */
import { describe, expect, it } from 'vitest'
import { TetrisEngine } from '@/games/neon-tetris/engine'
import {
  BOARD_COLS,
  BUFFER_ROWS,
  TOTAL_ROWS,
  type TetrominoType,
} from '@/games/neon-tetris/types'

/** 填充棋盘底部指定若干可见行（留出特定缺口列供精确消行测试） */
function fillVisibleRowWithGap(engine: TetrisEngine, visRow: number, gapCols: number[], fillType: TetrominoType = 'J') {
  const realRow = BUFFER_ROWS + visRow
  for (let c = 0; c < BOARD_COLS; c++) {
    engine.board[realRow][c] = gapCols.includes(c) ? null : fillType
  }
}

describe('TetrisEngine', () => {
  it('7-Bag 公平洗牌应确保每 7 个生成的方块覆盖全部 7 种类型', () => {
    const engine = new TetrisEngine({ previewCount: 7 })
    const firstSeven: TetrominoType[] = [engine.active!.type]
    while (firstSeven.length < 7) {
      engine.hardDrop()
      firstSeven.push(engine.active!.type)
    }
    expect(new Set(firstSeven).size).toBe(7)
  })

  it('应正确处理左右边界碰撞并支持软降/硬降计分', () => {
    const engine = new TetrisEngine()
    engine.active = { type: 'T', x: 3, y: 2, rotation: 0 }

    // 连续向左移动直到贴墙
    while (engine.move(-1, 0)) {
      // keep moving
    }
    expect(engine.active.x).toBe(0)
    expect(engine.move(-1, 0)).toBe(false)

    // 软降一格应增加 1 分
    const scoreBefore = engine.score
    expect(engine.softDrop()).toBe(true)
    expect(engine.score).toBe(scoreBefore + 1)

    // 硬降应直接落底并按每格 +2 分结算
    const ghostY = engine.getGhostY()!
    const dist = ghostY - engine.active.y
    const events = engine.hardDrop()
    expect(events.locked).toBe(true)
    expect(engine.score).toBe(scoreBefore + 1 + dist * 2)
  })

  it('应支持 SRS 贴墙踢墙（Wall Kick），包含 T 方块与 I 方块', () => {
    const engine = new TetrisEngine()

    // 场景 1：T 方块处于旋转态 3（左尖朝左，右侧空白在 col+2），贴右墙放置后逆时针/顺时针旋转触发踢墙
    engine.active = { type: 'T', x: BOARD_COLS - 2, y: 5, rotation: 1 }
    // 从态 1 (右指) 转回态 0 (平底) 时，态 0 需要左格 col+0，若紧贴左墙 x=-1 则应向右踢墙到 x=0
    engine.active = { type: 'T', x: -1, y: 5, rotation: 1 }
    expect(engine.rotate(-1)).toBe(true)
    expect(engine.active.rotation).toBe(0)
    expect(engine.active.x).toBe(0)

    // 场景 2：I 方块处于竖直态 1（第 2 列占用），贴右墙放置 x=7 顺时针旋转为态 2（4 格横条）时必须向左踢墙至 x=6
    engine.active = { type: 'I', x: 7, y: 6, rotation: 1 }
    expect(engine.rotate(1)).toBe(true)
    expect(engine.active.rotation).toBe(2)
    expect(engine.active.x).toBe(6)
  })

  it('应准确计算幽灵落点 Ghost Y', () => {
    const engine = new TetrisEngine()
    // 在可见第 15 行放置一个障碍物于 x=4
    engine.board[BUFFER_ROWS + 15][4] = 'Z'
    engine.active = { type: 'O', x: 3, y: 2, rotation: 0 }
    // O 方块矩阵占用 row 0..1, col 1..2（即 x+1=4, x+2=5）
    // 障碍物在 BUFFER_ROWS + 15 = 17 行，故 O 方块底边(y+1)最多落到 16 行 -> y = 15
    expect(engine.getGhostY()).toBe(BUFFER_ROWS + 15 - 2)
  })

  it('Hold 暂存功能应支持交换且同一回合内禁止二次 Hold，锁定后恢复', () => {
    const engine = new TetrisEngine()
    const firstType = engine.active!.type
    const secondType = engine.nextQueue[0]

    // 首次 Hold 存入 firstType 并弹出 nextQueue 首位
    expect(engine.hold()).toBe(true)
    expect(engine.holdType).toBe(firstType)
    expect(engine.active!.type).toBe(secondType)
    expect(engine.canHold).toBe(false)

    // 未锁定前禁止再次 Hold
    expect(engine.hold()).toBe(false)

    // 硬降锁定后，canHold 恢复，再次 Hold 应把 secondType 与 firstType 互换
    engine.hardDrop()
    expect(engine.canHold).toBe(true)
    const thirdType = engine.active!.type
    expect(engine.hold()).toBe(true)
    expect(engine.active!.type).toBe(firstType)
    expect(engine.holdType).toBe(thirdType)
  })

  it('应正确执行单消、Tetris 四消、连击 Combo 加分与等级提升', () => {
    const engine = new TetrisEngine()

    // 1. 构造底部第 19 行（可见最底行）单行缺 4 列，用横置 I 块完成单消
    fillVisibleRowWithGap(engine, 19, [3, 4, 5, 6])
    engine.active = { type: 'I', x: 3, y: 15, rotation: 0 }
    const singleEvent = engine.hardDrop()
    expect(singleEvent.clearedVisibleRows).toEqual([19])
    expect(singleEvent.isTetris).toBe(false)
    expect(engine.lines).toBe(1)
    expect(engine.combo).toBe(1)
    const scoreAfterSingle = engine.score
    expect(scoreAfterSingle).toBeGreaterThanOrEqual(100)

    // 2. 紧接着连续构造 4 行缺第 3 列，用竖置 I 块完成 Tetris 四消并触发 Combo 加分
    for (let r = 16; r <= 19; r++) {
      fillVisibleRowWithGap(engine, r, [3])
    }
    // 竖置 I 块 rotation=1 占用局部 col=2，故 x=1 时恰好落入第 3 列
    engine.active = { type: 'I', x: 1, y: 10, rotation: 1 }
    const tetrisEvent = engine.hardDrop()
    expect(tetrisEvent.clearedVisibleRows).toEqual([16, 17, 18, 19])
    expect(tetrisEvent.isTetris).toBe(true)
    expect(engine.lines).toBe(5)
    expect(engine.combo).toBe(2)
    // 本次应包含 800 * 1 (Tetris) + 50 * 1 * 1 (Combo) + 硬降分
    expect(engine.score - scoreAfterSingle).toBeGreaterThanOrEqual(850)

    // 3. 消除累计达到 10 行后等级应升为 2，下落速度加快
    // 当前已消 5 行，先执行一次 4 消（凑至 9 行），再执行一次单消（凑至 10 行）
    for (let r = 16; r <= 19; r++) {
      fillVisibleRowWithGap(engine, r, [3])
    }
    engine.active = { type: 'I', x: 1, y: 10, rotation: 1 }
    engine.hardDrop()
    fillVisibleRowWithGap(engine, 19, [3, 4, 5, 6])
    engine.active = { type: 'I', x: 3, y: 15, rotation: 0 }
    engine.hardDrop()

    expect(engine.lines).toBe(10)
    expect(engine.level).toBe(2)
    expect(engine.getDropIntervalMs()).toBeLessThan(900)
  })

  it('tick 推进应触发自动重力下落及触底 Lock Delay 自动锁定', () => {
    const engine = new TetrisEngine()
    const startY = engine.active!.y
    engine.tick(200)
    expect(engine.active!.y).toBe(startY)

    // 超过初始 900ms 间隔后下落一格（单次 tick 钳制 250ms，循环调用模拟流逝）
    for (let i = 0; i < 4; i++) {
      engine.tick(250)
    }
    expect(engine.active!.y).toBe(startY + 1)

    // 移动到最底部并等待超过 Lock Delay (450ms) 自动锁定
    engine.active!.y = engine.getGhostY()!
    expect(engine.isTouchingFloor()).toBe(true)
    engine.tick(250)
    const lockEvents = engine.tick(250)
    expect(lockEvents.locked).toBe(true)
  })

  it('当出生区被已有方块堵死时应触发 Game Over，并可通过 reset 完整复原', () => {
    const engine = new TetrisEngine()
    // 堵满顶部出生行
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < BOARD_COLS; c++) {
        engine.board[r][c] = 'Z'
      }
    }
    const events = engine.hardDrop()
    expect(events.gameOver).toBe(true)
    expect(engine.isGameOver).toBe(true)
    expect(engine.active).toBeNull()

    // reset 后恢复正常
    engine.reset()
    expect(engine.isGameOver).toBe(false)
    expect(engine.score).toBe(0)
    expect(engine.lines).toBe(0)
    expect(engine.level).toBe(1)
    expect(engine.board).toHaveLength(TOTAL_ROWS)
    expect(engine.active).not.toBeNull()
  })
})
