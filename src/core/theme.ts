/**
 * 全局主题管理模块
 * 维护「深色赛博糖果（dark）」与「亮色糖果（light）」切换逻辑，同步更新 DOM 根节点 class 与本地存储。
 */

import { ref } from 'vue'
import { type ThemeMode, storage } from './storage'

/** 全局响应式主题状态 */
export const currentTheme = ref<ThemeMode>(storage.getTheme())

/**
 * 将指定主题应用到 HTML 根元素并持久化
 * @param theme 目标主题模式
 */
export function applyTheme(theme: ThemeMode): void {
  currentTheme.value = theme
  storage.setTheme(theme)
  if (typeof document !== 'undefined') {
    const root = document.documentElement
    if (theme === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
  }
}

/**
 * 在深色与亮色主题之间切换
 * @returns 切换后的新主题
 */
export function toggleTheme(): ThemeMode {
  const next: ThemeMode = currentTheme.value === 'dark' ? 'light' : 'dark'
  applyTheme(next)
  return next
}
