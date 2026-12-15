/**
 * 《水墨肉鸽》核心类型与舞台常量定义模块
 */

/** 四大水墨武学攻击方式 */
export type AttackStyle =
  | 'sword'       // 青霜快剑：高速扇形挥砍 + 墨色飞剑
  | 'ink_ring'    // 八方墨阵：360° 周身墨浪震击 + 螺旋飞轮
  | 'ink_thunder' // 落雷墨柱：远程天降朱砂墨雷精准轰击
  | 'spear_wave'  // 泼墨长枪：超长直线贯穿枪气，破除沿途弹幕

/** 水墨卷轴祝福 ID */
export type ScrollId =
  | 'thousand_swords'   // 万剑归宗：增加飞剑/剑轮/雷柱数量与枪气宽度
  | 'heavy_ink'         // 浓墨重彩：扩大攻击范围并附带减速
  | 'cinnabar_seal'     // 朱砂印记：暴击率提升，暴击触发范围爆炸
  | 'snow_step'         // 踏雪无痕：移速提升并缩减冲刺冷却
  | 'ink_recovery'      // 丹青回春：回复气血并增加生命上限
  | 'sword_heart'       // 剑心通明：攻速与伤害提升
  | 'orbit_swords'      // 御剑护体：召唤环绕周身的护体灵剑
  | 'thunder_resonance' // 墨雷引：每数次攻击伴随天雷，并加快绝技充能

/** 卷轴定义元数据 */
export interface ScrollDefinition {
  id: ScrollId
  name: { 'zh-CN': string; 'en-US': string }
  desc: { 'zh-CN': string; 'en-US': string }
  /** 抽取权重（越高越容易出现） */
  weight: number
  /** 最大可叠加层数 */
  maxStacks: number
  /** 朱砂印章标记字 */
  sealChar: string
}

/** 玩家经卷轴叠加后的实时聚合属性 */
export interface PlayerComputedStats {
  moveSpeed: number
  dashCooldownSec: number
  slashRadius: number
  slashArcRad: number
  attackCooldownSec: number
  baseDamage: number
  swordCount: number
  critChance: number
  critExplosionDamage: number
  critExplosionRadius: number
  slowFactor: number
  slowDurationSec: number
  /** 环绕护体灵剑数量 */
  orbitSwordCount: number
  /** 天雷共鸣触发间隔（0 表示未开启，>0 表示每 N 次攻击额外落雷） */
  thunderTriggerEvery: number
  /** 绝技充能倍率 */
  ultimateChargeMultiplier: number
}

/** 水墨妖兽敌人类型 */
export type EnemyKind = 'bamboo' | 'kite' | 'golem' | 'boss'

/** 房间阶段状态机 */
export type InkPhase = 'playing' | 'scroll_choice' | 'game_over'

/** 玩家状态 */
export interface InkPlayerState {
  x: number
  y: number
  radius: number
  hp: number
  maxHp: number
  aimAngle: number
  /** 当前已随关卡等级解锁的全部武学招式 */
  unlockedStyles: AttackStyle[]
  /** 每种攻击招式各自独立的冷却剩余时间（秒），就绪后可同帧齐发 */
  styleCooldowns: Record<AttackStyle, number>
  attackCount: number
  dashTimerSec: number
  dashCooldownLeftSec: number
  dashDirX: number
  dashDirY: number
  invulnTimerSec: number
  /** 绝技「墨莲破阵」充能值（0 ~ 100） */
  ultimateCharge: number
  /** 护体灵剑当前旋转基准角 */
  orbitAngle: number
}

/** 敌人实例 */
export interface InkEnemy {
  id: number
  kind: EnemyKind
  x: number
  y: number
  radius: number
  hp: number
  maxHp: number
  speed: number
  damage: number
  /** 远程攻击 / Boss 弹幕计时器 */
  actionTimerSec: number
  /** 浓墨减速剩余时间 */
  slowTimerSec: number
  /** 受击闪白计时 */
  hitFlashSec: number
}

/** 投射物（玩家墨色飞剑/剑轮 / 妖兽朱砂弹） */
export interface InkProjectile {
  id: number
  fromPlayer: boolean
  variant: 'sword' | 'chakram' | 'enemy_orb'
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  damage: number
  pierceLeft: number
  lifeSec: number
  spinAngle: number
  hitEnemyIds: number[]
}

/** 水墨太湖石障碍物 */
export interface InkObstacle {
  x: number
  y: number
  radius: number
  /** 有机水墨山石形状随机种子 */
  seed: number
}

/** 墨影冲刺残影帧 */
export interface DashAfterimage {
  x: number
  y: number
  aimAngle: number
  lifeSec: number
  maxLifeSec: number
}

/** 飘字伤害数字（供 Canvas 渲染朱砂红暴击与墨黑普攻） */
export interface DamagePopup {
  x: number
  y: number
  amount: number
  isCrit: boolean
  lifeSec: number
  maxLifeSec: number
}

/** 挥砍 / 环形墨浪弧光事件 */
export interface SlashEffect {
  x: number
  y: number
  angle: number
  radius: number
  arcRad: number
  isRing?: boolean
  lifeSec: number
  maxLifeSec: number
}

/** 天降朱砂墨雷视觉特效 */
export interface ThunderEffect {
  x: number
  y: number
  radius: number
  lifeSec: number
  maxLifeSec: number
}

/** 泼墨长枪直线贯穿光束特效 */
export interface SpearBeamEffect {
  x: number
  y: number
  angle: number
  length: number
  width: number
  lifeSec: number
  maxLifeSec: number
}

/** 妖兽水墨召唤预警阵（延时刷出避免贴脸突袭） */
export interface SpawnPortal {
  kind: EnemyKind
  x: number
  y: number
  timerSec: number
  totalSec: number
}

/** 绝技「墨莲破阵」全屏绽放特效 */
export interface LotusUltimateEffect {
  x: number
  y: number
  maxRadius: number
  lifeSec: number
  maxLifeSec: number
}

/** 引擎单步反馈事件 */
export interface InkStepEvents {
  slashed: boolean
  dashed: boolean
  thunderStruck: boolean
  ultimateCast: boolean
  hits: Array<{ x: number; y: number; damage: number; isCrit: boolean }>
  explosions: Array<{ x: number; y: number; radius: number }>
  playerHurt: boolean
  stageCleared: boolean
  gameOver: boolean
}

export const ARENA_WIDTH = 860
export const ARENA_HEIGHT = 540
export const ARENA_PADDING = 28
