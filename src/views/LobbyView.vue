/**
 * Candy Game Box 游戏大厅首页视图（LobbyView）
 * 展示动态渐变品牌标题、全局音量/主题/语言控制栏、本地玩家档案卡片（可编辑昵称、累计时长、最高分总览），
 * 以及从 gameRegistry 动态加载的游戏卡片网格与赛博磨砂“敬请期待”占位卡片。
 */
<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  Check,
  Clock,
  Edit3,
  Gamepad2,
  Languages,
  Moon,
  Sparkles,
  Sun,
  Trophy,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-vue-next'
import CandyLogoIcon from '@/components/CandyLogoIcon.vue'
import GameLobbyCard from '@/components/GameLobbyCard.vue'
import SoundControlDialog from '@/components/SoundControlDialog.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { soundEngine } from '@/core/audio'
import { formatPlayTime } from '@/core/format'
import { type SupportedLocale, storage } from '@/core/storage'
import { currentTheme, toggleTheme } from '@/core/theme'
import { gameRegistry } from '@/games/registry'
import { toggleAppLocale } from '@/i18n'

const router = useRouter()
const { t, locale } = useI18n()

const currentLocale = computed(() => locale.value as SupportedLocale)
const games = computed(() => gameRegistry.getAllMeta())

const profile = ref(storage.getProfile())
const highScores = ref<Record<string, number>>(storage.getAllHighScores())
const muted = ref(soundEngine.isMuted())
const showSoundDialog = ref(false)

const isEditingNickname = ref(false)
const nicknameDraft = ref(profile.value.nickname)

function refreshLocalStats() {
  profile.value = storage.getProfile()
  highScores.value = storage.getAllHighScores()
}

onMounted(() => {
  refreshLocalStats()
})

const formattedTotalTime = computed(() =>
  formatPlayTime(profile.value.totalPlaySeconds, currentLocale.value),
)

function startEditNickname() {
  soundEngine.play('click')
  nicknameDraft.value = profile.value.nickname
  isEditingNickname.value = true
}

function saveNickname() {
  soundEngine.play('click')
  profile.value = storage.setNickname(nicknameDraft.value)
  isEditingNickname.value = false
}

function cancelEditNickname() {
  soundEngine.play('click')
  isEditingNickname.value = false
}

function handleToggleTheme() {
  soundEngine.play('click')
  toggleTheme()
}

function handleToggleLocale() {
  soundEngine.play('click')
  toggleAppLocale()
}

function handleLaunchGame(gameId: string) {
  void router.push(`/play/${gameId}`)
}
</script>

<template>
  <main class="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col gap-8 px-4 py-8 sm:px-6 lg:px-8">
    <!-- 顶部品牌标题与全局控制栏 -->
    <header class="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/70 bg-card/75 px-5 py-4 shadow-lg backdrop-blur-xl">
      <div class="flex items-center gap-3.5">
        <CandyLogoIcon class="size-12 rounded-2xl shadow-lg neon-glow-pink transition-transform duration-300 hover:scale-105" />
        <div>
          <h1 class="candy-gradient-text text-2xl font-black tracking-tight sm:text-3xl">
            {{ t('app.title') }}
          </h1>
          <p class="text-xs text-muted-foreground sm:text-sm">
            {{ t('app.subtitle') }}
          </p>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" @click="handleToggleLocale">
          <Languages class="size-4" />
          <span>{{ currentLocale === 'zh-CN' ? 'English' : '简体中文' }}</span>
        </Button>

        <Button variant="outline" size="sm" @click="handleToggleTheme">
          <Sun v-if="currentTheme === 'dark'" class="size-4 text-[var(--candy-yellow)]" />
          <Moon v-else class="size-4 text-[var(--candy-purple)]" />
          <span>{{ currentTheme === 'dark' ? t('nav.themeLight') : t('nav.themeDark') }}</span>
        </Button>

        <Button variant="outline" size="sm" @click="showSoundDialog = true; soundEngine.play('click')">
          <VolumeX v-if="muted" class="size-4 text-muted-foreground" />
          <Volume2 v-else class="size-4 text-primary" />
          <span>{{ muted ? t('nav.soundOff') : t('nav.soundOn') }}</span>
        </Button>
      </div>
    </header>

    <!-- 本地玩家档案与战绩总览卡片 -->
    <section aria-label="Player Profile">
      <Card class="relative overflow-hidden border-border/70 bg-card/80 p-5 backdrop-blur-xl sm:p-6">
        <div class="flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <!-- 玩家基本信息与昵称编辑 -->
          <div class="flex flex-wrap items-center gap-4">
            <div class="flex size-14 items-center justify-center rounded-2xl border border-primary/40 bg-primary/15 text-primary">
              <User class="size-7" />
            </div>

            <div class="flex flex-col gap-1.5">
              <div class="flex items-center gap-2">
                <span class="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  {{ t('lobby.playerProfile') }}
                </span>
                <Badge variant="outline" class="gap-1 border-primary/40 text-[11px] text-primary">
                  <Clock class="size-3" />
                  {{ t('lobby.totalPlayTime') }}: {{ formattedTotalTime }}
                </Badge>
              </div>

              <div v-if="!isEditingNickname" class="flex items-center gap-2">
                <span class="text-xl font-extrabold tracking-tight">{{ profile.nickname }}</span>
                <Button variant="ghost" size="icon" class="size-7" :title="t('lobby.editNickname')" @click="startEditNickname">
                  <Edit3 class="size-3.5" />
                </Button>
              </div>

              <form v-else class="flex items-center gap-2" @submit.prevent="saveNickname">
                <Input v-model="nicknameDraft" :maxlength="24" class="h-8 w-44" />
                <Button type="submit" size="sm" class="h-8 px-2.5">
                  <Check class="size-3.5" />
                </Button>
                <Button type="button" variant="ghost" size="sm" class="h-8 px-2.5" @click="cancelEditNickname">
                  <X class="size-3.5" />
                </Button>
              </form>
            </div>
          </div>

          <!-- 各游戏最高分汇总栏 -->
          <div class="flex flex-col gap-2">
            <div class="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Trophy class="size-3.5 text-[var(--candy-yellow)]" />
              <span>{{ t('lobby.highScoreSummary') }}</span>
            </div>
            <div class="flex flex-wrap gap-2.5">
              <div
                v-for="game in games"
                :key="game.id"
                class="flex items-center gap-2 rounded-xl border border-border/70 bg-muted/45 px-3 py-1.5 text-xs"
              >
                <span
                  class="inline-block size-2 rounded-full"
                  :style="{ backgroundColor: game.cover.accentColor }"
                />
                <span class="text-muted-foreground">{{ game.name[currentLocale] }}</span>
                <span class="font-mono font-bold text-foreground">
                  {{ highScores[game.highScoreKey] ?? 0 }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </section>

    <!-- 精选游戏卡片网格 -->
    <section class="flex flex-1 flex-col gap-5">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-xl font-extrabold tracking-tight sm:text-2xl">
            {{ t('lobby.gamesSectionTitle') }}
          </h2>
          <p class="text-xs text-muted-foreground sm:text-sm">
            {{ t('lobby.gamesSectionDesc') }}
          </p>
        </div>
        <Badge variant="secondary" class="px-3 py-1 text-xs">
          {{ t('lobby.registeredCount', { count: games.length }) }}
        </Badge>
      </div>

      <div class="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
        <!-- 已注册游戏卡片 -->
        <GameLobbyCard
          v-for="game in games"
          :key="game.id"
          :meta="game"
          :high-score="highScores[game.highScoreKey] ?? 0"
          @play="handleLaunchGame"
        />

        <!-- 赛博磨砂占位卡片 1 -->
        <div class="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-dashed border-border/80 bg-card/45 p-5 backdrop-blur-md">
          <div class="flex flex-col gap-4">
            <div class="flex h-36 items-center justify-center rounded-xl border border-border/50 bg-gradient-to-br from-primary/10 via-transparent to-secondary/20">
              <Sparkles class="size-10 animate-pulse text-primary/70" />
            </div>
            <div class="flex flex-col gap-2">
              <Badge variant="outline" class="w-fit text-[11px]">{{ t('lobby.comingSoonTag') }}</Badge>
              <h3 class="text-lg font-bold text-foreground/85">{{ t('lobby.comingSoonTitle') }}</h3>
              <p class="text-xs leading-relaxed text-muted-foreground">{{ t('lobby.comingSoonDesc') }}</p>
            </div>
          </div>
        </div>

        <!-- 赛博磨砂占位卡片 2 -->
        <div class="relative flex flex-col justify-between overflow-hidden rounded-2xl border border-dashed border-border/80 bg-card/45 p-5 backdrop-blur-md">
          <div class="flex flex-col gap-4">
            <div class="flex h-36 items-center justify-center rounded-xl border border-border/50 bg-gradient-to-br from-secondary/15 via-transparent to-accent/20">
              <Gamepad2 class="size-10 text-muted-foreground/60" />
            </div>
            <div class="flex flex-col gap-2">
              <Badge variant="outline" class="w-fit text-[11px]">{{ t('lobby.comingSoonTag') }}</Badge>
              <h3 class="text-lg font-bold text-foreground/85">{{ t('lobby.comingSoonTitle2') }}</h3>
              <p class="text-xs leading-relaxed text-muted-foreground">{{ t('lobby.comingSoonDesc2') }}</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <!-- 页脚 -->
    <footer class="border-t border-border/50 pt-5 text-center text-xs text-muted-foreground">
      <span>Candy Game Box · {{ t('app.description') }} · {{ t('app.footerLicense') }}</span>
    </footer>

    <!-- 全局音量设置弹窗 -->
    <SoundControlDialog
      v-model:open="showSoundDialog"
      @status-change="muted = $event"
    />
  </main>
</template>

<style scoped>
.candy-gradient-text {
  background: linear-gradient(
    90deg,
    var(--candy-pink) 0%,
    var(--candy-purple) 35%,
    var(--candy-cyan) 70%,
    var(--candy-pink) 100%
  );
  background-size: 200% auto;
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  animation: candy-flow 5s linear infinite;
}

@keyframes candy-flow {
  0% {
    background-position: 0% center;
  }
  100% {
    background-position: 200% center;
  }
}
</style>
