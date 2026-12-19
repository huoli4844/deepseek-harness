/**
 * 公共中心展示层基础组件：字段卡、信息字段、区块、状态说明与分页。
 *
 * 纯展示组件，不请求数据、不持有状态、不判断业务档位；档位与来源由视图模型给出。
 */
import type { ReactNode } from 'react'
import type { FieldModel, SectionState } from '../model.ts'
import css from '../public-center.module.css'

/** 字段卡属性。 */
export interface FieldCardProps {
  readonly label: string
  readonly field: FieldModel
}

/** 信息字段属性。 */
export interface InfoFieldProps {
  readonly label: string
  readonly field: FieldModel
}

/** 区块容器属性。 */
export interface SectionCardProps {
  readonly title: string
  readonly note?: string | undefined
  readonly className?: string | undefined
  readonly children: ReactNode
}

/** 区域状态说明属性。 */
export interface SectionNoticeProps {
  readonly state: SectionState
  readonly what: string
}

/** 分页组件属性。 */
export interface PaginationProps {
  readonly page: number
  readonly pageCount: number
  readonly pages: readonly number[]
  readonly pageSize?: number | undefined
  readonly onPage: (page: number) => void
  readonly disabled?: boolean | undefined
  readonly ariaLabel?: string | undefined
}

/**
 * 读取字段展示值；非 A 档或缺失值统一显示占位符。
 * @param field - 字段展示模型。
 * @returns 展示文本或占位符。
 */
export function fieldValueText(field: FieldModel): string {
  return field.tier === 'ready' && field.value !== undefined ? field.value : '— — —'
}

/**
 * 读取字段档位标签。
 * @param field - 字段展示模型。
 * @returns 档位文案。
 */
export function tierLabel(field: FieldModel): string {
  if (field.tier === 'schema-pending') return 'B · 字段待定'
  if (field.tier === 'not-connected') return 'C · 待接入'
  return field.value === undefined ? 'A · 接口就绪 · 待抓样' : 'A'
}

/**
 * 渲染带档位与来源的字段卡。
 * @param props - 字段名称与字段模型。
 * @returns 字段卡元素。
 */
export function FieldCard({ label, field }: FieldCardProps) {
  return (
    <article className={css.metric}>
      <span className={css.metricLabel}>{label}</span>
      <strong className={css.metricValue}>{fieldValueText(field)}</strong>
      <span className={css.tier} data-tier={field.tier}>{tierLabel(field)}</span>
      <small className={css.source}>来源：{field.source}</small>
    </article>
  )
}

/**
 * 渲染紧凑的信息字段行，用于详情与档案字段。
 * @param props - 字段名称与字段模型。
 * @returns 信息字段元素。
 */
export function InfoField({ label, field }: InfoFieldProps) {
  const value = fieldValueText(field)
  return (
    <div className={css.fieldItem}>
      <dt className={css.fieldLabel}>{label}</dt>
      <dd className={css.fieldValueBlock}>
        <span className={field.value === undefined ? css.fieldValueEmpty : css.fieldValue}>{value}</span>
        <small className={css.fieldMeta}>{tierLabel(field)} · 来源：{field.source}</small>
      </dd>
    </div>
  )
}

/**
 * 渲染带标题与口径说明的区块容器。
 * @param props - 标题、说明、可选样式类与子节点。
 * @returns 区块元素。
 */
export function SectionCard({ title, className, children }: SectionCardProps) {
  return (
    <section className={className === undefined ? css.section : `${css.section} ${className}`} aria-label={title}>
      <header className={css.sectionHeader}>
        <h2 className={css.sectionTitle}>{title}</h2>
      </header>
      {children}
    </section>
  )
}

/**
 * 渲染区域加载、权限受限或失败说明。
 * @param props - 状态与区域名称。
 * @returns 状态说明元素。
 */
export function SectionNotice({ state, what }: SectionNoticeProps) {
  let message: string
  if (state === 'loading') message = `正在读取${what}……`
  else if (state === 'denied') message = `${what}读取权限受限或登录状态失效，请重新登录或联系管理员。`
  else message = `${what}读取失败，请稍后刷新重试。`
  return <p className={css.stateNotice} role="status">{message}</p>
}

/**
 * 渲染分页控件：上一页、下一页、页码跳转与指定页输入。
 * @param props - 页码、总页数、页码窗口与翻页回调。
 * @returns 分页元素。
 */
export function Pagination({
  page,
  pageCount,
  pages,
  pageSize,
  onPage,
  disabled = false,
  ariaLabel = '分页',
}: PaginationProps) {
  const size = pageSize ?? 10
  const count = Math.max(1, pageCount)
  return (
    <nav className={css.pagination} aria-label={ariaLabel}>
      <span className={css.paginationSummary}>第 {page} / {count} 页 · 每页最多 {size} 条</span>
      <div className={css.paginationActions}>
        <button type="button" disabled={disabled || page <= 1} onClick={() => { onPage(page - 1) }}>上一页</button>
        {pages.map(item => (
          <button
            key={item}
            type="button"
            className={css.pageButton}
            aria-current={item === page ? 'page' : undefined}
            disabled={disabled}
            onClick={() => { onPage(item) }}
          >
            {item}
          </button>
        ))}
        <button type="button" disabled={disabled || page >= count} onClick={() => { onPage(page + 1) }}>下一页</button>
        <form
          className={css.pageJump}
          onSubmit={(event) => {
            event.preventDefault()
            const value = Number(new FormData(event.currentTarget).get('page'))
            if (Number.isInteger(value)) onPage(Math.min(Math.max(1, value), count))
          }}
        >
          <input
            name="page"
            type="number"
            min={1}
            max={count}
            required
            aria-label="跳转页码"
            placeholder="页码"
            className={css.pageInput}
          />
          <button type="submit" disabled={disabled}>跳转</button>
        </form>
      </div>
    </nav>
  )
}
