/**
 * Vue Router 路由配置模块
 * 自动从 gameRegistry 读取所有已注册游戏并挂载至 `/play/<game-id>` 路由，
 * 首页 `/` 指向游戏大厅，未匹配路径自动回退至首页大厅。
 */

import { createRouter, createWebHashHistory } from 'vue-router'
import { gameRegistry } from '@/games/registry'
import LobbyView from '@/views/LobbyView.vue'

/**
 * 构建完整路由表
 * 使用 Hash 模式（createWebHashHistory）确保任意静态文件服务器或 GitHub Pages 部署刷新不 404。
 */
export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      name: 'lobby',
      component: LobbyView,
    },
    ...gameRegistry.buildRoutes(),
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
})
