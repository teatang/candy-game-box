import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'

/**
 * Vite 构建与开发服务器配置
 * 集成 Vue 3 单文件组件支持、Tailwind CSS v4 插件以及 `@/` 路径别名。
 */
export default defineConfig({
  // 使用相对路径 base，确保部署至 GitHub Pages 子路径或自定义域名时资源均可正常加载
  base: './',
  plugins: [vue(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
