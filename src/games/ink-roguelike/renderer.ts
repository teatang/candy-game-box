/**
 * 《水墨肉鸽》国风丹青水墨 Canvas 2D 渲染器模块
 * 将复杂的宣纸肌理、远山亭台、太湖石皴法、斗笠剑客、四大水墨妖兽与八卦墨阵绘制逻辑抽离至此模块，
 * 并通过离屏 Canvas 缓存静态宣纸山水底图，确保高精致度下依然保持 60FPS 流畅帧率。
 */

import type { InkRoguelikeEngine } from './engine'
import {
  ARENA_HEIGHT,
  ARENA_PADDING,
  ARENA_WIDTH,
  type InkEnemy,
  type InkObstacle,
} from './types'

/** 水墨飞溅粒子 */
export interface InkSplashParticle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  life: number
  maxLife: number
}

/** 随风飘落的环境竹叶 / 墨梅花瓣 */
export interface AmbientPetal {
  x: number
  y: number
  vx: number
  vy: number
  rot: number
  vRot: number
  size: number
  isPlum: boolean
}

/**
 * 离屏生成并缓存精致的宣纸山水画卷底图
 */
export function createInkBackdropCanvas(): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null
  const off = document.createElement('canvas')
  off.width = ARENA_WIDTH
  off.height = ARENA_HEIGHT
  const ctx = off.getContext('2d')
  if (!ctx) return null

  // 1. 温润陈年宣纸渐变底色
  const paperGrad = ctx.createRadialGradient(
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.45,
    30,
    ARENA_WIDTH * 0.5,
    ARENA_HEIGHT * 0.5,
    ARENA_WIDTH * 0.75,
  )
  paperGrad.addColorStop(0, '#f8f3e8')
  paperGrad.addColorStop(0.65, '#eee5d3')
  paperGrad.addColorStop(1, '#dfd2ba')
  ctx.fillStyle = paperGrad
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT)

  // 2. 宣纸细微纤维与水墨洇染茶渍斑点（确定性伪随机分布）
  for (let i = 0; i < 160; i++) {
    const px = ((i * 197 + 41) % ARENA_WIDTH)
    const py = ((i * 131 + 23) % ARENA_HEIGHT)
    const len = 6 + (i % 14)
    const ang = (i * 0.7) % Math.PI
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(120, 102, 74, 0.08)' : 'rgba(255, 252, 244, 0.25)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(px, py)
    ctx.lineTo(px + Math.cos(ang) * len, py + Math.sin(ang) * len)
    ctx.stroke()
  }

  // 淡墨水晕（Wet Ink Wash Blooms）
  const blooms = [
    { x: 140, y: 120, r: 95, a: 0.045 },
    { x: 710, y: 150, r: 120, a: 0.04 },
    { x: 640, y: 420, r: 110, a: 0.045 },
    { x: 220, y: 400, r: 85, a: 0.035 },
  ]
  for (const b of blooms) {
    const g = ctx.createRadialGradient(b.x, b.y, 10, b.x, b.y, b.r)
    g.addColorStop(0, `rgba(28, 28, 34, ${b.a})`)
    g.addColorStop(0.7, `rgba(45, 45, 52, ${b.a * 0.4})`)
    g.addColorStop(1, 'rgba(45, 45, 52, 0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2)
    ctx.fill()
  }

  // 3. 远景淡墨群山（两层错落山峦 + 留白山岚）
  ctx.fillStyle = 'rgba(30, 32, 38, 0.055)'
  ctx.beginPath()
  ctx.moveTo(0, ARENA_HEIGHT * 0.56)
  ctx.bezierCurveTo(160, ARENA_HEIGHT * 0.34, 300, ARENA_HEIGHT * 0.52, 470, ARENA_HEIGHT * 0.42)
  ctx.bezierCurveTo(610, ARENA_HEIGHT * 0.33, 740, ARENA_HEIGHT * 0.48, ARENA_WIDTH, ARENA_HEIGHT * 0.39)
  ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT)
  ctx.lineTo(0, ARENA_HEIGHT)
  ctx.closePath()
  ctx.fill()

  // 山间飞檐古亭剪影
  ctx.save()
  ctx.fillStyle = 'rgba(24, 24, 29, 0.11)'
  const px = 675
  const py = 204
  ctx.beginPath()
  ctx.moveTo(px - 26, py)
  ctx.quadraticCurveTo(px, py - 18, px + 26, py)
  ctx.lineTo(px + 18, py + 4)
  ctx.lineTo(px - 18, py + 4)
  ctx.closePath()
  ctx.fill()
  ctx.fillRect(px - 11, py + 4, 3, 18)
  ctx.fillRect(px + 8, py + 4, 3, 18)
  ctx.restore()

  // 近景淡墨山丘与水波涟漪
  ctx.fillStyle = 'rgba(24, 24, 28, 0.065)'
  ctx.beginPath()
  ctx.moveTo(0, ARENA_HEIGHT * 0.82)
  ctx.quadraticCurveTo(ARENA_WIDTH * 0.24, ARENA_HEIGHT * 0.65, ARENA_WIDTH * 0.52, ARENA_HEIGHT * 0.78)
  ctx.quadraticCurveTo(ARENA_WIDTH * 0.82, ARENA_HEIGHT * 0.64, ARENA_WIDTH, ARENA_HEIGHT * 0.8)
  ctx.lineTo(ARENA_WIDTH, ARENA_HEIGHT)
  ctx.lineTo(0, ARENA_HEIGHT)
  ctx.closePath()
  ctx.fill()

  // 中央演武场淡墨八卦圆环水印
  ctx.save()
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.075)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(ARENA_WIDTH / 2, ARENA_HEIGHT / 2, 108, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([8, 6])
  ctx.beginPath()
  ctx.arc(ARENA_WIDTH / 2, ARENA_HEIGHT / 2, 92, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()

  // 4. 四周古风画卷边框 + 回纹角花
  const m = ARENA_PADDING - 5
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.72)'
  ctx.lineWidth = 3
  ctx.strokeRect(m, m, ARENA_WIDTH - m * 2, ARENA_HEIGHT - m * 2)
  ctx.strokeStyle = 'rgba(180, 140, 80, 0.45)'
  ctx.lineWidth = 1.2
  ctx.strokeRect(m + 5, m + 5, ARENA_WIDTH - (m + 5) * 2, ARENA_HEIGHT - (m + 5) * 2)

  // 四角朱砂微角印
  const corners = [
    [m + 5, m + 5, 1, 1],
    [ARENA_WIDTH - m - 5, m + 5, -1, 1],
    [m + 5, ARENA_HEIGHT - m - 5, 1, -1],
    [ARENA_WIDTH - m - 5, ARENA_HEIGHT - m - 5, -1, -1],
  ] as const
  ctx.strokeStyle = 'rgba(200, 40, 41, 0.55)'
  ctx.lineWidth = 2
  for (const [cx, cy, sx, sy] of corners) {
    ctx.beginPath()
    ctx.moveTo(cx, cy + sy * 16)
    ctx.lineTo(cx, cy)
    ctx.lineTo(cx + sx * 16, cy)
    ctx.stroke()
  }

  // 右上角朱砂闲章「水墨剑心」
  ctx.save()
  ctx.globalAlpha = 0.68
  ctx.fillStyle = '#c82829'
  ctx.fillRect(ARENA_WIDTH - m - 38, m + 12, 24, 24)
  ctx.strokeStyle = '#f6f1e6'
  ctx.lineWidth = 1
  ctx.strokeRect(ARENA_WIDTH - m - 36, m + 14, 20, 20)
  ctx.fillStyle = '#f6f1e6'
  ctx.font = 'bold 9px serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('水墨', ARENA_WIDTH - m - 26, m + 20)
  ctx.fillText('剑心', ARENA_WIDTH - m - 26, m + 30)
  ctx.restore()

  return off
}

/**
 * 绘制精致太湖石障碍物（有机起伏轮廓 + 皴法墨纹 + 苔藓青绿 + 旁逸墨竹）
 */
function drawTaihuRock(ctx: CanvasRenderingContext2D, obs: InkObstacle, timeSec: number) {
  ctx.save()
  ctx.translate(obs.x, obs.y)

  // 地面水墨投影
  ctx.fillStyle = 'rgba(24, 24, 27, 0.14)'
  ctx.beginPath()
  ctx.ellipse(3, 6, obs.radius * 1.06, obs.radius * 0.92, 0, 0, Math.PI * 2)
  ctx.fill()

  // 构建多瓣太湖石凹凸有机轮廓
  const points = 14
  ctx.beginPath()
  for (let i = 0; i <= points; i++) {
    const a = (i / points) * Math.PI * 2
    const wobble = 0.84 + 0.16 * Math.sin(a * 3 + obs.seed) + 0.08 * Math.cos(a * 5 - obs.seed * 0.7)
    const r = obs.radius * wobble
    const px = Math.cos(a) * r
    const py = Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()

  const rockGrad = ctx.createRadialGradient(-obs.radius * 0.25, -obs.radius * 0.3, 3, 0, 0, obs.radius)
  rockGrad.addColorStop(0, '#62626d')
  rockGrad.addColorStop(0.55, '#33333b')
  rockGrad.addColorStop(1, '#16161b')
  ctx.fillStyle = rockGrad
  ctx.fill()

  ctx.strokeStyle = '#0f0f13'
  ctx.lineWidth = 2.2
  ctx.stroke()

  // 太湖石“漏”孔（透出宣纸底色）
  ctx.fillStyle = '#ebe2cf'
  ctx.beginPath()
  ctx.ellipse(obs.radius * 0.22, -obs.radius * 0.14, obs.radius * 0.18, obs.radius * 0.13, 0.4, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 1.2
  ctx.stroke()

  // 皴法纹理弧线
  ctx.strokeStyle = 'rgba(246, 241, 230, 0.22)'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  ctx.arc(-obs.radius * 0.18, -obs.radius * 0.15, obs.radius * 0.45, -2.4, -0.8)
  ctx.stroke()

  // 石畔青苔点缀
  ctx.fillStyle = 'rgba(77, 124, 15, 0.65)'
  ctx.beginPath()
  ctx.arc(-obs.radius * 0.42, obs.radius * 0.36, 3.5, 0, Math.PI * 2)
  ctx.arc(-obs.radius * 0.26, obs.radius * 0.45, 2.5, 0, Math.PI * 2)
  ctx.fill()

  // 较大山石旁生一枝随风轻摇的水墨竹叶
  if (obs.radius > 27) {
    const sway = Math.sin(timeSec * 2.2 + obs.seed) * 3
    ctx.strokeStyle = '#27272a'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(obs.radius * 0.65, obs.radius * 0.35)
    ctx.quadraticCurveTo(obs.radius * 0.9, -obs.radius * 0.2, obs.radius * 0.8 + sway, -obs.radius * 0.85)
    ctx.stroke()

    ctx.fillStyle = '#365314'
    ctx.save()
    ctx.translate(obs.radius * 0.8 + sway, -obs.radius * 0.85)
    ctx.rotate(-0.4 + sway * 0.04)
    ctx.beginPath()
    ctx.ellipse(6, 0, 7, 2.4, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.rotate(0.75)
    ctx.beginPath()
    ctx.ellipse(5, 0, 6, 2.2, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  ctx.restore()
}

/**
 * 绘制精致水墨剑客（青衫墨袍 + 斗笠 + 朱砂剑穗长剑 + 飘带）
 */
function drawInkSwordsman(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  aimAngle: number,
  invulnTimer: number,
  timeSec: number,
  isMoving: boolean,
  alphaOverride?: number,
) {
  ctx.save()
  const baseAlpha = alphaOverride ?? (invulnTimer > 0 ? (Math.sin(timeSec * 36) > 0 ? 0.5 : 0.85) : 1)
  ctx.globalAlpha = baseAlpha
  ctx.translate(x, y)

  // 地面水墨影
  ctx.fillStyle = 'rgba(24, 24, 27, 0.22)'
  ctx.beginPath()
  ctx.ellipse(0, radius * 0.72, radius * 0.95, radius * 0.42, 0, 0, Math.PI * 2)
  ctx.fill()

  const bob = isMoving ? Math.sin(timeSec * 14) * 1.8 : Math.sin(timeSec * 3) * 0.8

  // 飘逸墨袍下摆与朱砂腰带飘带（背对剑指方向飘动）
  const backAngle = aimAngle + Math.PI
  const flutter = Math.sin(timeSec * 9) * 0.22
  ctx.save()
  ctx.rotate(backAngle + flutter)
  // 墨色披风衣袂
  ctx.fillStyle = '#18181b'
  ctx.beginPath()
  ctx.moveTo(0, -radius * 0.55)
  ctx.quadraticCurveTo(radius * 1.1, -radius * 0.45, radius * 1.35, 0)
  ctx.quadraticCurveTo(radius * 1.1, radius * 0.45, 0, radius * 0.55)
  ctx.closePath()
  ctx.fill()
  // 朱砂长飘带
  ctx.strokeStyle = '#c82829'
  ctx.lineWidth = 2.6
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(4, -3)
  ctx.quadraticCurveTo(radius * 1.0, -7 + Math.sin(timeSec * 12) * 3, radius * 1.55, -2)
  ctx.stroke()
  ctx.restore()

  // 手持长剑（随瞄准角度旋转）
  ctx.save()
  ctx.translate(0, bob * 0.4)
  ctx.rotate(aimAngle)
  // 剑身寒芒
  const bladeGrad = ctx.createLinearGradient(radius * 0.6, 0, radius + 24, 0)
  bladeGrad.addColorStop(0, '#27272a')
  bladeGrad.addColorStop(0.5, '#71717a')
  bladeGrad.addColorStop(1, '#f8fafc')
  ctx.fillStyle = bladeGrad
  ctx.beginPath()
  ctx.moveTo(radius - 1, -2.6)
  ctx.lineTo(radius + 20, -1.6)
  ctx.lineTo(radius + 27, 0)
  bladeGrad && ctx.lineTo(radius + 20, 1.6)
  ctx.lineTo(radius - 1, 2.6)
  ctx.closePath()
  ctx.fill()
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 1
  ctx.stroke()

  // 金铜古风剑格 + 朱砂剑穗
  ctx.fillStyle = '#d97706'
  ctx.fillRect(radius - 3, -5.5, 4, 11)
  ctx.strokeStyle = '#c82829'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(radius - 3, 2)
  ctx.quadraticCurveTo(radius - 8, 7, radius - 11, 10 + Math.sin(timeSec * 10) * 2)
  ctx.stroke()
  ctx.restore()

  // 剑客青墨身躯
  ctx.fillStyle = '#111827'
  ctx.beginPath()
  ctx.arc(0, bob * 0.5, radius * 0.78, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#f6f1e6'
  ctx.lineWidth = 1.6
  ctx.stroke()

  // 斗笠（竹编斗笠顶面 + 放射竹纹 + 朱砂帽顶结）
  ctx.save()
  ctx.translate(0, -3 + bob)
  const hatGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, radius * 1.15)
  hatGrad.addColorStop(0, '#d6c39a')
  hatGrad.addColorStop(0.65, '#a89060')
  hatGrad.addColorStop(1, '#453823')
  ctx.fillStyle = hatGrad
  ctx.beginPath()
  ctx.arc(0, 0, radius * 1.06, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 1.8
  ctx.stroke()

  // 斗笠放射竹篾纹理
  ctx.strokeStyle = 'rgba(24, 24, 27, 0.35)'
  ctx.lineWidth = 0.9
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(Math.cos(a) * radius * 0.98, Math.sin(a) * radius * 0.98)
    ctx.stroke()
  }

  // 斗笠朱砂顶结
  ctx.fillStyle = '#c82829'
  ctx.beginPath()
  ctx.arc(0, 0, 3.2, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()

  ctx.restore()
}

/**
 * 绘制精致水墨妖兽与镇山墨王 Boss
 */
function drawInkEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: InkEnemy,
  isLockedTarget: boolean,
  timeSec: number,
) {
  ctx.save()

  // 若为自动攻击当前锁定的妖兽，脚下绘制朱砂太极锁定环
  if (isLockedTarget) {
    ctx.save()
    ctx.translate(enemy.x, enemy.y)
    ctx.rotate(timeSec * 2.5)
    ctx.strokeStyle = 'rgba(200, 40, 41, 0.78)'
    ctx.lineWidth = 1.8
    ctx.setLineDash([6, 5])
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius + 9, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 浓墨重彩减速墨环
  if (enemy.slowTimerSec > 0) {
    ctx.save()
    ctx.translate(enemy.x, enemy.y)
    ctx.rotate(-timeSec * 3)
    ctx.strokeStyle = 'rgba(24, 24, 27, 0.65)'
    ctx.setLineDash([4, 3])
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  const isHit = enemy.hitFlashSec > 0
  const primary = isHit ? '#c82829' : '#18181b'

  ctx.translate(enemy.x, enemy.y)

  if (enemy.kind === 'kite') {
    // 纸鸢妖：沙燕风筝翼 + 波动长飘带 + 蓄力红环
    const flutter = Math.sin(timeSec * 10 + enemy.id) * 3
    if (enemy.actionTimerSec < 0.45) {
      ctx.strokeStyle = 'rgba(200, 40, 41, 0.65)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(0, 0, enemy.radius + 5, 0, Math.PI * 2)
      ctx.stroke()
    }

    // 飘逸双尾燕带
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(-4, enemy.radius * 0.5)
    ctx.quadraticCurveTo(-9 + flutter, enemy.radius * 1.2, -5 - flutter, enemy.radius * 1.7)
    ctx.moveTo(4, enemy.radius * 0.5)
    ctx.quadraticCurveTo(9 + flutter, enemy.radius * 1.2, 5 - flutter, enemy.radius * 1.7)
    ctx.stroke()

    // 沙燕翅翼主体
    ctx.fillStyle = isHit ? '#c82829' : '#27272a'
    ctx.beginPath()
    ctx.moveTo(0, -enemy.radius * 0.95)
    ctx.quadraticCurveTo(enemy.radius * 1.25, -enemy.radius * 0.25, enemy.radius * 1.05, enemy.radius * 0.35)
    ctx.lineTo(0, enemy.radius * 0.85)
    ctx.lineTo(-enemy.radius * 1.05, enemy.radius * 0.35)
    ctx.quadraticCurveTo(-enemy.radius * 1.25, -enemy.radius * 0.25, 0, -enemy.radius * 0.95)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // 中央妖瞳
    ctx.fillStyle = '#f6f1e6'
    ctx.beginPath()
    ctx.arc(0, -1, 4, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#c82829'
    ctx.beginPath()
    ctx.arc(0, -1, 2, 0, Math.PI * 2)
    ctx.fill()
  } else if (enemy.kind === 'golem') {
    // 重甲墨俑：层叠秦俑甲片 + 兽面肩甲 + 幽红双眸
    const s = enemy.radius * 1.72
    ctx.fillStyle = 'rgba(24, 24, 27, 0.18)'
    ctx.beginPath()
    ctx.ellipse(0, enemy.radius * 0.82, enemy.radius, enemy.radius * 0.45, 0, 0, Math.PI * 2)
    ctx.fill()

    // 厚重躯干甲胄
    ctx.fillStyle = primary
    ctx.beginPath()
    ctx.roundRect(-s / 2, -s / 2, s, s, 6)
    ctx.fill()

    // 金属镶边与鱼鳞甲纹
    ctx.strokeStyle = '#d4d4d8'
    ctx.lineWidth = 1.8
    ctx.strokeRect(-s / 2 + 3, -s / 2 + 3, s - 6, s - 6)
    ctx.strokeStyle = 'rgba(212, 212, 216, 0.4)'
    ctx.beginPath()
    ctx.moveTo(-s * 0.32, 2)
    ctx.lineTo(s * 0.32, 2)
    ctx.moveTo(-s * 0.32, 8)
    ctx.lineTo(s * 0.32, 8)
    ctx.stroke()

    // 铜俑双目
    ctx.fillStyle = '#ef4444'
    ctx.fillRect(-7, -7, 4, 3)
    ctx.fillRect(3, -7, 4, 3)
  } else if (enemy.kind === 'boss') {
    // 镇山墨王 Boss：旋转八卦符文阵 + 墨气羽翼 + 双龙角 + 朱砂「王」印
    const pulse = 1 + Math.sin(timeSec * 4) * 0.05
    ctx.save()
    ctx.rotate(timeSec * 0.8)
    ctx.strokeStyle = enemy.actionTimerSec < 0.6 ? 'rgba(200, 40, 41, 0.85)' : 'rgba(24, 24, 27, 0.42)'
    ctx.lineWidth = 2.2
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius + 13, 0, Math.PI * 2)
    ctx.stroke()
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(Math.cos(a) * (enemy.radius + 8), Math.sin(a) * (enemy.radius + 8))
      ctx.lineTo(Math.cos(a) * (enemy.radius + 17), Math.sin(a) * (enemy.radius + 17))
      ctx.stroke()
    }
    ctx.restore()

    // 双龙角剪影
    ctx.fillStyle = '#27272a'
    ctx.beginPath()
    ctx.moveTo(-14, -enemy.radius * 0.65)
    ctx.lineTo(-24, -enemy.radius * 1.28)
    ctx.lineTo(-5, -enemy.radius * 0.88)
    ctx.closePath()
    ctx.fill()
    ctx.beginPath()
    ctx.moveTo(14, -enemy.radius * 0.65)
    ctx.lineTo(24, -enemy.radius * 1.28)
    ctx.lineTo(5, -enemy.radius * 0.88)
    ctx.closePath()
    ctx.fill()

    // Boss 主躯体
    const bossGrad = ctx.createRadialGradient(-6, -6, 4, 0, 0, enemy.radius * pulse)
    bossGrad.addColorStop(0, isHit ? '#ef4444' : '#3f3f46')
    bossGrad.addColorStop(1, isHit ? '#991b1b' : '#09090b')
    ctx.fillStyle = bossGrad
    ctx.beginPath()
    ctx.arc(0, 0, enemy.radius * pulse, 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 2.5
    ctx.stroke()

    // 朱砂「王」印核心
    ctx.fillStyle = '#c82829'
    ctx.fillRect(-11, -11, 22, 22)
    ctx.strokeStyle = '#f6f1e6'
    ctx.lineWidth = 1.2
    ctx.strokeRect(-9, -9, 18, 18)
    ctx.fillStyle = '#f6f1e6'
    ctx.font = 'bold 14px serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('王', 0, 1)
  } else {
    // 墨竹精：竹节身躯 + 摇曳双竹叶 + 赤红独眼
    const sway = Math.sin(timeSec * 6 + enemy.id) * 2
    ctx.fillStyle = 'rgba(24, 24, 27, 0.16)'
    ctx.beginPath()
    ctx.ellipse(0, enemy.radius * 0.85, enemy.radius * 0.85, enemy.radius * 0.36, 0, 0, Math.PI * 2)
    ctx.fill()

    ctx.fillStyle = isHit ? '#c82829' : '#1c2618'
    ctx.beginPath()
    ctx.roundRect(-enemy.radius * 0.72, -enemy.radius * 0.92, enemy.radius * 1.44, enemy.radius * 1.84, 7)
    ctx.fill()
    ctx.strokeStyle = '#0f0f12'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // 竹节横纹
    ctx.strokeStyle = 'rgba(163, 230, 53, 0.35)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(-enemy.radius * 0.68, -2)
    ctx.lineTo(enemy.radius * 0.68, -2)
    ctx.moveTo(-enemy.radius * 0.68, 7)
    ctx.lineTo(enemy.radius * 0.68, 7)
    ctx.stroke()

    // 摇曳双竹叶冠
    ctx.fillStyle = '#4d7c0f'
    ctx.save()
    ctx.translate(0, -enemy.radius * 0.9)
    ctx.rotate(-0.55 + sway * 0.05)
    ctx.beginPath()
    ctx.ellipse(6, 0, 7, 2.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.rotate(1.1)
    ctx.beginPath()
    ctx.ellipse(6, 0, 7, 2.5, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 赤红独眼
    ctx.fillStyle = '#ef4444'
    ctx.beginPath()
    ctx.arc(0, -5, 3.2, 0, Math.PI * 2)
    ctx.fill()
  }

  // 非 Boss 敌人头顶精致朱砂血条
  if (enemy.kind !== 'boss' && enemy.hp < enemy.maxHp) {
    const bw = enemy.radius * 2.1
    const bx = -bw / 2
    const by = -enemy.radius - 12
    ctx.fillStyle = 'rgba(24, 24, 27, 0.3)'
    ctx.fillRect(bx, by, bw, 4)
    ctx.fillStyle = '#c82829'
    ctx.fillRect(bx, by, bw * Math.max(0, enemy.hp / enemy.maxHp), 4)
  }

  ctx.restore()
}

/**
 * 渲染整帧水墨画卷舞台
 */
export function renderInkArena(
  ctx: CanvasRenderingContext2D,
  engine: InkRoguelikeEngine,
  backdrop: HTMLCanvasElement | null,
  inkParticles: InkSplashParticle[],
  petals: AmbientPetal[],
  timeSec: number,
  isPlayerMoving: boolean,
  shakeMagnitude: number,
): void {
  ctx.save()
  ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT)

  // 微震屏偏移
  if (shakeMagnitude > 0.25) {
    ctx.translate((Math.random() - 0.5) * shakeMagnitude * 2, (Math.random() - 0.5) * shakeMagnitude * 2)
  }

  // 1. 宣纸山水底图
  if (backdrop) {
    ctx.drawImage(backdrop, 0, 0)
  } else {
    ctx.fillStyle = '#f2ead8'
    ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT)
  }

  // 2. 太湖石水墨障碍物
  for (const obs of engine.obstacles) {
    drawTaihuRock(ctx, obs, timeSec)
  }

  // 2.5 妖兽水墨召唤预警阵（波次增援即将现身）
  for (const portal of engine.spawnPortals) {
    const progress = 1 - portal.timerSec / portal.totalSec
    ctx.save()
    ctx.translate(portal.x, portal.y)
    ctx.rotate(timeSec * 4)
    ctx.globalAlpha = 0.3 + progress * 0.65
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 2
    ctx.setLineDash([6, 4])
    ctx.beginPath()
    ctx.arc(0, 0, 12 + progress * 14, 0, Math.PI * 2)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.strokeStyle = '#18181b'
    ctx.beginPath()
    ctx.arc(0, 0, 7 + progress * 6, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  // 2.8 绝技「墨莲破阵」全屏莲华绽放特效
  for (const ult of engine.lotusEffects) {
    const p = ult.lifeSec / ult.maxLifeSec
    const r = ult.maxRadius * (0.25 + p * 0.75)
    ctx.save()
    ctx.translate(ult.x, ult.y)
    ctx.globalAlpha = (1 - p) * 0.85
    // 外圈墨浪冲击
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 10 * (1 - p)
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.stroke()

    // 十二瓣盛开朱砂墨莲
    const petalsCount = 12
    for (let i = 0; i < petalsCount; i++) {
      ctx.save()
      ctx.rotate((i / petalsCount) * Math.PI * 2 + p * 0.7)
      ctx.fillStyle = i % 2 === 0 ? 'rgba(200, 40, 41, 0.35)' : 'rgba(24, 24, 27, 0.3)'
      ctx.strokeStyle = '#c82829'
      ctx.lineWidth = 1.6
      ctx.beginPath()
      ctx.moveTo(0, 0)
      ctx.quadraticCurveTo(r * 0.45, -r * 0.22, r * 0.92, 0)
      ctx.quadraticCurveTo(r * 0.45, r * 0.22, 0, 0)
      ctx.fill()
      ctx.stroke()
      ctx.restore()
    }
    ctx.restore()
  }

  // 3. 挥砍 / 八方墨阵环形震击弧光
  for (const sl of engine.slashEffects) {
    const progress = sl.lifeSec / sl.maxLifeSec
    const alpha = 1 - progress
    ctx.save()
    ctx.globalAlpha = alpha * 0.85
    if (sl.isRing) {
      const ringR = sl.radius * (0.45 + progress * 0.55)
      ctx.strokeStyle = '#18181b'
      ctx.lineWidth = 14 * (1 - progress * 0.6)
      ctx.beginPath()
      ctx.arc(sl.x, sl.y, ringR, 0, Math.PI * 2)
      ctx.stroke()

      ctx.strokeStyle = '#c82829'
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.arc(sl.x, sl.y, ringR * 0.86, 0, Math.PI * 2)
      ctx.stroke()
    } else {
      ctx.strokeStyle = '#18181b'
      ctx.lineWidth = 16 * (1 - progress * 0.55)
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.arc(sl.x, sl.y, sl.radius * 0.86, sl.angle - sl.arcRad * 0.5, sl.angle + sl.arcRad * 0.5)
      ctx.stroke()

      ctx.strokeStyle = '#f8fafc'
      ctx.lineWidth = 4 * (1 - progress * 0.5)
      ctx.beginPath()
      ctx.arc(sl.x, sl.y, sl.radius * 0.92, sl.angle - sl.arcRad * 0.42, sl.angle + sl.arcRad * 0.42)
      ctx.stroke()

      ctx.strokeStyle = '#c82829'
      ctx.lineWidth = 2.6
      ctx.beginPath()
      ctx.arc(sl.x, sl.y, sl.radius, sl.angle - sl.arcRad * 0.48, sl.angle + sl.arcRad * 0.48)
      ctx.stroke()
    }
    ctx.restore()
  }

  // 3.5 泼墨长枪直线贯穿光束
  for (const beam of engine.spearBeams) {
    const p = beam.lifeSec / beam.maxLifeSec
    ctx.save()
    ctx.translate(beam.x, beam.y)
    ctx.rotate(beam.angle)
    ctx.globalAlpha = (1 - p) * 0.9
    const beamGrad = ctx.createLinearGradient(0, 0, beam.length, 0)
    beamGrad.addColorStop(0, '#18181b')
    beamGrad.addColorStop(0.65, '#3f3f46')
    beamGrad.addColorStop(1, 'rgba(200, 40, 41, 0.1)')
    ctx.fillStyle = beamGrad
    ctx.beginPath()
    ctx.moveTo(14, -beam.width * 0.28)
    ctx.lineTo(beam.length, -beam.width * 0.06)
    ctx.lineTo(beam.length + 18, 0)
    ctx.lineTo(beam.length, beam.width * 0.06)
    ctx.lineTo(14, beam.width * 0.28)
    ctx.closePath()
    ctx.fill()

    // 枪尖朱砂锋芒
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(16, 0)
    ctx.lineTo(beam.length + 14, 0)
    ctx.stroke()
    ctx.restore()
  }

  // 3.8 落雷墨柱天降雷霆
  for (const th of engine.thunderEffects) {
    const p = th.lifeSec / th.maxLifeSec
    ctx.save()
    ctx.globalAlpha = 1 - p
    // 地面墨雷震荡圈
    ctx.fillStyle = 'rgba(24, 24, 27, 0.16)'
    ctx.beginPath()
    ctx.arc(th.x, th.y, th.radius * (0.6 + p * 0.4), 0, Math.PI * 2)
    ctx.fill()
    ctx.strokeStyle = '#c82829'
    ctx.lineWidth = 2.5
    ctx.stroke()

    // 从天而降的锯齿水墨雷柱
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 8 * (1 - p * 0.6)
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.moveTo(th.x - 10, 0)
    ctx.lineTo(th.x + 12, th.y * 0.35)
    ctx.lineTo(th.x - 14, th.y * 0.68)
    ctx.lineTo(th.x, th.y)
    ctx.stroke()

    ctx.strokeStyle = '#ef4444'
    ctx.lineWidth = 2.5
    ctx.stroke()
    ctx.restore()
  }

  // 4. 墨影冲刺残影
  for (const aft of engine.afterimages) {
    const ratio = 1 - aft.lifeSec / aft.maxLifeSec
    drawInkSwordsman(
      ctx,
      aft.x,
      aft.y,
      engine.player.radius,
      aft.aimAngle,
      0,
      timeSec,
      true,
      ratio * 0.35,
    )
  }

  // 5. 墨迹飞溅粒子
  for (const pt of inkParticles) {
    ctx.save()
    ctx.globalAlpha = (1 - pt.life / pt.maxLife) * 0.8
    ctx.fillStyle = pt.color
    ctx.beginPath()
    ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // 6. 投射物（墨色剑意飞剑 / 八方螺旋剑轮 vs 妖兽朱砂弹）
  for (const proj of engine.projectiles) {
    ctx.save()
    const angle = proj.variant === 'chakram' ? proj.spinAngle : Math.atan2(proj.vy, proj.vx)
    ctx.translate(proj.x, proj.y)
    ctx.rotate(angle)
    if (proj.fromPlayer && proj.variant === 'chakram') {
      // 旋转四刃水墨剑轮
      ctx.fillStyle = '#18181b'
      for (let b = 0; b < 4; b++) {
        ctx.rotate(Math.PI / 2)
        ctx.beginPath()
        ctx.moveTo(2, -2)
        ctx.quadraticCurveTo(11, -6, 13, 2)
        ctx.lineTo(3, 3)
        ctx.closePath()
        ctx.fill()
      }
      ctx.fillStyle = '#c82829'
      ctx.beginPath()
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2)
      ctx.fill()
    } else if (proj.fromPlayer) {
      // 淡墨流光尾迹
      const tailGrad = ctx.createLinearGradient(-26, 0, 12, 0)
      tailGrad.addColorStop(0, 'rgba(24, 24, 27, 0)')
      tailGrad.addColorStop(1, 'rgba(24, 24, 27, 0.5)')
      ctx.strokeStyle = tailGrad
      ctx.lineWidth = 3.2
      ctx.beginPath()
      ctx.moveTo(-26, 0)
      ctx.lineTo(4, 0)
      ctx.stroke()

      // 精致飞剑形态
      ctx.fillStyle = '#09090b'
      ctx.beginPath()
      ctx.moveTo(15, 0)
      ctx.lineTo(-4, -4.5)
      ctx.lineTo(-1, 0)
      ctx.lineTo(-4, 4.5)
      ctx.closePath()
      ctx.fill()

      // 剑脊银芒与朱砂剑柄点
      ctx.fillStyle = '#f8fafc'
      ctx.fillRect(-1, -0.8, 10, 1.6)
      ctx.fillStyle = '#c82829'
      ctx.fillRect(-6, -2.5, 2.5, 5)
    } else {
      // 妖兽朱砂毒弹（外黑晕 + 内炽红）
      ctx.fillStyle = 'rgba(24, 24, 27, 0.32)'
      ctx.beginPath()
      ctx.arc(0, 0, proj.radius + 3, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = '#c82829'
      ctx.beginPath()
      ctx.arc(0, 0, proj.radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fef2f2'
      ctx.beginPath()
      ctx.arc(-1.5, -1.5, proj.radius * 0.35, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.restore()
  }

  // 7. 妖兽（按 y 排序实现自然遮挡层次感）
  const sortedEnemies = [...engine.enemies].sort((a, b) => a.y - b.y)
  for (const enemy of sortedEnemies) {
    drawInkEnemy(ctx, enemy, engine.lockedTargetId === enemy.id, timeSec)
  }

  // 8. 斗笠水墨剑客与「御剑护体」环绕灵剑
  if (engine.stats.orbitSwordCount > 0) {
    const count = engine.stats.orbitSwordCount
    for (let i = 0; i < count; i++) {
      const a = engine.player.orbitAngle + (Math.PI * 2 * i) / count
      const sx = engine.player.x + Math.cos(a) * 48
      const sy = engine.player.y + Math.sin(a) * 48
      ctx.save()
      ctx.translate(sx, sy)
      ctx.rotate(a + Math.PI / 2)
      ctx.fillStyle = '#18181b'
      ctx.beginPath()
      ctx.moveTo(11, 0)
      ctx.lineTo(-5, -3.5)
      ctx.lineTo(-2, 0)
      ctx.lineTo(-5, 3.5)
      ctx.closePath()
      ctx.fill()
      ctx.fillStyle = '#c82829'
      ctx.fillRect(-6, -2, 2.5, 4)
      ctx.restore()
    }
  }

  drawInkSwordsman(
    ctx,
    engine.player.x,
    engine.player.y,
    engine.player.radius,
    engine.player.aimAngle,
    engine.player.invulnTimerSec,
    timeSec,
    isPlayerMoving,
  )

  // 9. 随风飘落竹叶与墨梅花瓣（前景氛围层）
  for (const leaf of petals) {
    ctx.save()
    ctx.translate(leaf.x, leaf.y)
    ctx.rotate(leaf.rot)
    ctx.globalAlpha = 0.55
    ctx.fillStyle = leaf.isPlum ? '#c82829' : '#3f6212'
    ctx.beginPath()
    ctx.ellipse(0, 0, leaf.size, leaf.size * (leaf.isPlum ? 0.65 : 0.35), 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  // 10. 朱砂暴击与墨黑伤害飘字
  for (const pop of engine.popups) {
    const alpha = 1 - pop.lifeSec / pop.maxLifeSec
    ctx.save()
    ctx.globalAlpha = alpha
    ctx.fillStyle = pop.isCrit ? '#c82829' : '#18181b'
    ctx.font = pop.isCrit ? 'bold 19px serif' : 'bold 13px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText(pop.isCrit ? `${pop.amount}!` : String(pop.amount), pop.x, pop.y)
    ctx.restore()
  }

  ctx.restore()
}
