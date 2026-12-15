/**
 * 《星际物理桌球》游戏元数据配置
 * 定义游戏 ID、中英文名称、标签、操作按键说明、最高分存储键与封面主题。
 */
import type { GameMeta } from '@/games/types'

export const cosmicBilliardsMeta: GameMeta = {
  id: 'cosmic-billiards',
  name: {
    'zh-CN': '星际物理桌球',
    'en-US': 'Cosmic Billiards',
  },
  description: {
    'zh-CN': '2D 刚体碰撞物理引擎打造经典 8 球模式，实时预测折射虚线，支持单人清台与双人同屏对战。',
    'en-US': 'Classic 8-ball powered by a 2D rigid-body physics engine with refraction aim lines and solo/versus modes.',
  },
  tags: [
    { 'zh-CN': '物理碰撞', 'en-US': 'Physics' },
    { 'zh-CN': '单/双人', 'en-US': '1P / 2P' },
  ],
  controls: [
    {
      keys: { 'zh-CN': '鼠标 / 触屏拖拽', 'en-US': 'Mouse / Touch Drag' },
      action: { 'zh-CN': '拉线蓄力并瞄准折射预测线，松手击球', 'en-US': 'Drag to aim & charge shot, release to strike' },
    },
    {
      keys: { 'zh-CN': '力度滑块 / 微调按钮', 'en-US': 'Power Bar / Fine Angle' },
      action: { 'zh-CN': '精细调整击球角度与出杆力度', 'en-US': 'Fine-tune cue angle and shot power' },
    },
    {
      keys: { 'zh-CN': '点击台面（犯规后）', 'en-US': 'Click Table (After Foul)' },
      action: { 'zh-CN': '自由放置白球位置', 'en-US': 'Place cue ball freely after scratch' },
    },
  ],
  highScoreKey: 'cosmic_billiards_best',
  scoreUnit: {
    'zh-CN': '分',
    'en-US': 'pts',
  },
  cover: {
    accentColor: '#00f0ff',
    secondaryColor: '#ffe600',
    pattern: 'billiards',
  },
  order: 2,
}
