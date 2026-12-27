/** 人力工作台异常池展示：按生命周期关注项展示当前值、状态、建议动作与下钻入口。 */
import type { HrExceptionItem } from './hr-workbench-viewmodel.ts'
import type { HrTabId } from './hr-resource-model.ts'
import css from './human-workbench.module.css'
import layout from './human-workbench-layout.module.css'

/**
 * 渲染异常池表格与个人待办归属字段说明。
 * @param props - 异常项列表与台账跳转回调。
 * @returns 异常池区块。
 */
export function HrExceptionPool({ items, onOpen }: {
  readonly items: readonly HrExceptionItem[]
  readonly onOpen?: ((tab: HrTabId, resource: string | undefined) => void) | undefined
}) {
  const attention = items.filter(item => item.state === 'warn').length
  return <section className={css.panel} aria-label="异常池">
    <header className={css.panelHeader}>
      <div>
        <h2>异常池</h2>
        <span>非个人待办 · 来自员工生命周期概览</span>
      </div>
      <span className={layout.cardMeta}>
        <span className={layout.pill} data-tone={attention > 0 ? 'warn' : 'ok'}>
          {attention > 0 ? `${String(attention)} 项需跟进` : '当前无异常'}
        </span>
      </span>
    </header>
    <div className={css.tableWrap}>
      <table className={css.table}>
        <thead><tr><th>关注项</th><th>当前值</th><th>状态</th><th>建议动作</th><th>操作</th></tr></thead>
        <tbody>{items.map(item => <tr key={item.key}>
          <td><span className={css.exceptionLabel}>{item.label}</span></td>
          <td>{item.value}</td>
          <td><span className={css.state} data-state={item.state}>{item.stateLabel}</span></td>
          <td>{item.hint}</td>
          <td><button type="button" className={css.exceptionAction} aria-label={`查看${item.label}`}
            disabled={onOpen === undefined}
            onClick={() => { onOpen?.(item.tab, item.resource) }}>查看</button></td>
        </tr>)}</tbody>
      </table>
    </div>
  </section>
}
