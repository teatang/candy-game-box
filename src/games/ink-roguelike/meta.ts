/**
 * 《水墨肉鸽》游戏元数据配置
 * 定义游戏 ID、中英文名称、标签、操作按键说明、最高分存储键与封面主题。
 */
import type { GameMeta } from '@/games/types'

export const inkRoguelikeMeta: GameMeta = {
  id: 'ink-roguelike',
  name: {
    'zh-CN': '水墨肉鸽',
    'en-US': 'Ink & Wash Roguelike',
  },
  description: {
    'zh-CN': '宣纸丹青与朱砂印章交织的动作闯关肉鸽，挥毫剑气、墨影冲刺，三选一水墨卷轴筑梦无双。',
    'en-US': 'Traditional Chinese ink-wash action roguelike with sword qi slashes, invulnerable ink dashes, and 3-choice scroll blessings.',
  },
  tags: [
    { 'zh-CN': '动作肉鸽', 'en-US': 'Roguelike' },
    { 'zh-CN': '水墨国风', 'en-US': 'Ink Art' },
  ],
  controls: [
    {
      keys: { 'zh-CN': 'W A S D / 方向键', 'en-US': 'W A S D / Arrows' },
      action: { 'zh-CN': '控制水墨剑客移动', 'en-US': 'Move the ink swordsman' },
    },
    {
      keys: { 'zh-CN': '自动御剑 / 鼠标左键', 'en-US': 'Auto / Mouse Click' },
      action: { 'zh-CN': '默认自动索敌挥砍，按住鼠标可手动指定方向（Q 键切换自动/手动）', 'en-US': 'Auto-targets nearest enemy by default; hold mouse for manual aim (Q toggles)' },
    },
    {
      keys: { 'zh-CN': '关卡升级解锁', 'en-US': 'Stage Unlock' },
      action: { 'zh-CN': '随关卡推进依次解锁快剑/墨阵/长枪/落雷，所有已解锁招式同时齐发', 'en-US': 'Unlock Sword/Ring/Spear/Thunder across stages; all unlocked arts fire simultaneously' },
    },
    {
      keys: { 'zh-CN': 'R 键', 'en-US': 'R Key' },
      action: { 'zh-CN': '充能满 100% 释放绝技「墨莲破阵」清屏破弹', 'en-US': 'Cast Ink Lotus Ultimate at 100% charge' },
    },
    {
      keys: { 'zh-CN': 'Space', 'en-US': 'Space' },
      action: { 'zh-CN': '墨影冲刺（附带短暂无敌帧）', 'en-US': 'Ink dash with invulnerability frames' },
    },
    {
      keys: { 'zh-CN': '1 / 2 / 3 或点击卷轴', 'en-US': '1 / 2 / 3 or Click' },
      action: { 'zh-CN': '过关后三选一水墨卷轴祝福', 'en-US': 'Choose 1 of 3 scroll blessings' },
    },
  ],
  highScoreKey: 'ink_roguelike_best',
  scoreUnit: {
    'zh-CN': '关',
    'en-US': 'stages',
  },
  cover: {
    accentColor: '#c82829',
    secondaryColor: '#f59e0b',
    pattern: 'ink',
  },
  order: 3,
}
