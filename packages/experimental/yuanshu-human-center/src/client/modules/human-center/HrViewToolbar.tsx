/** 办理视图统一筛选工具条：关键字、状态、只看异常、风险筛选标签与重置。 */
import type { ReactNode } from 'react'
import { EMPTY_HR_VIEW_FILTER, hasHrViewFilter } from './hr-view-filter.ts'
import type { HrViewFilter, HrViewFilterOption } from './hr-view-filter.ts'
import css from './hr-view-toolbar.module.css'

/**
 * 渲染各办理视图共用的筛选工具条；状态与异常开关按视图能力可选展示。
 * @param props - 筛选值、更新回调、状态选项、风险标签、附加控件与结果统计。
 * @returns 筛选工具条。
 */
export function HrViewToolbar({ filter, onChange, ariaLabel, statusOptions, issueLabel, resultText, extra, showAbnormal = true }: {
  readonly filter: HrViewFilter
  readonly onChange: (filter: HrViewFilter) => void
  readonly ariaLabel: string
  readonly statusOptions?: readonly HrViewFilterOption[] | undefined
  readonly issueLabel?: string | undefined
  readonly resultText?: string | undefined
  readonly extra?: ReactNode | undefined
  readonly showAbnormal?: boolean | undefined
}) {
  return <div className={css.bar} role="search" aria-label={ariaLabel}>
    <label>关键字
      <input type="search" value={filter.keyword} placeholder="编号、姓名或标题"
        onChange={(event) => { onChange({ ...filter, keyword: event.currentTarget.value }) }} />
    </label>
    {statusOptions !== undefined && statusOptions.length > 0 && <label>状态
      <select aria-label={`${ariaLabel}状态`} value={filter.status}
        onChange={(event) => { onChange({ ...filter, status: event.currentTarget.value }) }}>
        <option value="">全部状态</option>
        {statusOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>}
    {showAbnormal && <label className={css.check}>
      <input type="checkbox" checked={filter.onlyAbnormal}
        onChange={(event) => { onChange({ ...filter, onlyAbnormal: event.currentTarget.checked }) }} />
      只看异常
    </label>}
    {filter.issue !== '' && issueLabel !== undefined && <span className={css.chip}>
      风险：{issueLabel}
      <button type="button" aria-label="清除风险筛选" onClick={() => { onChange({ ...filter, issue: '' }) }}>×</button>
    </span>}
    {hasHrViewFilter(filter) && <button type="button" className={css.reset}
      onClick={() => { onChange(EMPTY_HR_VIEW_FILTER) }}>重置</button>}
    {extra}
    {resultText !== undefined && <span className={css.result}>{resultText}</span>}
  </div>
}
