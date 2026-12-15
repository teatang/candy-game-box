/**
 * 游戏动态 Canvas 缩略图封面组件（GameCoverCanvas）
 * 根据每款游戏在 meta.ts 中声明的 cover.pattern 与强调色，实时绘制极具辨识度的动态预览画布：
 * - tetris：霓虹下落方块剪影与扫描光栅
 * - billiards：星际桌球台面、母球与发光彩球轨迹
 * - ink：中国水墨宣纸、山水晕染与朱砂印章点缀
 */
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import type { GameCoverTheme } from '@/games/types'

const props = defineProps<{
  cover: GameCoverTheme
}>()

const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId: number | null = null

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  let tick = 0
  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const drawTetris = (w: number, h: number, t: number) => {
    const grad = ctx.createLinearGradient(0, 0, w, h)
    grad.addColorStop(0, '#120826')
    grad.addColorStop(1, '#1e0b36')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // 网格线
    ctx.strokeStyle = 'rgba(0, 240, 255, 0.12)'
    ctx.lineWidth = 1
    const cell = 18
    for (let x = 0; x < w; x += cell) {
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
      ctx.stroke()
    }
    for (let y = 0; y < h; y += cell) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(w, y)
      ctx.stroke()
    }

    // 绘制霓虹方块簇
    const blocks = [
      { gx: 3, gy: 5, color: props.cover.accentColor },
      { gx: 4, gy: 5, color: props.cover.accentColor },
      { gx: 5, gy: 5, color: props.cover.accentColor },
      { gx: 4, gy: 4, color: props.cover.accentColor },
      { gx: 9, gy: 5, color: props.cover.secondaryColor },
      { gx: 10, gy: 5, color: props.cover.secondaryColor },
      { gx: 10, gy: 4, color: props.cover.secondaryColor },
      { gx: 11, gy: 4, color: props.cover.secondaryColor },
    ]
    const floatY = Math.sin(t * 0.04) * 5
    for (const b of blocks) {
      const bx = b.gx * cell + 2
      const by = b.gy * cell + floatY
      ctx.save()
      ctx.fillStyle = b.color
      ctx.shadowBlur = 12
      ctx.shadowColor = b.color
      ctx.fillRect(bx, by, cell - 4, cell - 4)
      ctx.restore()
    }
  }

  const drawBilliards = (w: number, h: number, t: number) => {
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.7)
    grad.addColorStop(0, '#0c2742')
    grad.addColorStop(1, '#061024')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // 星空点缀
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    for (let i = 0; i < 16; i++) {
      const sx = ((i * 53) % w)
      const sy = ((i * 37) % h)
      ctx.fillRect(sx, sy, 1.5, 1.5)
    }

    // 虚线瞄准线
    const cueX = w * 0.28 + Math.sin(t * 0.03) * 8
    const cueY = h * 0.58
    const targetX = w * 0.65
    const targetY = h * 0.42

    ctx.save()
    ctx.setLineDash([5, 5])
    ctx.strokeStyle = props.cover.secondaryColor
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(cueX, cueY)
    ctx.lineTo(targetX, targetY)
    ctx.stroke()
    ctx.restore()

    // 白球与彩球
    const drawBall = (x: number, y: number, r: number, color: string) => {
      ctx.save()
      ctx.shadowBlur = 14
      ctx.shadowColor = color
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = 'rgba(255,255,255,0.65)'
      ctx.beginPath()
      ctx.arc(x - r * 0.3, y - r * 0.3, r * 0.25, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    drawBall(cueX, cueY, 11, '#f8fafc')
    drawBall(targetX, targetY, 11, props.cover.accentColor)
    drawBall(w * 0.74, h * 0.56, 11, '#ffe600')
    drawBall(w * 0.78, h * 0.34, 11, props.cover.secondaryColor)
  }

  const drawInk = (w: number, h: number, t: number) => {
    // 宣纸微黄底色
    const grad = ctx.createLinearGradient(0, 0, 0, h)
    grad.addColorStop(0, '#f3ede0')
    grad.addColorStop(1, '#e5dccb')
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, w, h)

    // 水墨远山剪影
    ctx.fillStyle = 'rgba(30, 32, 38, 0.18)'
    ctx.beginPath()
    ctx.moveTo(0, h)
    ctx.quadraticCurveTo(w * 0.25, h * 0.35, w * 0.52, h * 0.68)
    ctx.quadraticCurveTo(w * 0.78, h * 0.3, w, h * 0.72)
    ctx.lineTo(w, h)
    ctx.closePath()
    ctx.fill()

    // 动态水墨剑气弧光
    const sweep = (t * 0.04) % (Math.PI * 2)
    ctx.save()
    ctx.strokeStyle = '#18181b'
    ctx.lineWidth = 4
    ctx.lineCap = 'round'
    ctx.beginPath()
    ctx.arc(w * 0.5, h * 0.55, 34, sweep - 0.8, sweep + 0.9)
    ctx.stroke()
    ctx.restore()

    // 朱砂印章
    ctx.fillStyle = '#c82829'
    ctx.fillRect(w - 42, 16, 22, 22)
    ctx.strokeStyle = '#f3ede0'
    ctx.lineWidth = 1.5
    ctx.strokeRect(w - 39, 19, 16, 16)
  }

  const render = () => {
    const w = 320
    const h = 148
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w
      canvas.height = h
    }

    if (props.cover.pattern === 'tetris') {
      drawTetris(w, h, tick)
    } else if (props.cover.pattern === 'billiards') {
      drawBilliards(w, h, tick)
    } else if (props.cover.pattern === 'ink') {
      drawInk(w, h, tick)
    } else {
      ctx.fillStyle = '#16162a'
      ctx.fillRect(0, 0, w, h)
    }

    tick += 1
    if (!reduceMotion) {
      rafId = requestAnimationFrame(render)
    }
  }

  render()

  onUnmounted(() => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  })
})
</script>

<template>
  <div class="relative overflow-hidden rounded-xl border border-border/60 bg-black/40">
    <canvas ref="canvasRef" class="block h-36 w-full object-cover" />
    <div
      class="pointer-events-none absolute inset-0"
      style="background: linear-gradient(to top, rgba(0, 0, 0, 0.35), transparent 50%);"
    />
  </div>
</template>
