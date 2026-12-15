/**
 * 《星际物理桌球》核心类型与球台常量定义模块
 */

/** 游戏模式：solo=单人限时清台挑战，versus=双人同屏本地 8 球对战 */
export type BilliardsMode = 'solo' | 'versus'

/** 球体分组：cue=白球，solid=全色(1-7)，stripe=花色(9-15)，eight=黑8 */
export type BallGroup = 'cue' | 'solid' | 'stripe' | 'eight'

/** 回合阶段状态机 */
export type TurnPhase =
  | 'aiming'       // 等待当前玩家瞄准击球
  | 'shooting'     // 球体运动与物理碰撞模拟中
  | 'ballInHand'   // 犯规后等待放置白球
  | 'finished'     // 本局已分出胜负

/** 单颗台球刚体状态 */
export interface BallState {
  /** 球号：0 为母球（白球），1~15 为彩球 */
  id: number
  group: BallGroup
  x: number
  y: number
  vx: number
  vy: number
  color: string
  /** 是否仍在台面上（进袋后为 false） */
  active: boolean
}

/** 袋口位置定义 */
export interface Pocket {
  x: number
  y: number
  radius: number
}

/** 瞄准射线碰撞预测结果（用于绘制延长虚线与碰撞后折射预测线） */
export interface AimPrediction {
  /** 射线终点（母球在发生碰撞时的圆心位置，或撞库边时的圆心位置） */
  hitX: number
  hitY: number
  /** 撞击目标类别 */
  hitType: 'ball' | 'cushion'
  /** 若撞击到目标球，目标球被撞后的预测前进方向单位向量 */
  targetBall?: {
    id: number
    x: number
    y: number
    dirX: number
    dirY: number
  }
  /** 撞击后母球自身的预测折射/反弹方向单位向量 */
  cueDeflectDir?: {
    dirX: number
    dirY: number
  }
}

/** 物理单步触发的事件汇总（供视图层播放撞击音效、火星粒子与进袋动画） */
export interface BilliardsStepEvents {
  /** 本帧发生球体碰撞的坐标与撞击强度（0.2 ~ 1.5） */
  collisions: Array<{ x: number; y: number; intensity: number }>
  /** 本帧进袋的球列表（含袋口坐标） */
  pocketed: Array<{ ball: BallState; pocketX: number; pocketY: number }>
  /** 回合是否刚刚结束（所有球停稳并完成规则结算） */
  turnSettled: boolean
  /** 本回合消息提示代码 */
  notice?: 'foul_scratch' | 'foul_wrong_ball' | 'group_assigned' | 'combo_streak'
}

/** 球台物理尺寸常量 */
export const TABLE_WIDTH = 900
export const TABLE_HEIGHT = 460
export const RAIL_SIZE = 34
export const PLAYFIELD_LEFT = RAIL_SIZE
export const PLAYFIELD_RIGHT = TABLE_WIDTH - RAIL_SIZE
export const PLAYFIELD_TOP = RAIL_SIZE
export const PLAYFIELD_BOTTOM = TABLE_HEIGHT - RAIL_SIZE

export const BALL_RADIUS = 12
export const POCKET_RADIUS = 21

/** 物理参数常量 */
export const MAX_SHOT_SPEED = 1150
export const BALL_RESTITUTION = 0.94
export const CUSHION_RESTITUTION = 0.84
export const TABLE_FRICTION_PER_SEC = 0.42
export const STOP_SPEED_THRESHOLD = 8

/** 1~15 号标准彩球颜色表 */
export const BALL_COLORS: Record<number, string> = {
  0: '#f8fafc',
  1: '#ffe600',
  2: '#3b82f6',
  3: '#ff3e9d',
  4: '#b84dff',
  5: '#ff8c00',
  6: '#22c55e',
  7: '#dc2626',
  8: '#18181b',
  9: '#ffe600',
  10: '#3b82f6',
  11: '#ff3e9d',
  12: '#b84dff',
  13: '#ff8c00',
  14: '#22c55e',
  15: '#dc2626',
}

/** 6 个袋口标准坐标（四角袋 + 上下两中袋） */
export const TABLE_POCKETS: readonly Pocket[] = [
  { x: PLAYFIELD_LEFT + 2, y: PLAYFIELD_TOP + 2, radius: POCKET_RADIUS },
  { x: TABLE_WIDTH / 2, y: PLAYFIELD_TOP - 2, radius: POCKET_RADIUS },
  { x: PLAYFIELD_RIGHT - 2, y: PLAYFIELD_TOP + 2, radius: POCKET_RADIUS },
  { x: PLAYFIELD_LEFT + 2, y: PLAYFIELD_BOTTOM - 2, radius: POCKET_RADIUS },
  { x: TABLE_WIDTH / 2, y: PLAYFIELD_BOTTOM + 2, radius: POCKET_RADIUS },
  { x: PLAYFIELD_RIGHT - 2, y: PLAYFIELD_BOTTOM - 2, radius: POCKET_RADIUS },
]
