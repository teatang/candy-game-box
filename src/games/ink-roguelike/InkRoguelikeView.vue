/**
 * 《水墨肉鸽》游戏视图容器组件（InkRoguelikeView）
 * 集成中国传统水墨丹青精致画卷渲染器、随关卡等级解锁四大武学并同时齐发机制、
 * 绝技「墨莲破阵」、自动御剑索敌/手动挥砍双模式、多波次指示及过关 3 选 1 卷轴祝福弹窗。
 */
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Flame, Lock, ScrollText, Sparkles, Swords, Trophy, Wind, Zap } from 'lucide-vue-next'
import GameShell from '@/components/GameShell.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { soundEngine } from '@/core/audio'
import { type SupportedLocale, storage } from '@/core/storage'
import { InkRoguelikeEngine, STYLE_UNLOCK_STAGE } from './engine'
import { inkRoguelikeMeta } from './meta'
import {
  type AmbientPetal,
  createInkBackdropCanvas,
  type InkSplashParticle,
  renderInkArena,
} from './renderer'
import { SCROLL_CATALOG } from './scrolls'
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  type AttackStyle,
  type InkPhase,
  type ScrollDefinition,
  type ScrollId,
} from './types'

const ATTACK_STYLES: readonly { id: AttackStyle; seal: string; unlockStage: number }[] = [
  { id: 'sword', seal: '剑', unlockStage: STYLE_UNLOCK_STAGE.sword },
  { id: 'ink_ring', seal: '阵', unlockStage: STYLE_UNLOCK_STAGE.ink_ring },
  { id: 'spear_wave', seal: '枪', unlockStage: STYLE_UNLOCK_STAGE.spear_wave },
  { id: 'ink_thunder', seal: '雷', unlockStage: STYLE_UNLOCK_STAGE.ink_thunder },
]

const { t, locale } = useI18n()
const currentLocale = computed(() => locale.value as SupportedLocale)

const canvasRef = ref<HTMLCanvasElement | null>(null)
const engine = new InkRoguelikeEngine()

const paused = ref(false)
const autoAttack = ref(true)
const unlockedStyles = ref<AttackStyle[]>([...engine.player.unlockedStyles])
const styleProgress = ref<Record<AttackStyle, number>>({
  sword: 1,
  ink_ring: 1,
  spear_wave: 1,
  ink_thunder: 1,
})
const unlockBannerStyle = ref<AttackStyle | null>(null)
const phase = ref<InkPhase>(engine.phase)
const stage = ref(engine.stage)
const currentWave = ref(engine.currentWave)
const totalWaves = ref(engine.totalWaves)
const hp = ref(engine.player.hp)
const maxHp = ref(engine.player.maxHp)
const ultimateCharge = ref(engine.player.ultimateCharge)
const score = ref(engine.score)
const kills = ref(engine.kills)
const bestStage = ref(storage.getHighScore(inkRoguelikeMeta.highScoreKey))
const isNewRecord = ref(false)
const dashCooldown = ref(0)
const pendingChoices = ref<ScrollDefinition[]>([])
const scrollStacks = ref<Partial<Record<ScrollId, number>>>({})
const bossHpRatio = ref<number | null>(null)

// 实时输入与特效状态
const pressedKeys = new Set<string>()
let mouseCanvasX = ARENA_WIDTH * 0.75
let mouseCanvasY = ARENA_HEIGHT * 0.5
let mouseAttacking = false
let dashQueued = false
let ultimateQueued = false
let bannerTimerSec = 0

let rafId: number | null = null
let lastTimeMs = 0
let elapsedSec = 0
let shakeMagnitude = 0
let backdropCanvas: HTMLCanvasElement | null = null
let inkParticles: InkSplashParticle[] = []
let petals: AmbientPetal[] = []

function initPetals() {
  petals = Array.from({ length: 14 }, (_, idx) => ({
    x: Math.random() * ARENA_WIDTH,
    y: Math.random() * ARENA_HEIGHT,
    vx: -14 - Math.random() * 16,
    vy: 12 + Math.random() * 14,
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 2.4,
    size: 4 + Math.random() * 3.5,
    isPlum: idx % 3 === 0,
  }))
}

function updateParticles(dtSec: number) {
  const alive: InkSplashParticle[] = []
  for (const pt of inkParticles) {
    pt.x += pt.vx
    pt.y += pt.vy
    pt.vx *= 0.92
    pt.vy *= 0.92
    pt.life += 1
    if (pt.life < pt.maxLife) {
      alive.push(pt)
    }
  }
  inkParticles = alive

  for (const p of petals) {
    p.x += p.vx * dtSec
    p.y += p.vy * dtSec
    p.rot += p.vRot * dtSec
    if (p.x < -10) p.x = ARENA_WIDTH + 10
    if (p.y > ARENA_HEIGHT + 10) {
      p.y = -10
      p.x = Math.random() * ARENA_WIDTH
    }
  }

  if (bannerTimerSec > 0) {
    bannerTimerSec = Math.max(0, bannerTimerSec - dtSec)
    if (bannerTimerSec === 0) {
      unlockBannerStyle.value = null
    }
  }

  shakeMagnitude = shakeMagnitude > 0.2 ? shakeMagnitude * 0.84 : 0
}

function syncHud() {
  phase.value = engine.phase
  stage.value = engine.stage
  currentWave.value = engine.currentWave
  totalWaves.value = engine.totalWaves
  unlockedStyles.value = [...engine.player.unlockedStyles]

  // 计算各已解锁武学的冷却就绪进度（0 ~ 1，1 表示就绪）
  const nextProgress: Record<AttackStyle, number> = {
    sword: 1,
    ink_ring: 1,
    spear_wave: 1,
    ink_thunder: 1,
  }
  for (const st of ATTACK_STYLES) {
    const maxCd = Math.max(0.01, engine.getStyleMaxCooldown(st.id))
    const left = engine.player.styleCooldowns[st.id]
    nextProgress[st.id] = Math.max(0, Math.min(1, 1 - left / maxCd))
  }
  styleProgress.value = nextProgress

  hp.value = Math.ceil(engine.player.hp)
  maxHp.value = engine.player.maxHp
  ultimateCharge.value = Math.floor(engine.player.ultimateCharge)
  score.value = engine.score
  kills.value = engine.kills
  dashCooldown.value = Number(engine.player.dashCooldownLeftSec.toFixed(1))
  pendingChoices.value = [...engine.pendingChoices]
  scrollStacks.value = { ...engine.scrollStacks }

  const boss = engine.enemies.find((e) => e.kind === 'boss')
  bossHpRatio.value = boss ? Math.max(0, boss.hp / boss.maxHp) : null

  if (engine.stage > bestStage.value) {
    const res = storage.updateHighScore(inkRoguelikeMeta.highScoreKey, engine.stage)
    bestStage.value = res.highScore
    if (res.isNewRecord) isNewRecord.value = true
  }
}

function spawnInkSplash(x: number, y: number, color: string, count: number, spread = 3.4) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2
    const sp = 0.7 + Math.random() * spread
    inkParticles.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      radius: 2 + Math.random() * 4.5,
      color,
      life: 0,
      maxLife: 20 + Math.random() * 14,
    })
  }
}

function handleRestart() {
  engine.reset()
  inkParticles = []
  shakeMagnitude = 0
  paused.value = false
  isNewRecord.value = false
  dashQueued = false
  ultimateQueued = false
  mouseAttacking = false
  unlockBannerStyle.value = null
  bannerTimerSec = 0
  syncHud()
}

function handleTogglePause() {
  if (engine.phase === 'game_over') return
  paused.value = !paused.value
}

function toggleAutoAttack() {
  soundEngine.play('click')
  autoAttack.value = !autoAttack.value
}

function triggerUltimate() {
  if (engine.phase !== 'playing' || engine.player.ultimateCharge < 100) return
  ultimateQueued = true
}

function handleSelectScroll(scrollId: ScrollId) {
  const prevCount = engine.player.unlockedStyles.length
  if (engine.chooseScroll(scrollId)) {
    soundEngine.play('levelUp')
    inkParticles = []
    if (engine.player.unlockedStyles.length > prevCount) {
      unlockBannerStyle.value = engine.player.unlockedStyles[engine.player.unlockedStyles.length - 1]
      bannerTimerSec = 3.2
    }
    syncHud()
  }
}

function onKeyDown(e: KeyboardEvent) {
  const key = e.key.toLowerCase()
  const navKeys = [
    'w', 'a', 's', 'd',
    'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    ' ', '1', '2', '3', 'p', 'q', 'r',
  ]
  if (navKeys.includes(key)) {
    e.preventDefault()
  }

  if (key === 'p' || key === 'escape') {
    handleTogglePause()
    return
  }

  // 三选一卷轴快捷键 1 / 2 / 3
  if (engine.phase === 'scroll_choice') {
    const idx = key === '1' ? 0 : key === '2' ? 1 : key === '3' ? 2 : -1
    if (idx >= 0 && pendingChoices.value[idx]) {
      handleSelectScroll(pendingChoices.value[idx].id)
    }
    return
  }

  if (key === 'q') {
    toggleAutoAttack()
    return
  }

  if (key === 'r') {
    triggerUltimate()
    return
  }

  pressedKeys.add(key)
  if (key === ' ') {
    dashQueued = true
  }
}

function onKeyUp(e: KeyboardEvent) {
  pressedKeys.delete(e.key.toLowerCase())
}

function updateMousePos(e: PointerEvent) {
  const canvas = canvasRef.value
  if (!canvas) return
  const rect = canvas.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) return
  mouseCanvasX = ((e.clientX - rect.left) / rect.width) * ARENA_WIDTH
  mouseCanvasY = ((e.clientY - rect.top) / rect.height) * ARENA_HEIGHT
}

function onPointerDown(e: PointerEvent) {
  updateMousePos(e)
  mouseAttacking = true
}

function onPointerMove(e: PointerEvent) {
  updateMousePos(e)
}

function onPointerUp() {
  mouseAttacking = false
}

const ownedScrollList = computed(() =>
  SCROLL_CATALOG.filter((s) => (scrollStacks.value[s.id] ?? 0) > 0).map((s) => ({
    ...s,
    count: scrollStacks.value[s.id] ?? 0,
  })),
)

onMounted(() => {
  backdropCanvas = createInkBackdropCanvas()
  initPetals()
  syncHud()
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  const canvas = canvasRef.value
  const ctx = canvas?.getContext('2d')
  if (!canvas || !ctx) return

  lastTimeMs = performance.now()
  const loop = (now: number) => {
    const dtSec = Math.min(0.05, Math.max(0, (now - lastTimeMs) / 1000))
    lastTimeMs = now

    let isMoving = false
    if (!paused.value && engine.phase === 'playing') {
      elapsedSec += dtSec

      let mx = 0
      let my = 0
      if (pressedKeys.has('w') || pressedKeys.has('arrowup')) my -= 1
      if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) my += 1
      if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) mx -= 1
      if (pressedKeys.has('d') || pressedKeys.has('arrowright')) mx += 1
      isMoving = mx !== 0 || my !== 0

      const mouseAimAngle = Math.atan2(mouseCanvasY - engine.player.y, mouseCanvasX - engine.player.x)
      const shouldAttack = mouseAttacking || (autoAttack.value && engine.enemies.length > 0)
      const useAutoAim = autoAttack.value && !mouseAttacking

      const events = engine.step(dtSec, {
        moveX: mx,
        moveY: my,
        aimAngle: mouseAimAngle,
        attacking: shouldAttack,
        dashRequested: dashQueued,
        ultimateRequested: ultimateQueued,
        autoAim: useAutoAim,
      })
      dashQueued = false
      ultimateQueued = false

      if (events.slashed) soundEngine.play('slash')
      if (events.thunderStruck) {
        soundEngine.play('drop')
        shakeMagnitude = Math.max(shakeMagnitude, 4)
      }
      if (events.ultimateCast) {
        soundEngine.play('tetris')
        shakeMagnitude = Math.max(shakeMagnitude, 8)
        spawnInkSplash(engine.player.x, engine.player.y, '#c82829', 24, 6)
      }
      if (events.dashed) {
        soundEngine.play('dash')
        spawnInkSplash(engine.player.x, engine.player.y, '#18181b', 12, 2.8)
      }
      for (const h of events.hits) {
        soundEngine.play('hit', h.isCrit ? 1.3 : 0.7)
        spawnInkSplash(h.x, h.y, h.isCrit ? '#c82829' : '#18181b', h.isCrit ? 10 : 5)
        if (h.isCrit) {
          shakeMagnitude = Math.max(shakeMagnitude, 3.5)
        }
      }
      for (const ex of events.explosions) {
        spawnInkSplash(ex.x, ex.y, '#c82829', 18, 5.2)
        shakeMagnitude = Math.max(shakeMagnitude, 5.5)
      }
      if (events.playerHurt) {
        shakeMagnitude = Math.max(shakeMagnitude, 6)
        spawnInkSplash(engine.player.x, engine.player.y, '#c82829', 10, 3.2)
      }
      if (events.stageCleared) {
        soundEngine.play('victory')
      }
      if (events.gameOver) {
        soundEngine.play('gameOver')
      }

      updateParticles(dtSec)
      syncHud()
    } else if (!paused.value) {
      elapsedSec += dtSec
      updateParticles(dtSec)
    }

    renderInkArena(
      ctx,
      engine,
      backdropCanvas,
      inkParticles,
      petals,
      elapsedSec,
      isMoving,
      shakeMagnitude,
    )
    rafId = requestAnimationFrame(loop)
  }

  rafId = requestAnimationFrame(loop)
})

onUnmounted(() => {
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('keyup', onKeyUp)
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
})
</script>

<template>
  <GameShell
    :meta="inkRoguelikeMeta"
    :paused="paused"
    @toggle-pause="handleTogglePause"
    @restart="handleRestart"
  >
    <div class="flex w-full max-w-5xl flex-col gap-3">
      <!-- 朱砂印章风顶栏战况条 -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#c82829]/40 bg-[#f4efe2] px-4 py-2.5 text-zinc-900 shadow-md">
        <div class="flex flex-wrap items-center gap-2.5">
          <span class="rounded-md bg-[#c82829] px-2.5 py-1 font-serif text-xs font-bold tracking-wider text-[#f6f1e6] shadow-xs">
            {{ t('ink.stage', { n: stage }) }} · {{ t('ink.wave', { c: currentWave, t: totalWaves }) }}
          </span>

          <!-- 朱砂气血条 -->
          <div class="flex items-center gap-2">
            <span class="text-xs font-bold text-[#c82829]">{{ t('ink.hp') }}</span>
            <div class="h-3 w-28 overflow-hidden rounded-full border border-zinc-800/30 bg-zinc-900/15 sm:w-32">
              <div
                class="h-full bg-[#c82829] transition-all duration-150"
                :style="{ width: `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%` }"
              />
            </div>
            <span class="font-mono text-xs font-bold">{{ hp }}/{{ maxHp }}</span>
          </div>

          <Badge variant="outline" class="gap-1 border-zinc-800/30 bg-white/60 text-zinc-900">
            <Wind class="size-3.5" />
            <span>{{ dashCooldown > 0 ? t('ink.dashCooldown', { s: dashCooldown }) : t('ink.dashReady') }}</span>
          </Badge>

          <!-- 自动御剑切换开关 -->
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold transition-colors cursor-pointer"
            :class="autoAttack
              ? 'border-[#c82829] bg-[#c82829]/15 text-[#c82829]'
              : 'border-zinc-800/30 bg-white/60 text-zinc-700 hover:bg-white'"
            @click="toggleAutoAttack"
          >
            <Swords class="size-3.5" />
            <span>{{ autoAttack ? t('ink.autoAttackOn') : t('ink.autoAttackOff') }}</span>
          </button>
        </div>

        <div class="flex flex-wrap items-center gap-3 text-xs font-bold">
          <span class="flex items-center gap-1">
            <Swords class="size-3.5 text-[#c82829]" />
            {{ t('ink.kills') }}: {{ kills }}
          </span>
          <span class="font-mono">{{ t('ink.score') }}: {{ score }}</span>
          <span class="flex items-center gap-1 font-mono text-[#c82829]">
            <Trophy class="size-3.5" />
            {{ t('ink.bestStage') }}: {{ bestStage }}
          </span>
        </div>
      </div>

      <!-- 四大武学解锁进度与齐发冷却状态栏 + 绝技「墨莲破阵」 -->
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-zinc-800/20 bg-[#f4efe2]/90 px-3.5 py-2 text-zinc-900 shadow-sm">
        <div class="flex flex-wrap items-center gap-2">
          <div
            v-for="item in ATTACK_STYLES"
            :key="item.id"
            class="relative flex items-center gap-2 overflow-hidden rounded-xl border px-3 py-1.5 text-xs font-bold transition-all"
            :class="unlockedStyles.includes(item.id)
              ? 'border-[#c82829]/70 bg-white text-zinc-900 shadow-xs'
              : 'border-dashed border-zinc-800/25 bg-zinc-900/5 text-zinc-500'"
          >
            <span
              class="flex size-5 items-center justify-center rounded font-serif text-xs"
              :class="unlockedStyles.includes(item.id)
                ? 'bg-[#c82829] text-[#f6f1e6]'
                : 'bg-zinc-400/40 text-zinc-600'"
            >
              {{ item.seal }}
            </span>
            <span>{{ t(`ink.styles.${item.id}`) }}</span>
            <span v-if="!unlockedStyles.includes(item.id)" class="inline-flex items-center gap-0.5 text-[10px] font-medium">
              <Lock class="size-3" />
              {{ t('ink.unlockAtStage', { n: item.unlockStage }) }}
            </span>
            <!-- 底部实时独立冷却蓄能条 -->
            <div
              v-if="unlockedStyles.includes(item.id)"
              class="absolute inset-x-0 bottom-0 h-0.5 bg-zinc-200"
            >
              <div
                class="h-full bg-[#c82829] transition-all duration-75"
                :style="{ width: `${styleProgress[item.id] * 100}%` }"
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          :disabled="ultimateCharge < 100 || phase !== 'playing'"
          class="inline-flex items-center gap-2 rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all"
          :class="ultimateCharge >= 100
            ? 'animate-pulse border-[#c82829] bg-gradient-to-r from-[#c82829] to-amber-600 text-white shadow-md cursor-pointer'
            : 'border-zinc-800/25 bg-white/70 text-zinc-600 cursor-not-allowed'"
          @click="triggerUltimate"
        >
          <Flame v-if="ultimateCharge >= 100" class="size-3.5" />
          <Zap v-else class="size-3.5" />
          <span>{{ t('ink.ultimateLabel') }}</span>
          <span class="font-mono">{{ ultimateCharge >= 100 ? t('ink.ultimateReady') : `${ultimateCharge}%` }}</span>
        </button>
      </div>

      <!-- Boss 血条 -->
      <div v-if="bossHpRatio !== null" class="flex items-center gap-3 rounded-xl border border-[#c82829] bg-[#18181b]/90 px-4 py-2 text-white">
        <span class="shrink-0 font-serif text-xs font-bold text-[#ff6b6b]">{{ t('ink.bossTitle') }}</span>
        <div class="h-2.5 flex-1 overflow-hidden rounded-full bg-zinc-700">
          <div
            class="h-full bg-gradient-to-r from-[#c82829] to-amber-500 transition-all"
            :style="{ width: `${bossHpRatio * 100}%` }"
          />
        </div>
      </div>

      <!-- 水墨宣纸主画布 -->
      <div class="relative overflow-hidden rounded-2xl border-2 border-zinc-800/70 bg-[#ece4d3] shadow-2xl">
        <canvas
          ref="canvasRef"
          :width="ARENA_WIDTH"
          :height="ARENA_HEIGHT"
          class="block w-full touch-none select-none cursor-crosshair"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointerleave="onPointerUp"
        />

        <!-- 破境解锁新武学水墨提示横幅 -->
        <div
          v-if="unlockBannerStyle && phase === 'playing'"
          class="pointer-events-none absolute left-1/2 top-4 z-10 -translate-x-1/2 rounded-full border border-[#c82829] bg-[#f4efe2]/95 px-5 py-1.5 font-serif text-sm font-black text-[#c82829] shadow-lg"
        >
          {{ t('ink.unlockedBanner', { name: t(`ink.styles.${unlockBannerStyle}`) }) }}
        </div>

        <!-- 过关三选一水墨卷轴弹窗 -->
        <div
          v-if="phase === 'scroll_choice'"
          class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-5 bg-zinc-950/75 p-6 backdrop-blur-sm"
        >
          <div class="text-center">
            <h2 class="flex items-center justify-center gap-2 font-serif text-2xl font-black text-[#f6f1e6]">
              <ScrollText class="size-6 text-[#ff6b6b]" />
              {{ t('ink.scrollTitle') }}
            </h2>
            <p class="mt-1 text-xs text-zinc-300">{{ t('ink.scrollSubtitle') }}</p>
          </div>

          <div class="grid w-full max-w-3xl grid-cols-1 gap-4 sm:grid-cols-3">
            <button
              v-for="(scroll, idx) in pendingChoices"
              :key="scroll.id"
              type="button"
              class="group relative flex flex-col items-start gap-3 rounded-xl border-2 border-zinc-800 bg-[#f4efe2] p-5 text-left text-zinc-900 shadow-xl transition-transform hover:-translate-y-1 hover:border-[#c82829] cursor-pointer"
              @click="handleSelectScroll(scroll.id)"
            >
              <div class="flex w-full items-center justify-between">
                <span class="flex size-9 items-center justify-center rounded-md bg-[#c82829] font-serif text-lg font-black text-[#f6f1e6]">
                  {{ scroll.sealChar }}
                </span>
                <kbd class="rounded border border-zinc-400 bg-white/70 px-2 py-0.5 font-mono text-xs font-bold">
                  {{ idx + 1 }}
                </kbd>
              </div>
              <div>
                <h3 class="font-serif text-lg font-extrabold group-hover:text-[#c82829]">
                  {{ scroll.name[currentLocale] }}
                </h3>
                <p class="mt-1 text-xs leading-relaxed text-zinc-700">
                  {{ scroll.desc[currentLocale] }}
                </p>
              </div>
              <span v-if="scrollStacks[scroll.id]" class="mt-auto text-[11px] font-bold text-[#c82829]">
                {{ t('ink.scrollOwned', { n: scrollStacks[scroll.id] }) }}
              </span>
            </button>
          </div>
        </div>

        <!-- Game Over 水墨结算遮罩 -->
        <div
          v-if="phase === 'game_over'"
          class="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-zinc-950/85 p-6 text-center backdrop-blur-sm"
        >
          <h2 class="font-serif text-3xl font-black text-[#f6f1e6]">{{ t('ink.gameOverTitle') }}</h2>
          <p class="text-sm text-zinc-300">{{ t('ink.stageReached', { n: stage }) }} · {{ t('ink.score') }}: {{ score }}</p>
          <Badge v-if="isNewRecord" class="gap-1 bg-[#c82829] text-white">
            <Sparkles class="size-3.5" />
            {{ t('ink.newRecord') }}
          </Badge>
          <Button class="mt-2 bg-[#c82829] text-white hover:bg-[#a61f20]" @click="handleRestart">
            {{ t('ink.playAgain') }}
          </Button>
        </div>
      </div>

      <!-- 底部已获卷轴徽章栏 -->
      <div v-if="ownedScrollList.length > 0" class="flex flex-wrap items-center gap-2 rounded-xl border border-border/60 bg-card/75 px-4 py-2 backdrop-blur-md">
        <ScrollText class="size-4 text-[#c82829]" />
        <Badge
          v-for="item in ownedScrollList"
          :key="item.id"
          variant="secondary"
          class="gap-1 text-xs"
        >
          <span class="font-serif font-bold text-[#c82829]">{{ item.sealChar }}</span>
          <span>{{ item.name[currentLocale] }} ×{{ item.count }}</span>
        </Badge>
      </div>
    </div>
  </GameShell>
</template>
