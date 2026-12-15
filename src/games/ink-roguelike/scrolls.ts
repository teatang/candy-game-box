/**
 * 《水墨肉鸽》卷轴祝福系统与战斗数值计算模块（纯函数）
 * 负责：
 * - 定义 8 种国风水墨卷轴配置及抽取权重（含御剑护体、墨雷引）
 * - 加权不重复抽取 3 选 1 卷轴（rollScrollChoices）
 * - 将卷轴堆叠层数聚合计算为玩家战斗属性（computePlayerStats）
 * - 统一伤害公式计算（calculateDamage，含暴击判定）
 */

import type { PlayerComputedStats, ScrollDefinition, ScrollId } from './types'

export const SCROLL_CATALOG: readonly ScrollDefinition[] = [
  {
    id: 'thousand_swords',
    name: { 'zh-CN': '万剑归宗', 'en-US': 'Myriad Swords' },
    desc: { 'zh-CN': '飞剑/剑轮/墨雷数量 +1，长枪气浪更宽', 'en-US': '+1 sword/chakram/thunder bolt & wider spear wave' },
    weight: 100,
    maxStacks: 5,
    sealChar: '剑',
  },
  {
    id: 'heavy_ink',
    name: { 'zh-CN': '浓墨重彩', 'en-US': 'Heavy Ink' },
    desc: { 'zh-CN': '所有攻击范围 +22%，伤害 +15%，附带墨滞减速', 'en-US': '+22% attack range, +15% dmg, ink slow on hit' },
    weight: 95,
    maxStacks: 4,
    sealChar: '墨',
  },
  {
    id: 'cinnabar_seal',
    name: { 'zh-CN': '朱砂印记', 'en-US': 'Cinnabar Seal' },
    desc: { 'zh-CN': '暴击率 +16%，暴击触发朱砂范围爆炸', 'en-US': '+16% crit chance; crits trigger AoE blast' },
    weight: 95,
    maxStacks: 4,
    sealChar: '砂',
  },
  {
    id: 'snow_step',
    name: { 'zh-CN': '踏雪无痕', 'en-US': 'Snow Step' },
    desc: { 'zh-CN': '移动速度 +14%，墨影冲刺冷却缩短 20%', 'en-US': '+14% move speed, -20% dash cooldown' },
    weight: 90,
    maxStacks: 4,
    sealChar: '影',
  },
  {
    id: 'ink_recovery',
    name: { 'zh-CN': '丹青回春', 'en-US': 'Vitality Wash' },
    desc: { 'zh-CN': '立即回复 35 点气血，并提升生命上限 +20', 'en-US': 'Heal 35 HP and gain +20 Max HP' },
    weight: 85,
    maxStacks: 5,
    sealChar: '生',
  },
  {
    id: 'sword_heart',
    name: { 'zh-CN': '剑心通明', 'en-US': 'Sword Heart' },
    desc: { 'zh-CN': '攻击频率 +16%，基础剑气伤害 +22%', 'en-US': '+16% attack speed and +22% base damage' },
    weight: 100,
    maxStacks: 5,
    sealChar: '心',
  },
  {
    id: 'orbit_swords',
    name: { 'zh-CN': '御剑护体', 'en-US': 'Orbiting Blades' },
    desc: { 'zh-CN': '召唤 +2 把灵剑环绕护体，自动斩伤近敌并击落弹幕', 'en-US': '+2 orbiting spirit blades that slice foes & block orbs' },
    weight: 90,
    maxStacks: 3,
    sealChar: '御',
  },
  {
    id: 'thunder_resonance',
    name: { 'zh-CN': '墨雷引', 'en-US': 'Ink Thunder' },
    desc: { 'zh-CN': '每 3 次攻击附带天降墨雷，绝技充能速度 +35%', 'en-US': 'Every 3rd attack calls ink lightning; +35% ultimate charge' },
    weight: 88,
    maxStacks: 3,
    sealChar: '雷',
  },
]

/**
 * 基于加权随机轮盘赌算法，从尚未达到满层的卷轴中抽取至多 `count` 张不重复祝福
 * 原理：每次从候选池总权重中按随机点落点命中一项，随后将其从候选池移除，保证 3 选 1 绝不重复。
 */
export function rollScrollChoices(
  ownedStacks: Partial<Record<ScrollId, number>>,
  count = 3,
  rng: () => number = Math.random,
): ScrollDefinition[] {
  const pool = SCROLL_CATALOG.filter(
    (item) => (ownedStacks[item.id] ?? 0) < item.maxStacks,
  )
  const picked: ScrollDefinition[] = []
  const available = [...pool]

  while (picked.length < count && available.length > 0) {
    const totalWeight = available.reduce((sum, item) => sum + item.weight, 0)
    let target = rng() * totalWeight
    let chosenIdx = available.length - 1

    for (let i = 0; i < available.length; i++) {
      target -= available[i].weight
      if (target <= 0) {
        chosenIdx = i
        break
      }
    }

    picked.push(available[chosenIdx])
    available.splice(chosenIdx, 1)
  }

  return picked
}

/**
 * 根据已获得的卷轴层数映射，聚合计算水墨剑客当前全套战斗属性
 */
export function computePlayerStats(stacks: Partial<Record<ScrollId, number>>): PlayerComputedStats {
  const swords = stacks.thousand_swords ?? 0
  const heavy = stacks.heavy_ink ?? 0
  const cinnabar = stacks.cinnabar_seal ?? 0
  const snow = stacks.snow_step ?? 0
  const heart = stacks.sword_heart ?? 0
  const orbit = stacks.orbit_swords ?? 0
  const thunder = stacks.thunder_resonance ?? 0

  return {
    moveSpeed: 215 * (1 + snow * 0.14),
    dashCooldownSec: Math.max(0.45, 1.35 * Math.pow(0.8, snow)),
    slashRadius: 84 * (1 + heavy * 0.22),
    slashArcRad: Math.min(Math.PI * 1.15, Math.PI * 0.72 + heavy * 0.12),
    attackCooldownSec: Math.max(0.16, 0.42 * Math.pow(0.86, heart)),
    baseDamage: Math.round(24 * (1 + heart * 0.22 + heavy * 0.15)),
    swordCount: 1 + swords,
    critChance: Math.min(0.85, 0.12 + cinnabar * 0.16),
    critExplosionDamage: cinnabar > 0 ? Math.round(18 + cinnabar * 14) : 0,
    critExplosionRadius: cinnabar > 0 ? 75 + cinnabar * 14 : 0,
    slowFactor: heavy > 0 ? Math.max(0.35, 0.65 - heavy * 0.08) : 1,
    slowDurationSec: heavy > 0 ? 1.8 + heavy * 0.4 : 0,
    orbitSwordCount: orbit * 2,
    thunderTriggerEvery: thunder > 0 ? Math.max(1, 4 - thunder) : 0,
    ultimateChargeMultiplier: 1 + thunder * 0.35,
  }
}

/**
 * 统一伤害计算函数（含暴击倍率）
 * @param baseDamage 基础伤害值
 * @param critChance 暴击率（0 ~ 1）
 * @param rng 随机数源
 */
export function calculateDamage(
  baseDamage: number,
  critChance: number,
  rng: () => number = Math.random,
): { damage: number; isCrit: boolean } {
  const isCrit = rng() < critChance
  const critMult = isCrit ? 1.85 : 1
  return {
    damage: Math.max(1, Math.round(baseDamage * critMult)),
    isCrit,
  }
}
