/**
 * 《霓虹俄罗斯方块》核心游戏逻辑引擎（纯 TypeScript，与 Vue/Canvas 解耦）
 * 负责维护：
 * - 10×22 内部棋盘（顶部 2 行隐藏缓冲 + 20 行可见区）
 * - 7-Bag 公平随机方块袋生成与 Next 队列管理
 * - SRS 超级旋转及 5 级踢墙判定
 * - 幽灵落点计算（Ghost Piece）
 * - Hold 暂存交换逻辑（每回合限用一次）
 * - 消行检测、基础分 / Tetris 四消 / 连击（Combo）计分与等级下落速度曲线
 * - 触底锁定延迟（Lock Delay）及 Game Over 判定
 */

import { getOccupiedCells, getWallKickTests } from './srs'
import {
  type ActivePiece,
  BOARD_COLS,
  BUFFER_ROWS,
  type CellValue,
  type RotationState,
  TOTAL_ROWS,
  type TetrominoType,
  type TetrisStepEvents,
} from './types'

const ALL_PIECES: readonly TetrominoType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L']

/** 消除 1~4 行的基础倍率表（乘以当前等级） */
const LINE_SCORE_TABLE: Record<number, number> = {
  1: 100,
  2: 300,
  3: 500,
  4: 800,
}

/** 触底后的最大锁定缓冲时间（毫秒）与最大移动/旋转刷新次数 */
const LOCK_DELAY_MS = 450
const MAX_LOCK_RESETS = 12

export interface TetrisEngineOptions {
  /** 可选随机数生成器（默认 Math.random），测试时可注入确定性序列 */
  rng?: () => number
  /** Next 队列长度（默认 4） */
  previewCount?: number
}

/**
 * 霓虹俄罗斯方块引擎类
 */
export class TetrisEngine {
  /** 棋盘网格：[row][col]，row 0..BUFFER_ROWS-1 为顶部缓冲，BUFFER_ROWS..TOTAL_ROWS-1 为可见区 */
  public board: CellValue[][] = []
  /** 当前正在下落的活动方块 */
  public active: ActivePiece | null = null
  /** Hold 暂存槽中的方块类型 */
  public holdType: TetrominoType | null = null
  /** 本回合（当前块落地前）是否允许使用 Hold */
  public canHold = true
  /** 即将出现的方块预览队列 */
  public nextQueue: TetrominoType[] = []

  public score = 0
  public lines = 0
  public level = 1
  public combo = 0
  public isGameOver = false

  private bag: TetrominoType[] = []
  private readonly rng: () => number
  private readonly previewCount: number

  /** 自动下落累积计时器（毫秒） */
  private gravityTimerMs = 0
  /** 触底锁定延迟计时器（毫秒） */
  private lockTimerMs = 0
  /** 触底后已通过移动/旋转重置锁定的次数 */
  private lockResets = 0

  constructor(options?: TetrisEngineOptions) {
    this.rng = options?.rng ?? (() => Math.random())
    this.previewCount = options?.previewCount ?? 4
    this.reset()
  }

  /**
   * 重置整局游戏至初始状态
   */
  reset(): void {
    this.board = Array.from({ length: TOTAL_ROWS }, () =>
      Array.from({ length: BOARD_COLS }, () => null),
    )
    this.holdType = null
    this.canHold = true
    this.score = 0
    this.lines = 0
    this.level = 1
    this.combo = 0
    this.isGameOver = false
    this.bag = []
    this.nextQueue = []
    this.gravityTimerMs = 0
    this.lockTimerMs = 0
    this.lockResets = 0

    this.refillPreviewQueue()
    this.spawnNextPiece()
  }

  /**
   * 7-Bag 公平随机生成器（Fisher-Yates 洗牌）
   * 保证每 7 个方块中必然包含 I/O/T/S/Z/J/L 各一次，避免极端运气导致长期缺块。
   */
  private drawFromBag(): TetrominoType {
    if (this.bag.length === 0) {
      const nextBag = [...ALL_PIECES]
      for (let i = nextBag.length - 1; i > 0; i--) {
        const j = Math.floor(this.rng() * (i + 1))
        const tmp = nextBag[i]
        nextBag[i] = nextBag[j]
        nextBag[j] = tmp
      }
      this.bag = nextBag
    }
    return this.bag.pop()!
  }

  /** 补足 Next 预览队列 */
  private refillPreviewQueue(): void {
    while (this.nextQueue.length < this.previewCount) {
      this.nextQueue.push(this.drawFromBag())
    }
  }

  /**
   * 计算当前等级下的自然下落间隔（毫秒）
   * 等级越高下落越快，最低钳制在 80ms 以保留人类可操作极限。
   */
  getDropIntervalMs(): number {
    return Math.max(80, 900 - (this.level - 1) * 75)
  }

  /**
   * 检测指定方块在目标位置 (x, y) 与旋转态下是否合法（无越界且无已有方块重叠）
   */
  canPlace(type: TetrominoType, x: number, y: number, rotation: RotationState): boolean {
    const cells = getOccupiedCells(type, rotation)
    for (const { dx, dy } of cells) {
      const col = x + dx
      const row = y + dy
      if (col < 0 || col >= BOARD_COLS || row >= TOTAL_ROWS) {
        return false
      }
      // 允许方块顶部暂存于 row < 0 之上（标准宽容判定），但一旦进入棋盘内不可重叠
      if (row >= 0 && this.board[row][col] !== null) {
        return false
      }
    }
    return true
  }

  /**
   * 在棋盘顶部生成下一个方块
   * @returns 若出生位置即与已有方块发生碰撞（Block Out），标记 Game Over 并返回 false
   */
  private spawnNextPiece(): boolean {
    this.refillPreviewQueue()
    const type = this.nextQueue.shift()!
    this.refillPreviewQueue()
    return this.spawnPiece(type)
  }

  /**
   * 将指定类型方块放置于顶部出生坐标
   * I/O 为 4 格宽，出生 x=3；其余 3×3 方块同样置于 x=3（居中）。
   */
  private spawnPiece(type: TetrominoType): boolean {
    const spawnX = 3
    // y=0 位于 BUFFER_ROWS 顶部，使方块主体刚好出现在缓冲与可见交界处
    const spawnY = 0
    if (!this.canPlace(type, spawnX, spawnY, 0)) {
      this.active = null
      this.isGameOver = true
      return false
    }
    this.active = { type, x: spawnX, y: spawnY, rotation: 0 }
    this.gravityTimerMs = 0
    this.lockTimerMs = 0
    this.lockResets = 0
    return true
  }

  /**
   * 尝试水平或垂直移动当前方块
   * @returns 移动成功返回 true
   */
  move(dx: number, dy: number): boolean {
    if (this.isGameOver || !this.active) return false
    const nx = this.active.x + dx
    const ny = this.active.y + dy
    if (!this.canPlace(this.active.type, nx, ny, this.active.rotation)) {
      return false
    }
    this.active.x = nx
    this.active.y = ny
    if (dy === 0) {
      this.tryResetLockDelay()
    }
    return true
  }

  /**
   * 软降一格（向下移动一格并增加 1 分）
   */
  softDrop(): boolean {
    if (this.move(0, 1)) {
      this.score += 1
      this.gravityTimerMs = 0
      return true
    }
    return false
  }

  /**
   * 使用 SRS 超级旋转系统旋转当前方块（含 5 组踢墙测试）
   * @param direction 1 表示顺时针，-1 表示逆时针
   * @returns 旋转（或踢墙后旋转）成功返回 true
   */
  rotate(direction: 1 | -1): boolean {
    if (this.isGameOver || !this.active) return false
    const from = this.active.rotation
    const to = (((from + direction) % 4 + 4) % 4) as RotationState

    const kicks = getWallKickTests(this.active.type, from, to)
    for (const [dx, dy] of kicks) {
      const tx = this.active.x + dx
      const ty = this.active.y + dy
      if (this.canPlace(this.active.type, tx, ty, to)) {
        this.active.x = tx
        this.active.y = ty
        this.active.rotation = to
        this.tryResetLockDelay()
        return true
      }
    }
    return false
  }

  /**
   * 触底后若玩家成功移动或旋转，在上限内刷新锁定计时器，提升高难度下的操作容错
   */
  private tryResetLockDelay(): void {
    if (!this.active) return
    if (this.isTouchingFloor() && this.lockResets < MAX_LOCK_RESETS) {
      this.lockTimerMs = 0
      this.lockResets += 1
    }
  }

  /** 判断当前方块是否已经紧贴下方障碍或底边 */
  isTouchingFloor(): boolean {
    if (!this.active) return false
    return !this.canPlace(this.active.type, this.active.x, this.active.y + 1, this.active.rotation)
  }

  /**
   * 计算当前方块的幽灵落点（Ghost Piece）Y 坐标
   */
  getGhostY(): number | null {
    if (!this.active) return null
    let gy = this.active.y
    while (this.canPlace(this.active.type, this.active.x, gy + 1, this.active.rotation)) {
      gy += 1
    }
    return gy
  }

  /**
   * Hold 暂存 / 交换功能
   * 规则：每次方块锁定前仅可触发一次 Hold，防止玩家在空中无限悬停。
   */
  hold(): boolean {
    if (this.isGameOver || !this.active || !this.canHold) return false
    const currentType = this.active.type
    this.canHold = false

    if (this.holdType === null) {
      this.holdType = currentType
      this.spawnNextPiece()
    } else {
      const swapType = this.holdType
      this.holdType = currentType
      this.spawnPiece(swapType)
    }
    return true
  }

  /**
   * 硬降（Space）：直接落至幽灵落点位置，每格 +2 分并立刻锁定结算
   */
  hardDrop(): TetrisStepEvents {
    if (this.isGameOver || !this.active) {
      return { locked: false, clearedVisibleRows: [], isTetris: false, gameOver: this.isGameOver }
    }
    const ghostY = this.getGhostY() ?? this.active.y
    const droppedRows = Math.max(0, ghostY - this.active.y)
    this.active.y = ghostY
    this.score += droppedRows * 2
    return this.lockActivePiece()
  }

  /**
   * 推进游戏逻辑时间步（供每帧动画循环调用）
   * @param dtMs 距离上一帧的毫秒增量
   */
  tick(dtMs: number): TetrisStepEvents {
    const emptyEvents: TetrisStepEvents = {
      locked: false,
      clearedVisibleRows: [],
      isTetris: false,
      gameOver: this.isGameOver,
    }
    if (this.isGameOver || !this.active || dtMs <= 0) {
      return emptyEvents
    }

    // 防止标签页切回时超大 dt 一次性跨越多行
    const clampedDt = Math.min(dtMs, 250)

    if (this.isTouchingFloor()) {
      this.lockTimerMs += clampedDt
      if (this.lockTimerMs >= LOCK_DELAY_MS) {
        return this.lockActivePiece()
      }
      return emptyEvents
    }

    this.lockTimerMs = 0
    this.gravityTimerMs += clampedDt
    const interval = this.getDropIntervalMs()

    while (this.gravityTimerMs >= interval) {
      this.gravityTimerMs -= interval
      if (!this.move(0, 1)) {
        break
      }
    }

    return emptyEvents
  }

  /**
   * 将当前活动方块写入棋盘网格、执行消行计分并生成下一块
   */
  private lockActivePiece(): TetrisStepEvents {
    if (!this.active) {
      return { locked: false, clearedVisibleRows: [], isTetris: false, gameOver: this.isGameOver }
    }

    const cells = getOccupiedCells(this.active.type, this.active.rotation)
    let allAboveVisible = true

    for (const { dx, dy } of cells) {
      const col = this.active.x + dx
      const row = this.active.y + dy
      if (row >= BUFFER_ROWS) {
        allAboveVisible = false
      }
      if (row >= 0 && row < TOTAL_ROWS && col >= 0 && col < BOARD_COLS) {
        this.board[row][col] = this.active.type
      }
    }

    // Lock Out 判定：若整个方块锁定在顶部缓冲之外，游戏结束
    if (allAboveVisible) {
      this.active = null
      this.isGameOver = true
      return { locked: true, clearedVisibleRows: [], isTetris: false, gameOver: true }
    }

    const clearedVisibleRows = this.clearCompletedLines()
    const count = clearedVisibleRows.length
    if (count > 0) {
      const base = LINE_SCORE_TABLE[count] ?? count * 250
      // 连击判定：连续消行时 combo 从 0 递增，首次消行 combo=0 不加连击奖，第二次起依次 +50*combo*level
      const comboBonus = this.combo > 0 ? 50 * this.combo * this.level : 0
      this.score += base * this.level + comboBonus
      this.combo += 1
      this.lines += count
      this.level = Math.floor(this.lines / 10) + 1
    } else {
      this.combo = 0
    }

    // 锁定后恢复下一回合 Hold 权限，并生成新方块
    this.canHold = true
    const spawned = this.spawnNextPiece()

    return {
      locked: true,
      clearedVisibleRows,
      isTetris: count >= 4,
      gameOver: !spawned,
    }
  }

  /**
   * 扫描并消除所有填满的整行，上方方块整体下移并在顶部补空行
   * @returns 被消除行在可见区（0..19）中的行号数组
   */
  private clearCompletedLines(): number[] {
    const clearedVisibleRows: number[] = []
    const remainingRows: CellValue[][] = []

    for (let row = 0; row < TOTAL_ROWS; row++) {
      const isFull = this.board[row].every((cell) => cell !== null)
      if (isFull) {
        if (row >= BUFFER_ROWS) {
          clearedVisibleRows.push(row - BUFFER_ROWS)
        }
      } else {
        remainingRows.push(this.board[row])
      }
    }

    const clearedTotal = TOTAL_ROWS - remainingRows.length
    if (clearedTotal > 0) {
      const emptyRows = Array.from({ length: clearedTotal }, () =>
        Array.from({ length: BOARD_COLS }, () => null as CellValue),
      )
      this.board = [...emptyRows, ...remainingRows]
    }

    return clearedVisibleRows
  }

  /**
   * 获取仅包含可见 20 行（行 0..19）的棋盘只读视图，便于渲染与测试断言
   */
  getVisibleBoard(): CellValue[][] {
    return this.board.slice(BUFFER_ROWS)
  }
}
