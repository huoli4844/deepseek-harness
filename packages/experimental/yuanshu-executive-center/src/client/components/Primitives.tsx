/**
 * 总经理工作台展示层基础组件：字段卡、区块、状态说明与页签栏。
 *
 * 纯展示组件，不请求数据、不持有状态、不判断业务档位；档位与来源由视图模型给出。
 */
import type { ReactNode } from 'react'
import type { FieldModel, MetricModel } from '../view-model.ts'
import css from '../executive.module.css'

/** 字段卡属性。 */
export interface FieldCardProps {
  readonly label: string
  readonly field: FieldModel<string>
}

/** 页签项。 */
export interface TabItem<T extends string> {
  readonly id: T
  readonly label: string
}

/** 页签栏属性。 */
export interface TabBarProps<T extends string> {
  readonly items: readonly TabItem<T>[]
  readonly active: T
  readonly onChange: (id: T) => void
  readonly ariaLabel: string
}

/** 区块容器属性。 */
export interface SectionCardProps {
  readonly title: string
  readonly note?: string | undefined
  readonly children: ReactNode
}

/** 区域读取失败说明属性。 */
export interface SectionNoticeProps {
  readonly state: 'denied' | 'failure'
  readonly what: string
}

/** 占位符统一文案；B/C 档位与 A 档缺失都必须显示占位而不是零。 */
function fieldValueText(field: FieldModel<string>): string {
  return field.tier === 'ready' && field.value !== undefined ? field.value : '— — —'
}

/** 字段状态标签：同时标注成熟度档位与缺失原因。 */
function tierText(field: FieldModel<string>): string {
  if (field.tier === 'schema-pending') return 'B · 字段待定'
  if (field.tier === 'not-connected') return 'C · 待接入'
  return field.value === undefined ? 'A · 接口就绪 · 待抓样' : 'A'
}

/**
 * 渲染单个带档位与来源的字段卡。
 * @param props - 字段名称与字段模型。
 * @returns 字段卡元素。
 */
export function FieldCard({ label, field }: FieldCardProps) {
  return (
    <article className={css.metric}>
      <span className={css.metricLabel}>{label}</span>
      <strong className={css.metricValue}>{fieldValueText(field)}</strong>
      <span className={css.tier} data-tier={field.tier}>{tierText(field)}</span>
      <small className={css.source}>来源：{field.source}</small>
    </article>
  )
}

/**
 * 渲染指标卡。
 * @param props - 指标展示模型。
 * @returns 指标卡元素。
 */
export function MetricCard({ metric }: { readonly metric: MetricModel }) {
  return <FieldCard label={metric.label} field={metric.field} />
}

/**
 * 渲染带标题与口径说明的区块容器。
 * @param props - 标题、说明与子节点。
 * @returns 区块元素。
 */
export function SectionCard({ title, children }: SectionCardProps) {
  return (
    <section className={css.section} aria-label={title}>
      <header className={css.sectionHeader}>
        <h2 className={css.sectionTitle}>{title}</h2>
      </header>
      {children}
    </section>
  )
}

/**
 * 渲染区域读取受限或失败的说明。
 * @param props - 状态与区域名称。
 * @returns 状态说明元素。
 */
export function SectionNotice({ state, what }: SectionNoticeProps) {
  const message = state === 'denied'
    ? `${what}读取权限受限或登录状态失效，请重新登录或联系管理员。`
    : `${what}读取失败，请稍后刷新重试。`
  return <p className={css.stateNotice} role="status">{message}</p>
}

/**
 * 渲染页签栏。
 * @param props - 页签列表、当前页签与切换回调。
 * @returns 页签栏元素。
 */
export function TabBar<T extends string>({ items, active, onChange, ariaLabel }: TabBarProps<T>) {
  return (
    <div className={css.tabs} role="tablist" aria-label={ariaLabel}>
      {items.map(item => (
        <button
          key={item.id}
          type="button"
          role="tab"
          aria-selected={item.id === active}
          className={css.tab}
          onClick={() => { onChange(item.id) }}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
