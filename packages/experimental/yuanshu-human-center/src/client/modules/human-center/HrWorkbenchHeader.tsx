/** 人力工作台指挥区展示：日期、当前员工身份、今日汇总与高频刷新/发起动作。 */
import layout from './human-workbench-layout.module.css'

/**
 * 渲染工作台指挥区。
 * @param props - 中文日期、当前员工身份文案、今日汇总文案与刷新/发起回调。
 * @returns 指挥区区块。
 */
export function HrWorkbenchHeader({ dateLabel, identityLabel, scopeLabel, summary, onRefresh, onNewRequest }: {
  readonly dateLabel: string
  readonly identityLabel?: string | undefined
  readonly scopeLabel?: string | undefined
  readonly summary?: string | undefined
  readonly onRefresh?: (() => void) | undefined
  readonly onNewRequest?: (() => void) | undefined
}) {
  return <section className={layout.commandBar} aria-label="工作台概况">
    <div className={layout.commandMain}>
      <div className={layout.commandTitle}>
        <h1>{dateLabel}</h1>
        {identityLabel !== undefined && <span className={layout.identityChip}>{identityLabel}</span>}
        {scopeLabel !== undefined && <span className={layout.scopeChip}>{scopeLabel}</span>}
      </div>
      {summary !== undefined && <p className={layout.commandSummary}>{summary}</p>}
    </div>
    {(onRefresh !== undefined || onNewRequest !== undefined) && <div className={layout.commandActions}>
      {onRefresh !== undefined && <button type="button" className={layout.actionButton} onClick={onRefresh}>刷新待办</button>}
      {onNewRequest !== undefined && <button type="button" className={layout.primaryAction}
        onClick={onNewRequest}>入职需求台账</button>}
    </div>}
  </section>
}
