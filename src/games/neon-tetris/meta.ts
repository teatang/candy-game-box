/**
 * 《霓虹俄罗斯方块》游戏元数据配置
 * 定义游戏 ID、中英文名称、标签、操作按键说明、最高分存储键与封面主题。
 */
import type { GameMeta } from '@/games/types'

export const neonTetrisMeta: GameMeta = {
  id: 'neon-tetris',
  name: {
    'zh-CN': '霓虹俄罗斯方块',
    'en-US': 'Neon Tetris',
  },
  description: {
    'zh-CN': '标准 10×20 霓虹网格，支持 SRS 超级旋转踢墙、幽灵落点、Hold 暂存与四消粒子爆炸。',
    'en-US': 'Classic 10×20 neon grid with SRS wall kicks, ghost piece, Hold slot, and Tetris particle bursts.',
  },
  tags: [
    { 'zh-CN': '益智消除', 'en-US': 'Puzzle' },
    { 'zh-CN': 'SRS 规则', 'en-US': 'SRS' },
  ],
  controls: [
    {
      keys: { 'zh-CN': '← / → 或 A / D', 'en-US': '← / → or A / D' },
      action: { 'zh-CN': '左右移动方块', 'en-US': 'Move piece left / right' },
    },
    {
      keys: { 'zh-CN': '↑ / X', 'en-US': '↑ / X' },
      action: { 'zh-CN': '顺时针旋转（含 SRS 踢墙）', 'en-US': 'Rotate clockwise (SRS kick)' },
    },
    {
      keys: { 'zh-CN': 'Z', 'en-US': 'Z' },
      action: { 'zh-CN': '逆时针旋转', 'en-US': 'Rotate counter-clockwise' },
    },
    {
      keys: { 'zh-CN': '↓ / S', 'en-US': '↓ / S' },
      action: { 'zh-CN': '软降加速下落', 'en-US': 'Soft drop' },
    },
    {
      keys: { 'zh-CN': 'Space', 'en-US': 'Space' },
      action: { 'zh-CN': '硬降直接锁定', 'en-US': 'Hard drop' },
    },
    {
      keys: { 'zh-CN': 'C', 'en-US': 'C' },
      action: { 'zh-CN': 'Hold 暂存 / 交换方块', 'en-US': 'Hold / swap piece' },
    },
  ],
  highScoreKey: 'neon_tetris_best',
  scoreUnit: {
    'zh-CN': '分',
    'en-US': 'pts',
  },
  cover: {
    accentColor: '#ff3e9d',
    secondaryColor: '#00f0ff',
    pattern: 'tetris',
  },
  order: 1,
}
