/**
 * Candy Game Box 根组件
 * 初始化全局主题状态、挂载动态赛博粒子网格背景与路由视图出口。
 */
<script setup lang="ts">
import { onMounted } from 'vue'
import CyberBackground from '@/components/CyberBackground.vue'
import { applyTheme, currentTheme } from '@/core/theme'

onMounted(() => {
  applyTheme(currentTheme.value)
})
</script>

<template>
  <div class="relative min-h-screen bg-background text-foreground transition-colors duration-300">
    <CyberBackground />
    <RouterView />
  </div>
</template>
