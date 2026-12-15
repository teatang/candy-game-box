/**
 * 国际化（vue-i18n）配置模块
 * 支持中文（zh-CN）与英文（en-US）实时无缝切换，并自动同步保存至 localStorage。
 */

import { createI18n } from 'vue-i18n'
import { type SupportedLocale, storage } from '@/core/storage'
import en from './en'
import zh from './zh'

/** 全局 i18n 实例 */
export const i18n = createI18n({
  legacy: false,
  locale: storage.getLocale(),
  fallbackLocale: 'zh-CN',
  messages: {
    'zh-CN': zh,
    'en-US': en,
  },
})

/**
 * 切换当前界面语言并持久化
 * @param locale 目标语言代码
 */
export function setAppLocale(locale: SupportedLocale): void {
  i18n.global.locale.value = locale
  storage.setLocale(locale)
  if (typeof document !== 'undefined') {
    document.documentElement.lang = locale
  }
}

/**
 * 在中英文之间快速切换
 * @returns 切换后的语言代码
 */
export function toggleAppLocale(): SupportedLocale {
  const next: SupportedLocale = i18n.global.locale.value === 'zh-CN' ? 'en-US' : 'zh-CN'
  setAppLocale(next)
  return next
}
