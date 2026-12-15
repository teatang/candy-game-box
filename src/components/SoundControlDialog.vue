/**
 * 全局音效控制弹窗组件（SoundControlDialog）
 * 集成 shadcn-vue Dialog、Switch 与 Slider，支持静音开关、全局音量滑块调节及即时测试音效反馈。
 */
<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Volume2, VolumeX } from 'lucide-vue-next'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { soundEngine } from '@/core/audio'

const props = defineProps<{
  open: boolean
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  'status-change': [muted: boolean]
}>()

const { t } = useI18n()
const muted = ref(soundEngine.isMuted())
const volumePercent = ref(Math.round(soundEngine.getVolume() * 100))

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      muted.value = soundEngine.isMuted()
      volumePercent.value = Math.round(soundEngine.getVolume() * 100)
    }
  },
)

const soundEnabled = computed({
  get: () => !muted.value,
  set: (val: boolean) => {
    muted.value = !val
    soundEngine.setMuted(!val)
    emit('status-change', muted.value)
    if (val) {
      soundEngine.play('click')
    }
  },
})

function handleVolumeChange(val: number) {
  volumePercent.value = val
  soundEngine.setVolume(val / 100)
  if (val > 0 && muted.value) {
    muted.value = false
    soundEngine.setMuted(false)
    emit('status-change', false)
  }
}

function handleTestSound() {
  soundEngine.play('tetris')
}
</script>

<template>
  <Dialog
    :open="props.open"
    :title="t('audio.title')"
    :description="t('audio.subtitle')"
    @update:open="emit('update:open', $event)"
  >
    <div class="flex flex-col gap-5 py-2">
      <div class="flex items-center justify-between rounded-xl border border-border/70 bg-muted/40 px-4 py-3">
        <div class="flex items-center gap-3">
          <VolumeX v-if="muted" class="size-5 text-muted-foreground" />
          <Volume2 v-else class="size-5 text-primary" />
          <div>
            <p class="text-sm font-semibold">{{ t('audio.masterSwitch') }}</p>
            <p class="text-xs text-muted-foreground">
              {{ muted ? t('nav.soundOff') : t('nav.soundOn') }}
            </p>
          </div>
        </div>
        <Switch v-model="soundEnabled" />
      </div>

      <div class="flex flex-col gap-2.5 rounded-xl border border-border/70 bg-muted/40 px-4 py-3">
        <div class="flex items-center justify-between text-sm">
          <span class="font-semibold">{{ t('nav.volume') }}</span>
          <span class="font-mono text-xs text-primary">{{ volumePercent }}%</span>
        </div>
        <Slider
          :model-value="volumePercent"
          :min="0"
          :max="100"
          :step="1"
          :disabled="muted"
          @update:model-value="handleVolumeChange"
        />
      </div>

      <div class="flex justify-end gap-2">
        <Button variant="secondary" size="sm" :disabled="muted || volumePercent === 0" @click="handleTestSound">
          {{ t('audio.testSound') }}
        </Button>
        <Button size="sm" @click="emit('update:open', false)">
          {{ t('gameBar.close') }}
        </Button>
      </div>
    </div>
  </Dialog>
</template>
