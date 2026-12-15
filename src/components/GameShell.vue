/**
 * 通用游戏容器顶栏与壳组件（GameShell）
 * 为所有接入 Candy Game Box 的小游戏提供统一的操作顶栏与体验保障：
 * 1. 返回大厅按钮（自动结算游玩时长）
 * 2. 暂停 / 继续切换与全局暂停遮罩
 * 3. 重新开始按钮
 * 4. 静音快捷切换与操作说明弹窗（读取游戏 meta.controls）
 * 5. 自动统计活跃游玩时间并持久化到本地玩家档案
 */
<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  ArrowLeft,
  HelpCircle,
  Languages,
  Moon,
  Pause,
  Play,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import SoundControlDialog from '@/components/SoundControlDialog.vue'
import { soundEngine } from '@/core/audio'
import { PlayTimeTracker } from '@/core/format'
import type { SupportedLocale } from '@/core/storage'
import { currentTheme, toggleTheme } from '@/core/theme'
import type { GameMeta } from '@/games/types'
import { toggleAppLocale } from '@/i18n'

const props = withDefaults(
  defineProps<{
    meta: GameMeta
    paused?: boolean
    canPause?: boolean
  }>(),
  {
    paused: false,
    canPause: true,
  },
)

const emit = defineEmits<{
  'toggle-pause': []
  restart: []
}>()

const router = useRouter()
const { t, locale } = useI18n()

const currentLocale = computed(() => locale.value as SupportedLocale)
const showControlsDialog = ref(false)
const showSoundDialog = ref(false)
const muted = ref(soundEngine.isMuted())

const playTracker = new PlayTimeTracker()
let flushTimer: ReturnType<typeof setInterval> | null = null

watch(
  () => props.paused,
  (isPaused) => {
    if (isPaused) {
      playTracker.pause()
    } else {
      playTracker.start()
    }
  },
)

onMounted(() => {
  if (!props.paused) {
    playTracker.start()
  }
  // 每 10 秒增量写入一次本地时长，防止用户直接关闭标签页丢失统计
  flushTimer = setInterval(() => {
    playTracker.flush()
  }, 10000)
})

onUnmounted(() => {
  if (flushTimer !== null) {
    clearInterval(flushTimer)
    flushTimer = null
  }
  playTracker.stop()
})

function handleBackToLobby() {
  soundEngine.play('click')
  playTracker.stop()
  void router.push('/')
}

function handleTogglePause() {
  soundEngine.play('click')
  emit('toggle-pause')
}

function handleRestart() {
  soundEngine.play('click')
  emit('restart')
}

function handleToggleTheme() {
  soundEngine.play('click')
  toggleTheme()
}

function handleToggleLocale() {
  soundEngine.play('click')
  toggleAppLocale()
}
</script>

<template>
  <div class="relative z-10 flex min-h-screen flex-col">
    <!-- 通用游戏容器顶栏 -->
    <header class="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-xl">
      <div class="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <!-- 左侧：返回大厅 + 游戏标题 -->
        <div class="flex items-center gap-3">
          <Button variant="outline" size="sm" @click="handleBackToLobby">
            <ArrowLeft class="size-4" />
            <span>{{ t('nav.backToLobby') }}</span>
          </Button>
          <div class="flex items-center gap-2">
            <span
              class="inline-block size-2.5 rounded-full"
              :style="{ backgroundColor: props.meta.cover.accentColor, boxShadow: `0 0 10px ${props.meta.cover.accentColor}` }"
            />
            <h1 class="text-base font-bold tracking-tight sm:text-lg">
              {{ props.meta.name[currentLocale] }}
            </h1>
            <Badge
              v-for="tag in props.meta.tags.slice(0, 2)"
              :key="tag['en-US']"
              variant="secondary"
              class="hidden sm:inline-flex"
            >
              {{ tag[currentLocale] }}
            </Badge>
          </div>
        </div>

        <!-- 右侧：游戏控制与全局设置 -->
        <div class="flex flex-wrap items-center gap-2">
          <Button
            v-if="props.canPause"
            variant="secondary"
            size="sm"
            @click="handleTogglePause"
          >
            <Play v-if="props.paused" class="size-4" />
            <Pause v-else class="size-4" />
            <span>{{ props.paused ? t('gameBar.resume') : t('gameBar.pause') }}</span>
          </Button>

          <Button variant="outline" size="sm" @click="handleRestart">
            <RotateCcw class="size-4" />
            <span class="hidden sm:inline">{{ t('gameBar.restart') }}</span>
          </Button>

          <Button variant="outline" size="sm" @click="showControlsDialog = true; soundEngine.play('click')">
            <HelpCircle class="size-4" />
            <span class="hidden sm:inline">{{ t('gameBar.controls') }}</span>
          </Button>

          <Button
            variant="outline"
            size="icon"
            :title="muted ? t('nav.soundOff') : t('nav.soundOn')"
            @click="showSoundDialog = true; soundEngine.play('click')"
          >
            <VolumeX v-if="muted" class="size-4 text-muted-foreground" />
            <Volume2 v-else class="size-4 text-primary" />
          </Button>

          <Button
            variant="outline"
            size="icon"
            :title="currentTheme === 'dark' ? t('nav.themeLight') : t('nav.themeDark')"
            @click="handleToggleTheme"
          >
            <Sun v-if="currentTheme === 'dark'" class="size-4" />
            <Moon v-else class="size-4" />
          </Button>

          <Button
            variant="outline"
            size="sm"
            @click="handleToggleLocale"
          >
            <Languages class="size-4" />
            <span>{{ currentLocale === 'zh-CN' ? 'EN' : '中文' }}</span>
          </Button>
        </div>
      </div>
    </header>

    <!-- 游戏主舞台插槽 -->
    <main class="relative flex flex-1 flex-col items-center justify-center p-4 sm:p-6">
      <slot />

      <!-- 统一暂停遮罩 -->
      <div
        v-if="props.paused"
        class="absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-background/75 backdrop-blur-md"
      >
        <div class="rounded-2xl border border-border/80 bg-card/95 px-8 py-6 text-center shadow-2xl">
          <p class="mb-4 text-2xl font-extrabold tracking-tight">{{ t('gameBar.pausedOverlay') }}</p>
          <div class="flex items-center justify-center gap-3">
            <Button @click="handleTogglePause">
              <Play class="size-4" />
              <span>{{ t('gameBar.resume') }}</span>
            </Button>
            <Button variant="outline" @click="handleRestart">
              <RotateCcw class="size-4" />
              <span>{{ t('gameBar.restart') }}</span>
            </Button>
          </div>
        </div>
      </div>
    </main>

    <!-- 操作说明弹窗 -->
    <Dialog
      v-model:open="showControlsDialog"
      :title="`${props.meta.name[currentLocale]} · ${t('gameBar.controlsTitle')}`"
      :description="props.meta.description[currentLocale]"
    >
      <div class="flex flex-col gap-2.5 py-2">
        <div
          v-for="(item, idx) in props.meta.controls"
          :key="idx"
          class="flex items-center justify-between gap-4 rounded-xl border border-border/70 bg-muted/40 px-4 py-2.5 text-sm"
        >
          <kbd class="rounded-md border border-border bg-background px-2.5 py-1 font-mono text-xs font-semibold text-primary shadow-xs">
            {{ item.keys[currentLocale] }}
          </kbd>
          <span class="text-right text-muted-foreground">{{ item.action[currentLocale] }}</span>
        </div>
      </div>
      <div class="flex justify-end">
        <Button size="sm" @click="showControlsDialog = false">{{ t('gameBar.close') }}</Button>
      </div>
    </Dialog>

    <!-- 全局音量与静音设置弹窗 -->
    <SoundControlDialog
      v-model:open="showSoundDialog"
      @status-change="muted = $event"
    />
  </div>
</template>
