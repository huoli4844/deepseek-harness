/**
 * 公共中心视图模型公共工具：A 档字段构造、加载时间格式化与区域状态映射。
 *
 * 纯函数，不依赖 React、网络或展示组件；缺失字段保持 undefined，由展示层渲染占位符。
 */
import type { FieldModel, LoadResult, LoadedSectionState } from './model.ts'

/**
 * 构造 A 档字段；值为 undefined 时由展示层渲染“接口就绪 · 待抓样”。
 * @param value - 已格式化的真实值。
 * @param source - 业务来源展示名。
 * @returns 字段展示模型。
 */
export function fieldOf(value: string | undefined, source: string): FieldModel {
  return { value, tier: 'ready', source }
}

/**
 * 把带时区的账号时间转为北京时间日期文本；无时区值保留原文。
 * @param value - 接口返回的时间字符串。
 * @returns 可展示时间文本；缺失或非法时返回 undefined。
 */
export function formatAccountTimeText(value: string | undefined): string | undefined {
  if (value === undefined) return undefined
  if (!/(?:Z|[+-]\d{2}:\d{2})$/iu.test(value)) return value
  const timestamp = Date.parse(value)
  if (!Number.isFinite(timestamp)) return undefined
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'medium',
  }).format(new Date(timestamp))
}

/**
 * 把加载时间转为北京时间文本。
 * @param epoch - 毫秒时间戳。
 * @returns 北京时间文本，时间戳非法时返回空串。
 */
export function formatLoadedAt(epoch: number): string {
  if (!Number.isFinite(epoch)) return ''
  return new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(epoch))
}

/**
 * 把单项读取结果映射为区域状态。
 * @param result - 数据层返回的读取结果。
 * @returns 区域展示状态。
 */
export function sectionOf(result: LoadResult<unknown>): LoadedSectionState {
  return result.state === 'ready' ? 'ready' : result.state
}
