/**
 * Candy Game Box 应用主入口
 * 装配 Vue 3 根实例、Router 路由、i18n 国际化与全局赛博糖果样式表。
 */
import { createApp } from 'vue'
import App from './App.vue'
import { i18n } from './i18n'
import { router } from './router'
import './style.css'

const app = createApp(App)

app.use(router)
app.use(i18n)
app.mount('#app')
