/**
 * shadcn-vue 滑块组件（Slider）
 * 基于 reka-ui SliderPrimitive 构建，用于全局音效音量平滑调节。
 */
<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { SliderRange, SliderRoot, SliderThumb, SliderTrack } from 'reka-ui'
import { cn } from '@/lib/utils'

const props = withDefaults(
  defineProps<{
    modelValue: number
    min?: number
    max?: number
    step?: number
    disabled?: boolean
    class?: HTMLAttributes['class']
  }>(),
  {
    min: 0,
    max: 100,
    step: 1,
    disabled: false,
  },
)

const emit = defineEmits<{
  'update:modelValue': [value: number]
}>()

const arrayValue = computed(() => [props.modelValue])

function onUpdate(val: number[] | undefined) {
  if (val && val.length > 0) {
    emit('update:modelValue', val[0])
  }
}
</script>

<template>
  <SliderRoot
    :model-value="arrayValue"
    :min="props.min"
    :max="props.max"
    :step="props.step"
    :disabled="props.disabled"
    :class="cn('relative flex w-full touch-none select-none items-center', props.class)"
    @update:model-value="onUpdate"
  >
    <SliderTrack class="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
      <SliderRange class="absolute h-full bg-gradient-to-r from-[var(--candy-pink)] to-[var(--candy-cyan)]" />
    </SliderTrack>
    <SliderThumb
      class="block size-4 rounded-full border-2 border-primary bg-background shadow-md transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus:ring-ring cursor-pointer"
    />
  </SliderRoot>
</template>
