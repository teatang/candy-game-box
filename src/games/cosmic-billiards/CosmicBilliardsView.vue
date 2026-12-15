/**
 * 《星际物理桌球》游戏视图容器组件（CosmicBilliardsView）
 * 集成 2D 刚体物理引擎、实时射线碰撞折射预测线、拖拽蓄力球杆、力度/角度微调控制、
 * 撞击火星粒子与进袋吸入动画，支持单人限时清台与双人同屏本地 8 球对战。
 */
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Flame, RotateCcw, RotateCw, Sparkles, Timer, Trophy, Users, Zap } from 'lucide-vue-next'
import GameShell from '@/components/GameShell.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Slider } from '@/components/ui/slider'
import { soundEngine } from '@/core/audio'
import { storage } from '@/core/storage'
import { BilliardsEngine, predictAimTrajectory } from './engine'
import { cosmicBilliardsMeta } from './meta'
import {
  BALL_RADIUS,
  type BilliardsMode,
  PLAYFIELD_BOTTOM,
  PLAYFIELD_LEFT,
  PLAYFIELD_RIGHT,
  PLAYFIELD_TOP,
  TABLE_HEIGHT,
  TABLE_POCKETS,
  TABLE_WIDTH,
  type TurnPhase,
} from './types'

interface SparkParticle {
  x: number
  y: number
  vx: number
  vy: number
  color: string
  life: number
  maxLife: number
  size: number
}

interface SinkAnimation {
  x: number
  y: number
  pocketX: number
  pocketY: number
  color: string
  progress: number
}

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const engine = new BilliardsEngine('solo')

const paused = ref(false)
const mode = ref<BilliardsMode>('solo')
const phase = ref<TurnPhase>(engine.phase)
const scoreP1 = ref(0)
const scoreP2 = ref(0)
const highScore = ref(storage.getHighScore(cosmicBilliardsMeta.highScoreKey))
const isNewRecord = ref(false)
const currentPlayer = ref<0 | 1>(0)
const playerGroups = ref<['solid' | 'stripe' | null, 'solid' | 'stripe' | null]>([null, null])
const soloTimeLeft = ref(engine.soloTimeLeftSec)
const remainingBalls = ref(engine.getRemainingColorBallsCount())
const streak = ref(0)
const winner = ref<0 | 1 | -1 | null>(null)
const endReason = ref<typeof engine.endReason>(null)
const noticeText = ref('')

// 瞄准与蓄力状态
const aimAngle = ref(0)
const shotPower = ref(65) // 10 ~ 100
const isDraggingCue = ref(false)
const pointerPos = ref<{ x: number; y: number } | null>(null)

let rafId: number | null = null
let lastTimeMs = 0
let sparks: SparkParticle[] = []
let sinkAnims: SinkAnimation[] = []

const angleDegrees = computed(() => {
  const deg = ((aimAngle.value * 180) / Math.PI) % 360
  return Math.round((deg < 0 ? deg + 360 : deg) * 10) / 10
})

/** 同步引擎数据到视图 HUD */
function syncHud() {
  phase.value = engine.phase
  scoreP1.value = engine.playerScores[0]
  scoreP2.value = engine.playerScores[1]
  currentPlayer.value = engine.currentPlayer
  playerGroups.value = [...engine.playerGroups]
  soloTimeLeft.value = Math.ceil(engine.soloTimeLeftSec)
  remainingBalls.value = engine.getRemainingColorBallsCount()
  streak.value = engine.streak
  winner.value = engine.winner
  endReason.value = engine.endReason

  if (engine.mode === 'solo' && engine.playerScores[0] > highScore.value) {
    const res = storage.updateHighScore(cosmicBilliardsMeta.highScoreKey, engine.playerScores[0])
    highScore.value = res.highScore
    if (res.isNewRecord) isNewRecord.value = true
  }
}

function switchMode(nextMode: BilliardsMode) {
  soundEngine.play('click')
  mode.value = nextMode
  handleRestart()
}

function handleRestart() {
  engine.reset(mode.value)
  sparks = []
  sinkAnims = []
  paused.value = false
  isNewRecord.value = false
  noticeText.value = ''
  aimAngle.value = 0
  shotPower.value = 65
  syncHud()
}

function handleTogglePause() {
  if (engine.phase === 'finished') return
  paused.value = !paused.value
}

function adjustAngleDeg(deltaDeg: number) {
  if (paused.value || engine.phase !== 'aiming') return
  aimAngle.value += (deltaDeg * Math.PI) / 180
}

/** 触发击球并生成击球火星 */
function executeShot() {
  if (paused.value || engine.phase !== 'aiming') return
  const cue = engine.getCueBall()
  const powerNorm = Math.max(0.08, Math.min(1, shotPower.value / 100))
  if (engine.shoot(aimAngle.value, powerNorm)) {
    soundEngine.play('hit', 0.4 + powerNorm * 0.8)
    spawnSparks(cue.x, cue.y, '#00f0ff', Math.round(6 + powerNorm * 10))
    noticeText.value = ''
    syncHud()
  }
}

function spawnSparks(x: number, y: number, color: string, count: number) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = 1.4 + Math.random() * 4.2
    sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      color,
      life: 0,
      maxLife: 18 + Math.random() * 14,
      size: 2 + Math.random() * 2.5,
    })
  }
}

/** 将客户端指针坐标换算到 900×460 逻辑球台坐标系 */
function toTableCoords(e: PointerEvent): { x: number; y: number } | null {
  const canvas = canvasRef.value
  if (!canvas) return null
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return null
  return {
    x: ((e.clientX - rect.left) / rect.width) * TABLE_WIDTH,
    y: ((e.clientY - rect.top) / rect.height) * TABLE_HEIGHT,
  }
}

function onPointerDown(e: PointerEvent) {
  if (paused.value) return
  const pos = toTableCoords(e)
  if (!pos) return
  pointerPos.value = pos

  if (engine.phase === 'ballInHand') {
    if (engine.placeCueBall(pos.x, pos.y)) {
      soundEngine.play('click')
      noticeText.value = ''
      syncHud()
    }
    return
  }

  if (engine.phase === 'aiming') {
    isDraggingCue.value = true
    ;(e.currentTarget as HTMLCanvasElement).setPointerCapture(e.pointerId)
    updateAimFromPointer(pos)
  }
}

function onPointerMove(e: PointerEvent) {
  const pos = toTableCoords(e)
  if (!pos) return
  pointerPos.value = pos
  if (isDraggingCue.value && engine.phase === 'aiming') {
    updateAimFromPointer(pos)
  }
}

function onPointerUp(e: PointerEvent) {
  if (!isDraggingCue.value) return
  isDraggingCue.value = false
  if ((e.currentTarget as HTMLCanvasElement).hasPointerCapture(e.pointerId)) {
    ;(e.currentTarget as HTMLCanvasElement).releasePointerCapture(e.pointerId)
  }
  if (engine.phase === 'aiming' && shotPower.value >= 10) {
    executeShot()
  }
}

/** 根据指针与母球相对位置更新瞄准角度及蓄力进度 */
function updateAimFromPointer(pos: { x: number; y: number }) {
  const cue = engine.getCueBall()
  const dx = pos.x - cue.x
  const dy = pos.y - cue.y
  const dist = Math.hypot(dx, dy)
  if (dist > 4) {
    // 指向指针方向瞄准，指针拉远对应更大击球力度（最高 220px 对应 100% 力度）
    aimAngle.value = Math.atan2(dy, dx)
    const pct = Math.min(100, Math.max(12, Math.round((dist / 220) * 100)))
    shotPower.value = pct
  }
}

/** 绘制星际物理桌球主画布 */
function renderTable(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT)

  // 1. 外框木质/赛博金属边框
  const railGrad = ctx.createLinearGradient(0, 0, TABLE_WIDTH, TABLE_HEIGHT)
  railGrad.addColorStop(0, '#18142c')
  railGrad.addColorStop(0.5, '#251a45')
  railGrad.addColorStop(1, '#13162b')
  ctx.fillStyle = railGrad
  ctx.fillRect(0, 0, TABLE_WIDTH, TABLE_HEIGHT)

  // 2. 深空星云球台呢绒底色
  const feltGrad = ctx.createRadialGradient(
    TABLE_WIDTH / 2,
    TABLE_HEIGHT / 2,
    30,
    TABLE_WIDTH / 2,
    TABLE_HEIGHT / 2,
    TABLE_WIDTH * 0.65,
  )
  feltGrad.addColorStop(0, '#0f3458')
  feltGrad.addColorStop(0.6, '#0a2240')
  feltGrad.addColorStop(1, '#061329')
  ctx.fillStyle = feltGrad
  ctx.fillRect(
    PLAYFIELD_LEFT,
    PLAYFIELD_TOP,
    PLAYFIELD_RIGHT - PLAYFIELD_LEFT,
    PLAYFIELD_BOTTOM - PLAYFIELD_TOP,
  )

  // 台面星尘纹理与开球线
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)'
  for (let i = 0; i < 36; i++) {
    const sx = PLAYFIELD_LEFT + ((i * 137) % (PLAYFIELD_RIGHT - PLAYFIELD_LEFT))
    const sy = PLAYFIELD_TOP + ((i * 89) % (PLAYFIELD_BOTTOM - PLAYFIELD_TOP))
    ctx.fillRect(sx, sy, 1.4, 1.4)
  }

  // 开球区竖线（Head String）
  const headX = PLAYFIELD_LEFT + (PLAYFIELD_RIGHT - PLAYFIELD_LEFT) * 0.25
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.16)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(headX, PLAYFIELD_TOP)
  ctx.lineTo(headX, PLAYFIELD_BOTTOM)
  ctx.stroke()

  // 内框霓虹库边线
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.45)'
  ctx.lineWidth = 2
  ctx.strokeRect(
    PLAYFIELD_LEFT,
    PLAYFIELD_TOP,
    PLAYFIELD_RIGHT - PLAYFIELD_LEFT,
    PLAYFIELD_BOTTOM - PLAYFIELD_TOP,
  )

  // 3. 六个发光黑洞袋口
  for (const p of TABLE_POCKETS) {
    const pGrad = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.radius + 4)
    pGrad.addColorStop(0, '#000000')
    pGrad.addColorStop(0.75, '#070712')
    pGrad.addColorStop(1, 'rgba(255, 62, 157, 0.35)')
    ctx.fillStyle = pGrad
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
    ctx.fill()
  }

  // 4. 瞄准延长线、目标球碰撞预测折射虚线与球杆
  const cue = engine.getCueBall()
  if (engine.phase === 'aiming' && cue.active) {
    const pred = predictAimTrajectory(cue, aimAngle.value, engine.balls)

    ctx.save()
    ctx.setLineDash([7, 6])
    ctx.lineWidth = 1.8
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.78)'
    ctx.beginPath()
    ctx.moveTo(cue.x, cue.y)
    ctx.lineTo(pred.hitX, pred.hitY)
    ctx.stroke()

    // 碰撞落点幽灵圆圈
    ctx.setLineDash([])
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
    ctx.lineWidth = 1.2
    ctx.beginPath()
    ctx.arc(pred.hitX, pred.hitY, BALL_RADIUS, 0, Math.PI * 2)
    ctx.stroke()

    // 目标球预测弹射路线（金色虚线）
    if (pred.targetBall) {
      ctx.setLineDash([5, 5])
      ctx.strokeStyle = 'rgba(255, 230, 0, 0.85)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(pred.targetBall.x, pred.targetBall.y)
      ctx.lineTo(
        pred.targetBall.x + pred.targetBall.dirX * 115,
        pred.targetBall.y + pred.targetBall.dirY * 115,
      )
      ctx.stroke()
    }

    // 母球折射 / 反射预测线（洋红虚线）
    if (pred.cueDeflectDir) {
      ctx.setLineDash([4, 5])
      ctx.strokeStyle = 'rgba(255, 62, 157, 0.72)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(pred.hitX, pred.hitY)
      ctx.lineTo(
        pred.hitX + pred.cueDeflectDir.dirX * 80,
        pred.hitY + pred.cueDeflectDir.dirY * 80,
      )
      ctx.stroke()
    }
    ctx.restore()

    // 球杆渲染（随蓄力力度向后拉开）
    const pullback = 18 + (shotPower.value / 100) * 44
    const stickLen = 170
    const backX = -Math.cos(aimAngle.value)
    const backY = -Math.sin(aimAngle.value)
    const x1 = cue.x + backX * pullback
    const y1 = cue.y + backY * pullback
    const x2 = cue.x + backX * (pullback + stickLen)
    const y2 = cue.y + backY * (pullback + stickLen)

    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineWidth = 5.5
    const stickGrad = ctx.createLinearGradient(x1, y1, x2, y2)
    stickGrad.addColorStop(0, '#00f0ff')
    stickGrad.addColorStop(0.12, '#f8fafc')
    stickGrad.addColorStop(0.45, '#ff3e9d')
    stickGrad.addColorStop(1, '#3b0764')
    ctx.strokeStyle = stickGrad
    ctx.beginPath()
    ctx.moveTo(x1, y1)
    ctx.lineTo(x2, y2)
    ctx.stroke()
    ctx.restore()
  }

  // 5. 犯规摆球预览虚影
  if (engine.phase === 'ballInHand' && pointerPos.value) {
    const px = Math.min(PLAYFIELD_RIGHT - BALL_RADIUS - 1, Math.max(PLAYFIELD_LEFT + BALL_RADIUS + 1, pointerPos.value.x))
    const py = Math.min(PLAYFIELD_BOTTOM - BALL_RADIUS - 1, Math.max(PLAYFIELD_TOP + BALL_RADIUS + 1, pointerPos.value.y))
    ctx.save()
    ctx.globalAlpha = 0.65
    ctx.fillStyle = '#f8fafc'
    ctx.strokeStyle = '#00f0ff'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(px, py, BALL_RADIUS, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.restore()
  }

  // 6. 进袋吸入动画
  const aliveSinks: SinkAnimation[] = []
  for (const s of sinkAnims) {
    s.progress += 0.08
    if (s.progress < 1) {
      aliveSinks.push(s)
      const cx = s.x + (s.pocketX - s.x) * s.progress
      const cy = s.y + (s.pocketY - s.y) * s.progress
      const r = BALL_RADIUS * (1 - s.progress * 0.8)
      ctx.save()
      ctx.globalAlpha = 1 - s.progress
      ctx.fillStyle = s.color
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  sinkAnims = aliveSinks

  // 7. 台面活跃球体渲染（阴影 + 球体 + 花色条纹 + 高光 + 号码）
  for (const ball of engine.balls) {
    if (!ball.active) continue

    // 滚动地面投影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)'
    ctx.beginPath()
    ctx.arc(ball.x + 2.5, ball.y + 3.5, BALL_RADIUS, 0, Math.PI * 2)
    ctx.fill()

    // 球体底色
    ctx.save()
    ctx.shadowBlur = ball.id === 0 ? 12 : 8
    ctx.shadowColor = ball.id === 0 ? 'rgba(248, 250, 252, 0.55)' : ball.color
    ctx.fillStyle = ball.group === 'stripe' ? '#f8fafc' : ball.color
    ctx.beginPath()
    ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    // 花色球（9~15 号）中间彩色色带
    if (ball.group === 'stripe') {
      ctx.save()
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, BALL_RADIUS, 0, Math.PI * 2)
      ctx.clip()
      ctx.fillStyle = ball.color
      ctx.fillRect(ball.x - BALL_RADIUS, ball.y - BALL_RADIUS * 0.52, BALL_RADIUS * 2, BALL_RADIUS * 1.04)
      ctx.restore()
    }

    // 彩球号码白圈与数字
    if (ball.id !== 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
      ctx.beginPath()
      ctx.arc(ball.x, ball.y, 5.2, 0, Math.PI * 2)
      ctx.fill()

      ctx.fillStyle = '#0f172a'
      ctx.font = 'bold 7.5px monospace'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(String(ball.id), ball.x, ball.y + 0.5)
    }

    // 左上方镜面高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)'
    ctx.beginPath()
    ctx.arc(ball.x - BALL_RADIUS * 0.35, ball.y - BALL_RADIUS * 0.35, 3, 0, Math.PI * 2)
    ctx.fill()
  }

  // 8. 击球碰撞火星粒子
  const aliveSparks: SparkParticle[] = []
  for (const sp of sparks) {
    sp.x += sp.vx
    sp.y += sp.vy
    sp.vx *= 0.94
    sp.vy *= 0.94
    sp.life += 1
    if (sp.life < sp.maxLife) {
      aliveSparks.push(sp)
      ctx.save()
      ctx.globalAlpha = 1 - sp.life / sp.maxLife
      ctx.fillStyle = sp.color
      ctx.shadowBlur = 8
      ctx.shadowColor = sp.color
      ctx.beginPath()
      ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
  }
  sparks = aliveSparks
}

const endMessage = computed(() => {
  if (mode.value === 'solo') {
    if (winner.value === 0) return t('billiards.winSolo')
    if (endReason.value === 'timeout') return t('billiards.loseTimeout')
    if (endReason.value === 'eight_with_foul') return t('billiards.loseEightFoul')
    return t('billiards.loseEarlyEight')
  }
  const winPlayer = winner.value === 0 ? t('billiards.player1') : t('billiards.player2')
  return t('billiards.winVersus', { player: winPlayer })
})

onMounted(() => {
  syncHud()
  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  lastTimeMs = performance.now()
  const loop = (now: number) => {
    const dtSec = (now - lastTimeMs) / 1000
    lastTimeMs = now

    if (!paused.value && !engine.isFinished()) {
      const events = engine.step(dtSec)

      for (const c of events.collisions) {
        soundEngine.play('hit', c.intensity)
        spawnSparks(c.x, c.y, '#ffe600', 7)
      }

      for (const p of events.pocketed) {
        soundEngine.play('pocket')
        sinkAnims.push({
          x: p.ball.x,
          y: p.ball.y,
          pocketX: p.pocketX,
          pocketY: p.pocketY,
          color: p.ball.color,
          progress: 0,
        })
      }

      if (events.notice === 'combo_streak') {
        noticeText.value = t('billiards.comboStreak', { n: engine.streak })
      } else if (events.notice === 'foul_wrong_ball') {
        noticeText.value = t('billiards.foulWrongBall')
      } else if (events.notice === 'group_assigned') {
        noticeText.value = t('billiards.groupAssigned')
      }

      if (engine.isFinished()) {
        if (engine.mode === 'solo' && engine.winner === -1) {
          soundEngine.play('gameOver')
        } else {
          soundEngine.play('victory')
        }
      }

      if (events.turnSettled || events.pocketed.length > 0 || engine.mode === 'solo' || engine.isFinished()) {
        syncHud()
      }
    }

    renderTable(ctx)
    rafId = requestAnimationFrame(loop)
  }

  rafId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
})
</script>

<template>
  <GameShell
    :meta="cosmicBilliardsMeta"
    :paused="paused"
    @toggle-pause="handleTogglePause"
    @restart="handleRestart"
  >
    <div class="flex w-full max-w-5xl flex-col gap-4">
      <!-- 顶部模式切换与赛况 HUD -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/85 px-4 py-3 backdrop-blur-xl">
        <div class="flex items-center gap-2">
          <Button
            :variant="mode === 'solo' ? 'default' : 'outline'"
            size="sm"
            @click="switchMode('solo')"
          >
            <Timer class="size-4" />
            <span>{{ t('billiards.modeSolo') }}</span>
          </Button>
          <Button
            :variant="mode === 'versus' ? 'default' : 'outline'"
            size="sm"
            @click="switchMode('versus')"
          >
            <Users class="size-4" />
            <span>{{ t('billiards.modeVersus') }}</span>
          </Button>
        </div>

        <!-- 单人战况 -->
        <div v-if="mode === 'solo'" class="flex flex-wrap items-center gap-4 text-sm">
          <div class="flex items-center gap-1.5">
            <span class="text-muted-foreground">{{ t('billiards.score') }}:</span>
            <span class="font-mono text-base font-extrabold text-primary">{{ scoreP1 }}</span>
          </div>
          <div class="flex items-center gap-1.5">
            <Trophy class="size-4 text-[var(--candy-yellow)]" />
            <span class="font-mono font-bold">{{ highScore }}</span>
          </div>
          <Badge :variant="soloTimeLeft <= 20 ? 'destructive' : 'secondary'" class="font-mono">
            {{ t('billiards.timeLeft') }}: {{ soloTimeLeft }}s
          </Badge>
          <Badge variant="outline" class="font-mono">
            {{ t('billiards.remainingBalls') }}: {{ remainingBalls }}
          </Badge>
        </div>

        <!-- 双人对战战况 -->
        <div v-else class="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <div
            class="flex items-center gap-2 rounded-xl border px-3 py-1.5 transition-all"
            :class="currentPlayer === 0 ? 'border-[var(--candy-pink)] bg-primary/15 shadow-sm' : 'border-border/60 opacity-75'"
          >
            <span class="font-bold">{{ t('billiards.player1') }}</span>
            <Badge variant="secondary">
              {{ playerGroups[0] ? t(`billiards.${playerGroups[0]}`) : t('billiards.unassigned') }}
            </Badge>
          </div>
          <span class="font-bold text-muted-foreground">VS</span>
          <div
            class="flex items-center gap-2 rounded-xl border px-3 py-1.5 transition-all"
            :class="currentPlayer === 1 ? 'border-[var(--candy-cyan)] bg-secondary/40 shadow-sm' : 'border-border/60 opacity-75'"
          >
            <span class="font-bold">{{ t('billiards.player2') }}</span>
            <Badge variant="secondary">
              {{ playerGroups[1] ? t(`billiards.${playerGroups[1]}`) : t('billiards.unassigned') }}
            </Badge>
          </div>
        </div>
      </div>

      <!-- 提示条（犯规摆球 / 连杆进袋） -->
      <div v-if="phase === 'ballInHand' || noticeText" class="flex justify-center">
        <Badge
          :variant="phase === 'ballInHand' ? 'destructive' : 'default'"
          class="gap-1.5 px-4 py-1 text-xs shadow-md"
        >
          <Flame class="size-3.5" />
          <span>{{ phase === 'ballInHand' ? t('billiards.placeCueBallHint') : noticeText }}</span>
        </Badge>
      </div>

      <!-- 球台主画布 -->
      <div class="relative overflow-hidden rounded-2xl border-2 border-[var(--candy-cyan)]/40 bg-[#061329] shadow-2xl neon-glow-cyan">
        <canvas
          ref="canvasRef"
          :width="TABLE_WIDTH"
          :height="TABLE_HEIGHT"
          class="block w-full touch-none select-none cursor-crosshair"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
        />

        <!-- 胜负结算遮罩 -->
        <div
          v-if="phase === 'finished'"
          class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center backdrop-blur-sm"
        >
          <h2 class="text-2xl font-black tracking-tight text-white sm:text-3xl">{{ endMessage }}</h2>
          <p v-if="mode === 'solo'" class="font-mono text-3xl font-extrabold text-[var(--candy-cyan)]">
            {{ scoreP1 }}
          </p>
          <Badge v-if="isNewRecord" class="gap-1 bg-[var(--candy-pink)] text-white">
            <Sparkles class="size-3.5" />
            {{ t('billiards.newRecord') }}
          </Badge>
          <Button class="mt-2" @click="handleRestart">
            {{ t('billiards.playAgain') }}
          </Button>
        </div>
      </div>

      <!-- 底部力度条与微调角度控制栏 -->
      <Card class="flex flex-col gap-4 border-border/80 bg-card/85 p-4 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between">
        <div class="flex flex-1 items-center gap-3">
          <span class="shrink-0 text-xs font-semibold text-muted-foreground">{{ t('billiards.power') }}</span>
          <Slider
            :model-value="shotPower"
            :min="10"
            :max="100"
            :step="1"
            :disabled="phase !== 'aiming'"
            class="max-w-xs"
            @update:model-value="shotPower = $event"
          />
          <span class="w-10 font-mono text-xs font-bold text-primary">{{ shotPower }}%</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <span class="text-xs font-semibold text-muted-foreground">{{ t('billiards.angle') }}:</span>
          <Button variant="outline" size="sm" :disabled="phase !== 'aiming'" @click="adjustAngleDeg(-2)">
            <RotateCcw class="size-3.5" /> 2°
          </Button>
          <Button variant="outline" size="sm" :disabled="phase !== 'aiming'" @click="adjustAngleDeg(-0.3)">
            -0.3°
          </Button>
          <span class="w-14 text-center font-mono text-xs">{{ angleDegrees }}°</span>
          <Button variant="outline" size="sm" :disabled="phase !== 'aiming'" @click="adjustAngleDeg(0.3)">
            +0.3°
          </Button>
          <Button variant="outline" size="sm" :disabled="phase !== 'aiming'" @click="adjustAngleDeg(2)">
            <RotateCw class="size-3.5" /> 2°
          </Button>

          <Button size="sm" :disabled="phase !== 'aiming'" class="ml-1 gap-1.5" @click="executeShot">
            <Zap class="size-3.5" />
            <span>{{ t('billiards.strike') }}</span>
          </Button>
        </div>
      </Card>
    </div>
  </GameShell>
</template>
