/**
 * 《霓虹俄罗斯方块》核心类型与常量定义模块
 */

/** 经典 7 种 Tetromino 方块类型 */
export type TetrominoType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L'

/** SRS 旋转状态：0=初始朝向，1=顺时针90°(R)，2=180°，3=逆时针90°(L) */
export type RotationState = 0 | 1 | 2 | 3

/** 棋盘标准尺寸常量：可见区 10 列 × 20 行，顶部额外保留 2 行生成缓冲 */
export const BOARD_COLS = 10
export const VISIBLE_ROWS = 20
export const BUFFER_ROWS = 2
export const TOTAL_ROWS = VISIBLE_ROWS + BUFFER_ROWS

/** 单个格子的占用状态（null 表示空，否则存储对应方块类型以决定渲染霓虹色） */
export type CellValue = TetrominoType | null

/** 活动方块实例状态 */
export interface ActivePiece {
  type: TetrominoType
  /** 方块局部 4×4 或 3×3 包围盒左上角在棋盘上的列索引 */
  x: number
  /** 方块局部包围盒左上角在棋盘上的行索引（含顶部 BUFFER_ROWS） */
  y: number
  /** 当前 SRS 旋转态 */
  rotation: RotationState
}

/** 单次消行或锁定事件反馈（供视图层触发粒子爆炸、震屏与音效） */
export interface TetrisStepEvents {
  /** 本次锁定的行坐标列表（用于局部闪光） */
  locked: boolean
  /** 本次消除的行索引（相对于可见区 0..19） */
  clearedVisibleRows: number[]
  /** 是否触发 Tetris 四消 */
  isTetris: boolean
  /** 是否触发游戏结束 */
  gameOver: boolean
}

/** 各方块对应的赛博糖果霓虹配色表 */
export const TETROMINO_COLORS: Record<TetrominoType, { fill: string; glow: string }> = {
  I: { fill: '#00f0ff', glow: 'rgba(0, 240, 255, 0.85)' },
  O: { fill: '#ffe600', glow: 'rgba(255, 230, 0, 0.85)' },
  T: { fill: '#b84dff', glow: 'rgba(184, 77, 255, 0.85)' },
  S: { fill: '#39ff14', glow: 'rgba(57, 255, 20, 0.85)' },
  Z: { fill: '#ff3e9d', glow: 'rgba(255, 62, 157, 0.85)' },
  J: { fill: '#3b82f6', glow: 'rgba(59, 130, 246, 0.85)' },
  L: { fill: '#ff8c00', glow: 'rgba(255, 140, 0, 0.85)' },
}
