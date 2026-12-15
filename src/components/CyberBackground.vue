/**
 * 赛博糖果动态粒子与几何网格背景组件
 * 结合纯 CSS 透视网格与 Canvas 2D 微光糖果粒子飘动特效，
 * 针对高分屏（devicePixelRatio）优化，并在组件卸载时释放动画帧，保持 60FPS 流畅度。
 */
<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { currentTheme } from '@/core/theme'

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  color: string
  alpha: number
}

const canvasRef = ref<HTMLCanvasElement | null>(null)
let rafId: number | null = null
let particles: Particle[] = []

const DARK_PALETTE = ['#ff3e9d', '#00f0ff', '#ffe600', '#b84dff']
const LIGHT_PALETTE = ['#ff2a85', '#0097a7', '#f59e0b', '#7e22ce']

function initParticles(width: number, height: number) {
  const count = Math.min(48, Math.max(18, Math.floor((width * height) / 36000)))
  const palette = currentTheme.value === 'dark' ? DARK_PALETTE : LIGHT_PALETTE
  particles = Array.from({ length: count }, (_, idx) => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.45,
    vy: -0.18 - Math.random() * 0.35,
    radius: 1.5 + Math.random() * 2.4,
    color: palette[idx % palette.length],
    alpha: 0.25 + Math.random() * 0.45,
  }))
}

onMounted(() => {
  const canvas = canvasRef.value
  if (!canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  const reduceMotion = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2)
    const w = window.innerWidth
    const h = window.innerHeight
    canvas.width = Math.floor(w * dpr)
    canvas.height = Math.floor(h * dpr)
    canvas.style.width = `${w}px`
    canvas.style.height = `${h}px`
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    initParticles(w, h)
  }

  resize()
  window.addEventListener('resize', resize)

  const renderFrame = () => {
    const w = window.innerWidth
    const h = window.innerHeight
    ctx.clearRect(0, 0, w, h)

    const palette = currentTheme.value === 'dark' ? DARK_PALETTE : LIGHT_PALETTE
    const lineAlpha = currentTheme.value === 'dark' ? 0.06 : 0.05

    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]
      p.color = palette[i % palette.length]
      if (!reduceMotion) {
        p.x += p.vx
        p.y += p.vy
        if (p.y < -10) {
          p.y = h + 10
          p.x = Math.random() * w
        }
        if (p.x < -10) p.x = w + 10
        if (p.x > w + 10) p.x = -10
      }

      // 绘制邻近粒子微弱赛博连线
      for (let j = i + 1; j < particles.length; j++) {
        const q = particles[j]
        const dx = p.x - q.x
        const dy = p.y - q.y
        const distSq = dx * dx + dy * dy
        if (distSq < 15000) {
          ctx.beginPath()
          ctx.strokeStyle = currentTheme.value === 'dark'
            ? `rgba(0, 240, 255, ${lineAlpha * (1 - distSq / 15000)})`
            : `rgba(142, 36, 170, ${lineAlpha * (1 - distSq / 15000)})`
          ctx.lineWidth = 1
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(q.x, q.y)
          ctx.stroke()
        }
      }

      ctx.save()
      ctx.globalAlpha = p.alpha
      ctx.fillStyle = p.color
      ctx.shadowBlur = currentTheme.value === 'dark' ? 12 : 4
      ctx.shadowColor = p.color
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }

    if (!reduceMotion) {
      rafId = requestAnimationFrame(renderFrame)
    }
  }

  renderFrame()

  onUnmounted(() => {
    window.removeEventListener('resize', resize)
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
  })
})
</script>

<template>
  <div class="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
    <!-- 顶部霓虹氛围光晕 -->
    <div
      class="absolute -left-32 -top-32 h-96 w-96 rounded-full opacity-25 blur-3xl transition-colors duration-500"
      style="background: radial-gradient(circle, var(--candy-pink), transparent 70%);"
    />
    <div
      class="absolute -right-32 top-1/4 h-96 w-96 rounded-full opacity-20 blur-3xl transition-colors duration-500"
      style="background: radial-gradient(circle, var(--candy-cyan), transparent 70%);"
    />
    <!-- 纯 CSS 动态几何网格 -->
    <div class="cyber-grid-layer absolute inset-0 opacity-35 dark:opacity-45" />
    <!-- Canvas 2D 微光粒子 -->
    <canvas ref="canvasRef" class="absolute inset-0 block h-full w-full" />
  </div>
</template>

<style scoped>
.cyber-grid-layer {
  background-image:
    linear-gradient(to right, color-mix(in srgb, var(--candy-cyan) 14%, transparent) 1px, transparent 1px),
    linear-gradient(to bottom, color-mix(in srgb, var(--candy-pink) 12%, transparent) 1px, transparent 1px);
  background-size: 48px 48px;
  mask-image: radial-gradient(ellipse 85% 75% at 50% 30%, black 35%, transparent 100%);
}
</style>
