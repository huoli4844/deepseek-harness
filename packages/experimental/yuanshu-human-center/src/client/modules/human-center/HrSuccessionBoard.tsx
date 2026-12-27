/** 关键岗位继任看板：按继任计划关联员工生命周期，展示关键岗位标记与接任准备状态。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, fieldDisplay, rowId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['succession-plans', 'lifecycle'] as const

function keyPositionText(value: unknown): string {
  if (value === true || value === 'true') return '关键岗位'
  if (value === false || value === 'false') return '普通岗位'
  return '未标记'
}

/**
 * 展示关键岗位员工的继任人员、培养计划、预计可接任日期与状态。
 * @param props - 后台人力 schema 映射。
 * @returns 关键岗位继任看板视图。
 */
export function HrSuccessionBoard({ schemaMap }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [page, setPage] = useState(1)
  const schema = schemaMap['succession-plans']
  const lifecycleSchema = schemaMap.lifecycle
  const model = useMemo(() => {
    const plans = rows['succession-plans'] ?? []
    const lifecycle = new Map((rows.lifecycle ?? []).flatMap((row) => {
      const id = rowId(row)
      return id === undefined ? [] : [[id, row] as const]
    }))
    const items = plans.map((row: HrRecordRow) => {
      const lifecycleId = scalarText(row.lifecycle_id)
      const life = lifecycleId === undefined ? undefined : lifecycle.get(lifecycleId)
      const keyEmployee = life === undefined
        ? fieldDisplay(schema, row, 'lifecycle_id') ?? '—'
        : fieldDisplay(lifecycleSchema, life, 'employee_id') ?? `员工 #${scalarText(life.employee_id) ?? '—'}`
      const status = statusRaw(schema, row)
      return {
        key: rowId(row) ?? '',
        keyEmployee,
        keyPosition: life === undefined ? '未关联员工档案' : keyPositionText(life.key_position_flag),
        isKey: life?.key_position_flag === true || life?.key_position_flag === 'true',
        successor: fieldDisplay(schema, row, 'successor_user_id') ?? '未指定',
        plan: fieldDisplay(schema, row, 'development_plan') ?? '—',
        readyDate: dateOnly(row.ready_date),
        statusLabel: statusText(schema, row) ?? '状态未知',
        ready: status === 'READY',
      }
    })
    return {
      items,
      summary: {
        total: items.length,
        keyPositions: items.filter(item => item.isKey).length,
        ready: items.filter(item => item.ready).length,
        withoutSuccessor: items.filter(item => item.successor === '未指定').length,
      },
    }
  }, [rows, schema, lifecycleSchema])
  const range = pageWindow(model.items.length, page)
  const pageItems = model.items.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="关键岗位继任看板" state={state} reload={reload}
    description="按继任计划关联员工生命周期，展示关键岗位员工、继任人员、培养计划与预计可接任日期；任职年限与能力差距评分暂无正式字段，不在此推算。">
    <div className={css.statGrid}>
      <div className={css.stat}><span>继任计划</span><strong>{model.summary.total}</strong><small>当前账号可见范围</small></div>
      <div className={css.stat}><span>关键岗位</span><strong>{model.summary.keyPositions}</strong><small>员工档案标记为关键岗位</small></div>
      <div className={css.stat}><span>具备接任条件</span><strong>{model.summary.ready}</strong><small>计划状态为具备接任条件</small></div>
      <div className={css.stat}><span>未指定继任人员</span><strong>{model.summary.withoutSuccessor}</strong><small>继任人员字段为空</small></div>
    </div>
    {model.summary.withoutSuccessor > 0 && <p className={css.note}>有 {model.summary.withoutSuccessor} 条继任计划尚未填写继任人员，请核实关键岗位梯队安排。</p>}
    <section className={css.panel} aria-label="关键岗位继任计划">
      {model.items.length === 0 ? <p className={css.message}>暂无可展示的关键岗位继任计划。</p> : <>
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead><tr>
              <th>关键岗位员工</th><th>岗位标记</th><th>继任人员</th><th>培养计划</th><th>预计可接任日期</th><th>状态</th>
              {openRecord !== undefined && <th>操作</th>}
            </tr></thead>
            <tbody>{pageItems.map(item => <tr key={item.key}>
              <td>{item.keyEmployee}</td>
              <td><span className={css.tag} data-tone={item.isKey ? 'accent' : undefined}>{item.keyPosition}</span></td>
              <td>{item.successor}</td><td>{item.plan}</td><td>{item.readyDate ?? '—'}</td><td>{item.statusLabel}</td>
              {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                onClick={() => { openRecord('succession-plans', '', item.key === '' ? undefined : item.key) }}>查看单据</button></td>}
            </tr>)}</tbody>
          </table>
        </div>
        <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="继任计划分页" />
      </>}
    </section>
    <p className={css.hint}>继任准备度只按计划状态与预计可接任日期展示；在岗任职年限、能力差距提示等指标缺少正式口径。</p>
  </HrDerivedFrame>
}
