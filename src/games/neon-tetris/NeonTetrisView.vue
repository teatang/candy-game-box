/**
 * 《霓虹俄罗斯方块》游戏视图容器组件（NeonTetrisView）
 * 将纯 TypeScript TetrisEngine 与 Canvas 2D 霓虹渲染、粒子爆炸系统、微震屏反馈、
 * 键盘/触屏输入及 GameShell 通用顶栏集成。
 */
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowDown, ArrowLeft, ArrowRight, RotateCcw, RotateCw, Sparkles, Trophy } from 'lucide-vue-next'
import GameShell from '@/components/GameShell.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { soundEngine } from '@/core/audio'
import { storage } from '@/core/storage'
import { TetrisEngine } from './engine'
import { neonTetrisMeta } from './meta'
import { getOccupiedCells, TETROMINO_SHAPES } from './srs'
import {
  BOARD_COLS,
  BUFFER_ROWS,
  TETROMINO_COLORS,
  type TetrisStepEvents,
  type TetrominoType,
  VISIBLE_ROWS,
} from './types'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  life: number
  maxLife: number
}

const CELL_SIZE = 28
const CANVAS_W = BOARD_COLS * CELL_SIZE
const CANVAS_H = VISIBLE_ROWS * CELL_SIZE

const { t } = useI18n()

const canvasRef = ref<HTMLCanvasElement | null>(null)
const engine = new TetrisEngine()

const paused = ref(false)
const score = ref(0)
const highScore = ref(storage.getHighScore(neonTetrisMeta.highScoreKey))
const isNewRecord = ref(false)
const level = ref(1)
const lines = ref(0)
const combo = ref(0)
const holdType = ref<TetrominoType | null>(null)
const nextQueue = ref<TetrominoType[]>([...engine.nextQueue])
const isGameOver = ref(false)

let rafId: number | null = null
let lastFrameMs = 0
let particles: Particle[] = []
let shakeMagnitude = 0

/** 同步引擎状态到响应式 HUD */
function syncHud() {
  score.value = engine.score
  level.value = engine.level
  lines.value = engine.lines
  combo.value = engine.combo
  holdType.value = engine.holdType
  nextQueue.value = [...engine.nextQueue]
  isGameOver.value = engine.isGameOver

  if (engine.score > highScore.value) {
    const res = storage.updateHighScore(neonTetrisMeta.highScoreKey, engine.score)
    highScore.value = res.highScore
    if (res.isNewRecord) {
      isNewRecord.value = true
    }
  }
}

/** 在指定已消除行生成霓虹爆炸粒子 */
function spawnRowParticles(visibleRows: number[], isTetris: boolean) {
  const countPerRow = isTetris ? 36 : 22
  const colors = Object.values(TETROMINO_COLORS).map((c) => c.fill)
  for (const row of visibleRows) {
    const cy = row * CELL_SIZE + CELL_SIZE / 2
    for (let i = 0; i < countPerRow; i++) {
      const cx = (i / countPerRow) * CANVAS_W + (Math.random() - 0.5) * 14
      const angle = Math.random() * Math.PI * 2
      const speed = 1.8 + Math.random() * (isTetris ? 6.5 : 4.5)
      particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1.5,
        size: 2.5 + Math.random() * 4,
        color: colors[Math.floor(Math.random() * colors.length)],
        life: 0,
        maxLife: 28 + Math.random() * 18,
      })
    }
  }
}

/** 处理单步结果事件：触发音效、粒子爆炸与微震屏 */
function handleStepEvents(events: TetrisStepEvents) {
  if (events.clearedVisibleRows.length > 0) {
    spawnRowParticles(events.clearedVisibleRows, events.isTetris)
    shakeMagnitude = events.isTetris ? 8 : Math.min(6, 2.5 + events.clearedVisibleRows.length * 1.2)
    soundEngine.play(events.isTetris ? 'tetris' : 'clear')
  } else if (events.locked) {
    shakeMagnitude = Math.max(shakeMagnitude, 2)
    soundEngine.play('drop')
  }
  if (events.gameOver) {
    soundEngine.play('gameOver')
    const res = storage.updateHighScore(neonTetrisMeta.highScoreKey, engine.score)
    highScore.value = res.highScore
    if (res.isNewRecord) {
      isNewRecord.value = true
    }
  }
  syncHud()
}

function handleRestart() {
  engine.reset()
  particles = []
  shakeMagnitude = 0
  paused.value = false
  isNewRecord.value = false
  syncHud()
}

function handleTogglePause() {
  if (engine.isGameOver) return
  paused.value = !paused.value
}

/** 执行单个方块动作并同步 HUD */
function runAction(action: 'left' | 'right' | 'down' | 'cw' | 'ccw' | 'hardDrop' | 'hold') {
  if (paused.value || engine.isGameOver) return

  switch (action) {
    case 'left':
      if (engine.move(-1, 0)) soundEngine.play('move')
      break
    case 'right':
      if (engine.move(1, 0)) soundEngine.play('move')
      break
    case 'down':
      if (engine.softDrop()) soundEngine.play('move')
      break
    case 'cw':
      if (engine.rotate(1)) soundEngine.play('rotate')
      break
    case 'ccw':
      if (engine.rotate(-1)) soundEngine.play('rotate')
      break
    case 'hold':
      if (engine.hold()) soundEngine.play('rotate')
      break
    case 'hardDrop': {
      const events = engine.hardDrop()
      handleStepEvents(events)
      return
    }
  }
  syncHud()
}

function onKeyDown(e: KeyboardEvent) {
  const key = e.key.toLowerCase()
  const gameKeys = ['arrowleft', 'arrowright', 'arrowdown', 'arrowup', ' ', 'a', 'd', 's', 'w', 'x', 'z', 'c', 'p']
  if (gameKeys.includes(key)) {
    e.preventDefault()
  }

  if (key === 'p' || key === 'escape') {
    handleTogglePause()
    return
  }

  if (paused.value || engine.isGameOver) return

  if (key === 'arrowleft' || key === 'a') {
    runAction('left')
  } else if (key === 'arrowright' || key === 'd') {
    runAction('right')
  } else if (key === 'arrowdown' || key === 's') {
    runAction('down')
  } else if (key === 'arrowup' || key === 'x' || key === 'w') {
    runAction('cw')
  } else if (key === 'z') {
    runAction('ccw')
  } else if (key === ' ') {
    runAction('hardDrop')
  } else if (key === 'c') {
    runAction('hold')
  }
}

/** 绘制单个霓虹糖果方块格子 */
function drawNeonCell(
  ctx: CanvasRenderingContext2D,
  col: number,
  visRow: number,
  type: TetrominoType,
  alpha = 1,
) {
  if (visRow < 0 || visRow >= VISIBLE_ROWS) return
  const x = col * CELL_SIZE
  const y = visRow * CELL_SIZE
  const color = TETROMINO_COLORS[type]

  ctx.save()
  ctx.globalAlpha = alpha
  ctx.shadowBlur = 12
  ctx.shadowColor = color.glow
  ctx.fillStyle = color.fill
  ctx.fillRect(x + 1.5, y + 1.5, CELL_SIZE - 3, CELL_SIZE - 3)

  // 顶部高光条营造立体糖果质感
  ctx.shadowBlur = 0
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  ctx.fillRect(x + 3, y + 3, CELL_SIZE - 6, 4)

  // 内阴影描边
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)'
  ctx.lineWidth = 1
  ctx.strokeRect(x + 2, y + 2, CELL_SIZE - 4, CELL_SIZE - 4)
  ctx.restore()
}

/** 绘制幽灵落点虚线框 */
function drawGhostCell(ctx: CanvasRenderingContext2D, col: number, visRow: number, type: TetrominoType) {
  if (visRow < 0 || visRow >= VISIBLE_ROWS) return
  const x = col * CELL_SIZE + 2.5
  const y = visRow * CELL_SIZE + 2.5
  const color = TETROMINO_COLORS[type]

  ctx.save()
  ctx.strokeStyle = color.fill
  ctx.globalAlpha = 0.45
  ctx.lineWidth = 1.5
  ctx.setLineDash([4, 3])
  ctx.strokeRect(x, y, CELL_SIZE - 5, CELL_SIZE - 5)
  ctx.restore()
}

/** 渲染整个 10×20 Canvas 画布 */
function renderBoard(ctx: CanvasRenderingContext2D) {
  ctx.save()
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H)

  // 微震屏偏移
  if (shakeMagnitude > 0.2) {
    const sx = (Math.random() - 0.5) * shakeMagnitude * 2
    const sy = (Math.random() - 0.5) * shakeMagnitude * 2
    ctx.translate(sx, sy)
    shakeMagnitude *= 0.82
  } else {
    shakeMagnitude = 0
  }

  // 背景底色与网格
  ctx.fillStyle = '#090914'
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H)

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.055)'
  ctx.lineWidth = 1
  for (let c = 1; c < BOARD_COLS; c++) {
    ctx.beginPath()
    ctx.moveTo(c * CELL_SIZE, 0)
    ctx.lineTo(c * CELL_SIZE, CANVAS_H)
    ctx.stroke()
  }
  for (let r = 1; r < VISIBLE_ROWS; r++) {
    ctx.beginPath()
    ctx.moveTo(0, r * CELL_SIZE)
    ctx.lineTo(CANVAS_W, r * CELL_SIZE)
    ctx.stroke()
  }

  // 绘制已锁定方块
  const visibleBoard = engine.getVisibleBoard()
  for (let r = 0; r < VISIBLE_ROWS; r++) {
    for (let c = 0; c < BOARD_COLS; c++) {
      const cell = visibleBoard[r][c]
      if (cell) {
        drawNeonCell(ctx, c, r, cell)
      }
    }
  }

  // 绘制幽灵落点与活动方块
  if (engine.active) {
    const cells = getOccupiedCells(engine.active.type, engine.active.rotation)
    const ghostY = engine.getGhostY()
    if (ghostY !== null && ghostY !== engine.active.y) {
      for (const { dx, dy } of cells) {
        drawGhostCell(ctx, engine.active.x + dx, ghostY + dy - BUFFER_ROWS, engine.active.type)
      }
    }
    for (const { dx, dy } of cells) {
      drawNeonCell(ctx, engine.active.x + dx, engine.active.y + dy - BUFFER_ROWS, engine.active.type)
    }
  }

  // 更新并绘制消行爆炸粒子
  const aliveParticles: Particle[] = []
  for (const p of particles) {
    p.x += p.vx
    p.y += p.vy
    p.vy += 0.16
    p.life += 1
    if (p.life < p.maxLife) {
      aliveParticles.push(p)
      const alpha = 1 - p.life / p.maxLife
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.fillStyle = p.color
      ctx.shadowBlur = 10
      ctx.shadowColor = p.color
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
      ctx.restore()
    }
  }
  particles = aliveParticles

  ctx.restore()
}

/** 辅助获取小预览格（4×4）用于渲染 Hold 与 Next 队列 */
function getPreviewMatrix(type: TetrominoType): number[][] {
  return TETROMINO_SHAPES[type][0]
}

onMounted(() => {
  syncHud()
  window.addEventListener('keydown', onKeyDown)

  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  lastFrameMs = performance.now()
  const loop = (now: number) => {
    const dt = now - lastFrameMs
    lastFrameMs = now

    if (!paused.value && !engine.isGameOver) {
      const events = engine.tick(dt)
      if (events.locked || events.clearedVisibleRows.length > 0 || events.gameOver) {
        handleStepEvents(events)
      }
    }

    renderBoard(ctx)
    rafId = requestAnimationFrame(loop)
  }

  rafId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
})
</script>

<template>
  <GameShell
    :meta="neonTetrisMeta"
    :paused="paused"
    @toggle-pause="handleTogglePause"
    @restart="handleRestart"
  >
    <div class="flex w-full max-w-5xl flex-col items-center justify-center gap-6 lg:flex-row lg:items-start">
      <!-- 左侧：Hold 槽与战绩面板 -->
      <aside class="flex w-full max-w-xs flex-row gap-3 lg:w-52 lg:flex-col">
        <Card class="flex-1 gap-3 border-border/80 bg-card/85 p-4 backdrop-blur-xl">
          <span class="text-xs font-bold tracking-wider text-muted-foreground">{{ t('tetris.hold') }}</span>
          <div class="flex h-20 items-center justify-center rounded-xl border border-border/60 bg-black/40 p-2">
            <div v-if="holdType" class="grid gap-1" :style="{ gridTemplateColumns: `repeat(${getPreviewMatrix(holdType)[0].length}, 14px)` }">
              <template v-for="(row, rIdx) in getPreviewMatrix(holdType)" :key="rIdx">
                <div
                  v-for="(cell, cIdx) in row"
                  :key="`${rIdx}-${cIdx}`"
                  class="size-3.5 rounded-[2px]"
                  :style="cell ? { backgroundColor: TETROMINO_COLORS[holdType].fill, boxShadow: `0 0 8px ${TETROMINO_COLORS[holdType].glow}` } : undefined"
                />
              </template>
            </div>
            <span v-else class="text-xs text-muted-foreground">{{ t('tetris.emptyHold') }}</span>
          </div>
        </Card>

        <Card class="flex-1 gap-2.5 border-border/80 bg-card/85 p-4 backdrop-blur-xl">
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">{{ t('tetris.score') }}</span>
            <span class="font-mono text-base font-extrabold text-primary">{{ score }}</span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="flex items-center gap-1 text-muted-foreground">
              <Trophy class="size-3.5 text-[var(--candy-yellow)]" />
              {{ t('tetris.best') }}
            </span>
            <span class="font-mono font-bold">{{ highScore }}</span>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">{{ t('tetris.level') }}</span>
            <Badge variant="secondary" class="font-mono">Lv.{{ level }}</Badge>
          </div>
          <div class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">{{ t('tetris.lines') }}</span>
            <span class="font-mono font-semibold">{{ lines }}</span>
          </div>
          <div v-if="combo > 1" class="flex items-center justify-between text-xs">
            <span class="text-muted-foreground">{{ t('tetris.combo') }}</span>
            <Badge class="bg-[var(--candy-pink)] font-mono text-white">x{{ combo }}</Badge>
          </div>
        </Card>
      </aside>

      <!-- 中央：10×20 霓虹主棋盘 -->
      <div class="relative flex flex-col items-center gap-4">
        <div class="relative overflow-hidden rounded-2xl border-2 border-primary/50 bg-[#090914] p-1.5 shadow-2xl neon-glow-cyan">
          <canvas
            ref="canvasRef"
            :width="CANVAS_W"
            :height="CANVAS_H"
            class="block rounded-xl"
          />

          <!-- Game Over 结算浮层 -->
          <div
            v-if="isGameOver"
            class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/80 p-6 text-center backdrop-blur-sm"
          >
            <h2 class="text-2xl font-black tracking-tight text-white">{{ t('tetris.gameOver') }}</h2>
            <p class="font-mono text-3xl font-extrabold text-[var(--candy-cyan)]">{{ score }}</p>
            <Badge v-if="isNewRecord" class="gap-1 bg-[var(--candy-pink)] text-white">
              <Sparkles class="size-3.5" />
              {{ t('tetris.newRecord') }}
            </Badge>
            <Button class="mt-2" @click="handleRestart">
              {{ t('tetris.playAgain') }}
            </Button>
          </div>
        </div>

        <!-- 触屏 / 鼠标快捷控制条（移动端友好） -->
        <div class="flex flex-wrap items-center justify-center gap-2 lg:hidden">
          <Button variant="outline" size="icon" @click="runAction('left')"><ArrowLeft class="size-4" /></Button>
          <Button variant="outline" size="icon" @click="runAction('down')"><ArrowDown class="size-4" /></Button>
          <Button variant="outline" size="icon" @click="runAction('right')"><ArrowRight class="size-4" /></Button>
          <Button variant="outline" size="icon" @click="runAction('ccw')"><RotateCcw class="size-4" /></Button>
          <Button variant="outline" size="icon" @click="runAction('cw')"><RotateCw class="size-4" /></Button>
          <Button variant="secondary" size="sm" @click="runAction('hold')">HOLD</Button>
          <Button size="sm" @click="runAction('hardDrop')">DROP</Button>
        </div>
      </div>

      <!-- 右侧：Next 队列预览 -->
      <aside class="w-full max-w-xs lg:w-44">
        <Card class="gap-3 border-border/80 bg-card/85 p-4 backdrop-blur-xl">
          <span class="text-xs font-bold tracking-wider text-muted-foreground">{{ t('tetris.next') }}</span>
          <div class="grid grid-cols-3 gap-2 lg:grid-cols-1">
            <div
              v-for="(piece, idx) in nextQueue.slice(0, 3)"
              :key="`${piece}-${idx}`"
              class="flex h-16 items-center justify-center rounded-xl border border-border/60 bg-black/40 p-2"
            >
              <div class="grid gap-1" :style="{ gridTemplateColumns: `repeat(${getPreviewMatrix(piece)[0].length}, 12px)` }">
                <template v-for="(row, rIdx) in getPreviewMatrix(piece)" :key="rIdx">
                  <div
                    v-for="(cell, cIdx) in row"
                    :key="`${rIdx}-${cIdx}`"
                    class="size-3 rounded-[2px]"
                    :style="cell ? { backgroundColor: TETROMINO_COLORS[piece].fill, boxShadow: `0 0 8px ${TETROMINO_COLORS[piece].glow}` } : undefined"
                  />
                </template>
              </div>
            </div>
          </div>
        </Card>
      </aside>
    </div>
  </GameShell>
</template>
