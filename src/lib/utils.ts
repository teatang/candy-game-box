/**
 * shadcn-vue 通用样式类名合并工具模块
 * 结合 clsx 条件类名拼接与 tailwind-merge 冲突类名覆盖，确保组件样式可扩展且无冲突。
 */
import { type ClassValue, clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * 合并多个 CSS 类名并自动消解 Tailwind CSS 原子类冲突
 * @param inputs 待合并的类名列表（支持字符串、对象、数组等条件写法）
 * @returns 消解冲突后的标准类名字符串
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}
