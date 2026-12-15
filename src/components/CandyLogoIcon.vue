/**
 * Candy Game Box 定制品牌图标组件（CandyLogoIcon）
 * 采用“赛博糖果包装 × 迷你街机手柄”双关造型，与浏览器 favicon.svg 保持完全一致的视觉标识。
 */
<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { useId } from 'vue'
import { cn } from '@/lib/utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()

// 使用组件唯一 ID 防止页面同时出现多个 SVG 实例时 defs 渐变 ID 冲突
const uid = useId()
</script>

<template>
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    :class="cn('size-12 shrink-0 select-none', props.class)"
    aria-hidden="true"
  >
    <defs>
      <linearGradient :id="`${uid}-bg`" x1="6" y1="6" x2="58" y2="58" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#1c0f38" />
        <stop offset="100%" stop-color="#0b081a" />
      </linearGradient>
      <linearGradient :id="`${uid}-border`" x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ff3e9d" />
        <stop offset="50%" stop-color="#b84dff" />
        <stop offset="100%" stop-color="#00f0ff" />
      </linearGradient>
      <linearGradient :id="`${uid}-body`" x1="16" y1="18" x2="48" y2="46" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stop-color="#ff3e9d" />
        <stop offset="52%" stop-color="#8b5cf6" />
        <stop offset="100%" stop-color="#00f0ff" />
      </linearGradient>
    </defs>

    <!-- 深色赛博圆角底板 + 霓虹渐变描边 -->
    <rect
      x="3"
      y="3"
      width="58"
      height="58"
      rx="16"
      :fill="`url(#${uid}-bg)`"
      :stroke="`url(#${uid}-border)`"
      stroke-width="3"
    />

    <!-- 左侧糖果包装纸蝴蝶翼 -->
    <path d="M16 26 L7 20 C5.5 24 5.5 40 7 44 L16 38 Z" fill="#ff3e9d" opacity="0.92" />
    <path d="M16 29 L9 25 L9 39 L16 35 Z" fill="#ffd1e8" opacity="0.35" />

    <!-- 右侧糖果包装纸蝴蝶翼 -->
    <path d="M48 26 L57 20 C58.5 24 58.5 40 57 44 L48 38 Z" fill="#00f0ff" opacity="0.92" />
    <path d="M48 29 L55 25 L55 39 L48 35 Z" fill="#e0fcff" opacity="0.35" />

    <!-- 中央糖果游戏盒主体 -->
    <rect x="14" y="18" width="36" height="28" rx="11" :fill="`url(#${uid}-body)`" />
    <rect x="17" y="21" width="30" height="22" rx="8.5" fill="#120b24" fill-opacity="0.88" />

    <!-- 顶部糖果玻璃高光条 -->
    <path d="M21 20.5 H43" stroke="#ffffff" stroke-width="2" stroke-linecap="round" opacity="0.55" />

    <!-- 左侧街机十字方向键 (D-Pad) -->
    <path d="M25 27 V37 M20 32 H30" stroke="#00f0ff" stroke-width="3.2" stroke-linecap="round" />

    <!-- 右侧双糖果动作按键 -->
    <circle cx="40.5" cy="29.5" r="2.7" fill="#ffe600" />
    <circle cx="36.5" cy="34.8" r="2.7" fill="#ff3e9d" />
  </svg>
</template>
