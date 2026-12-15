/**
 * 赛博糖果游戏卡片组件（GameLobbyCard）
 * 集成 3D 悬停微倾斜（computeTiltTransform）、霓虹流光边框追踪光效、
 * 动态 Canvas 封面缩略图、游戏类型标签、个人最高纪录展示及“开始游戏”按钮。
 */
<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Play, Trophy } from 'lucide-vue-next'
import GameCoverCanvas from '@/components/GameCoverCanvas.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { soundEngine } from '@/core/audio'
import { computeTiltTransform } from '@/core/format'
import type { SupportedLocale } from '@/core/storage'
import type { GameMeta } from '@/games/types'

const props = defineProps<{
  meta: GameMeta
  highScore: number
}>()

const emit = defineEmits<{
  play: [gameId: string]
}>()

const { t, locale } = useI18n()
const currentLocale = computed(() => locale.value as SupportedLocale)

const cardRef = ref<HTMLElement | null>(null)
const isHovered = ref(false)
const tiltStyle = ref('perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)')
const glowX = ref(50)
const glowY = ref(50)

function handleMouseMove(e: MouseEvent) {
  if (!cardRef.value) return
  const rect = cardRef.value.getBoundingClientRect()
  const res = computeTiltTransform(e.clientX, e.clientY, rect, 6.5)
  tiltStyle.value = res.transform
  glowX.value = res.glowX
  glowY.value = res.glowY
}

function handleMouseEnter() {
  isHovered.value = true
  soundEngine.play('hover')
}

function handleMouseLeave() {
  isHovered.value = false
  tiltStyle.value = 'perspective(900px) rotateX(0deg) rotateY(0deg) scale3d(1, 1, 1)'
}

function handlePlay() {
  soundEngine.play('click')
  emit('play', props.meta.id)
}
</script>

<template>
  <article
    ref="cardRef"
    class="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-border/80 bg-card/85 p-5 shadow-lg backdrop-blur-xl transition-[transform,box-shadow,border-color] duration-200 will-change-transform"
    :style="{
      transform: tiltStyle,
      borderColor: isHovered ? props.meta.cover.accentColor : undefined,
      boxShadow: isHovered
        ? `0 18px 40px -15px color-mix(in srgb, ${props.meta.cover.accentColor} 45%, transparent)`
        : undefined,
    }"
    @mousemove="handleMouseMove"
    @mouseenter="handleMouseEnter"
    @mouseleave="handleMouseLeave"
  >
    <!-- 鼠标跟随霓虹流光径向高光 -->
    <div
      class="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
      :style="{
        background: `radial-gradient(280px circle at ${glowX}% ${glowY}%, color-mix(in srgb, ${props.meta.cover.accentColor} 18%, transparent), transparent 70%)`,
      }"
    />

    <div class="relative z-10 flex flex-col gap-4">
      <!-- 动态 Canvas 缩略图 -->
      <GameCoverCanvas :cover="props.meta.cover" />

      <!-- 标题与标签 -->
      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-1.5">
          <Badge
            v-for="tag in props.meta.tags"
            :key="tag['en-US']"
            variant="secondary"
            class="text-[11px]"
          >
            {{ tag[currentLocale] }}
          </Badge>
        </div>

        <h3 class="text-lg font-extrabold tracking-tight text-foreground">
          {{ props.meta.name[currentLocale] }}
        </h3>

        <p class="line-clamp-2 min-h-10 text-xs leading-relaxed text-muted-foreground">
          {{ props.meta.description[currentLocale] }}
        </p>
      </div>
    </div>

    <!-- 底部最高纪录与开始按钮 -->
    <div class="relative z-10 mt-5 flex items-center justify-between gap-3 border-t border-border/60 pt-4">
      <div class="flex items-center gap-2 text-xs">
        <Trophy class="size-4 text-[var(--candy-yellow)]" />
        <div class="flex flex-col">
          <span class="text-[11px] text-muted-foreground">{{ t('lobby.bestRecord') }}</span>
          <span class="font-mono font-bold text-foreground">
            {{ props.highScore > 0 ? `${props.highScore} ${props.meta.scoreUnit[currentLocale]}` : t('lobby.noRecord') }}
          </span>
        </div>
      </div>

      <Button
        size="sm"
        class="gap-1.5 font-semibold shadow-md"
        :style="{
          background: `linear-gradient(135deg, ${props.meta.cover.accentColor}, ${props.meta.cover.secondaryColor})`,
          color: '#0b0b16',
        }"
        @click="handlePlay"
      >
        <Play class="size-3.5 fill-current" />
        <span>{{ t('lobby.playNow') }}</span>
      </Button>
    </div>
  </article>
</template>
