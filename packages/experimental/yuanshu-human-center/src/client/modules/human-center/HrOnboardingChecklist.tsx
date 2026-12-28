/** 入职办理齐备度清单：按录用单聚合材料核验、体检、背调与入职任务，只展示真实记录状态。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { HrQuickActions } from './HrQuickActions.tsx'
import { useHrOpenRecord } from './hr-domain-navigation.tsx'
import {
  dateOnly, fieldDisplay, localDateText, referenceLabel, rowId, sameId, scalarText, statusRaw, statusText,
} from './hr-derived-utils.ts'
import type { HrRecordRow, HrResourceSchema } from './hr-resource-model.ts'
import { useHrDerivedRows } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const RESOURCES = ['offers', 'onboarding-tasks', 'onboarding-verifications', 'medical-checks', 'background-checks'] as const
const DONE: Readonly<Record<string, ReadonlySet<string>>> = {
  'onboarding-tasks': new Set(['COMPLETED', 'WAIVED']),
  'onboarding-verifications': new Set(['VERIFIED']),
  'medical-checks': new Set(['REVIEWED']),
  'background-checks': new Set(['CLEARED', 'CLOSED']),
}

function recordsFor(rows: readonly HrRecordRow[], field: string, value: unknown): readonly HrRecordRow[] {
  return rows.filter(row => sameId(row[field], value))
}

function statusSummary(schema: HrResourceSchema | undefined, records: readonly HrRecordRow[]): string {
  if (records.length === 0) return '未创建'
  const counts = new Map<string, number>()
  for (const row of records) {
    const label = statusText(schema, row) ?? '状态未知'
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  return [...counts].map(([label, count]) => `${label} ×${count}`).join(' · ')
}

function pendingCount(resource: string, records: readonly HrRecordRow[], schema: HrResourceSchema | undefined): number {
  const done = DONE[resource] ?? new Set<string>()
  return records.filter((row) => {
    const status = statusRaw(schema, row)
    return status === undefined || !done.has(status)
  }).length
}

/**
 * 展示每个录用单的材料核验、体检、背调与入职任务办理状态。
 * @param props - 后台人力 schema 映射。
 * @returns 入职办理清单视图。
 */
export function HrOnboardingChecklist({ schemaMap }: {
  readonly schemaMap: Readonly<Record<string, HrResourceSchema>>
}) {
  const { state, rows, reload } = useHrDerivedRows(RESOURCES)
  const openRecord = useHrOpenRecord()
  const [page, setPage] = useState(1)
  const model = useMemo(() => {
    const offers = rows.offers ?? []
    const tasks = rows['onboarding-tasks'] ?? []
    const verifications = rows['onboarding-verifications'] ?? []
    const medicals = rows['medical-checks'] ?? []
    const backgrounds = rows['background-checks'] ?? []
    const today = localDateText()
    const sorted = [...offers].sort((left, right) => {
      const leftDate = dateOnly(left.planned_start_date) ?? '9999-12-31'
      const rightDate = dateOnly(right.planned_start_date) ?? '9999-12-31'
      return leftDate.localeCompare(rightDate)
    })
    const items = sorted.map((offer) => {
      const id = rowId(offer)
      const offerVerifications = recordsFor(verifications, 'offer_id', offer.id)
      const offerMedicals = recordsFor(medicals, 'offer_id', offer.id)
      const offerBackgrounds = recordsFor(backgrounds, 'offer_id', offer.id)
      const offerTasks = offer.candidate_id === undefined || offer.candidate_id === null
        ? [] : recordsFor(tasks, 'candidate_id', offer.candidate_id)
      const doneTasks = offerTasks.filter(row => DONE['onboarding-tasks']?.has(statusRaw(schemaMap['onboarding-tasks'], row) ?? '') === true).length
      const overdueTasks = offerTasks.filter((row) => {
        const due = dateOnly(row.due_date)
        return due !== undefined && due < today && DONE['onboarding-tasks']?.has(statusRaw(schemaMap['onboarding-tasks'], row) ?? '') !== true
      }).length
      const backgroundExtra = offerBackgrounds.map(row => row.consent_file_id === null || row.consent_file_id === undefined || row.consent_file_id === ''
        ? '授权文件未上传'
        : `授权文件：${referenceLabel(row, 'consent_file_id') ?? '已上传'}`).join('；')
      return { id: id ?? '', keyword: scalarText(offer.offer_no) ?? '', offer,
        verifications: offerVerifications, medicals: offerMedicals, backgrounds: offerBackgrounds,
        tasks: offerTasks, doneTasks, overdueTasks, backgroundExtra }
    })
    const pending = {
      verifications: pendingCount('onboarding-verifications', verifications, schemaMap['onboarding-verifications']),
      medicals: pendingCount('medical-checks', medicals, schemaMap['medical-checks']),
      backgrounds: pendingCount('background-checks', backgrounds, schemaMap['background-checks']),
      tasks: pendingCount('onboarding-tasks', tasks, schemaMap['onboarding-tasks']),
    }
    return { items, pending, today }
  }, [rows, schemaMap])
  const range = pageWindow(model.items.length, page)
  const pageItems = model.items.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])

  return <HrDerivedFrame title="入职办理齐备度" state={state} reload={reload}
    description="按录用单汇总材料核验、录用体检、背景调查与入职任务；未创建的单据显示为未创建，不推算齐备率。">
    <HrQuickActions title="入职快捷办理"
      description="围绕录用单新增入职任务、材料核验、录用体检或背景调查；保存后自动刷新齐备度。"
      schemaMap={schemaMap} onSaved={reload}
      actions={[
        { id: 'onboarding-task', label: '新增入职任务', resource: 'onboarding-tasks',
          description: '为候选人或员工登记入职准备任务、负责人与截止日期。',
          includeFields: ['task_no', 'task_type', 'task_title', 'candidate_id', 'employee_id', 'request_id',
            'owner_user_id', 'due_date'] },
        { id: 'onboarding-verification', label: '新增材料核验', resource: 'onboarding-verifications',
          description: '按录用单登记材料类型、核验附件与核验说明。',
          includeFields: ['offer_id', 'material_type', 'attachment_file_id', 'status', 'verification_note'] },
        { id: 'medical-check', label: '登记录用体检', resource: 'medical-checks',
          description: '按录用单登记体检机构、预约时间与体检结论。',
          includeFields: ['offer_id', 'medical_provider', 'appointment_at', 'doctor_user_id', 'result_code', 'status'] },
        { id: 'background-check', label: '发起背景调查', resource: 'background-checks',
          description: '按录用单发起背调并登记授权文件、授权时间与核实结论。',
          includeFields: ['offer_id', 'consent_file_id', 'consent_at', 'status', 'verification_note',
            'candidate_explanation', 'exception_notes'] },
      ]} />
    {model.items.length === 0 ? <p className={css.message}>暂无可展示的录用单。</p> : <>
      <div className={css.statGrid}>
        <div className={css.stat}><span>录用单</span><strong>{model.items.length}</strong><small>当前账号可见范围</small></div>
        <div className={css.stat}><span>材料核验待完成</span><strong>{model.pending.verifications}</strong><small>未达到已核验状态</small></div>
        <div className={css.stat}><span>录用体检待完成</span><strong>{model.pending.medicals}</strong><small>未达到已复核状态</small></div>
        <div className={css.stat}><span>背景调查待完成</span><strong>{model.pending.backgrounds}</strong><small>未达到已澄清或已关闭</small></div>
        <div className={css.stat}><span>入职任务待完成</span><strong>{model.pending.tasks}</strong><small>未完成且未豁免</small></div>
      </div>
      <p className={css.note}>入职材料、体检、背调与任务均按现有单据记录汇总；是否必须办理以对应后台规则为准，系统不自动判定入职完成。</p>
      <div className={css.tableWrap}>
        <table className={css.table}>
          <thead><tr>
            <th>候选人</th><th>岗位</th><th>计划到岗</th><th>Offer 状态</th>
            <th>材料核验</th><th>录用体检</th><th>背景调查</th><th>入职任务</th>
            {openRecord !== undefined && <th>操作</th>}
          </tr></thead>
          <tbody>
            {pageItems.map(item => <tr key={item.id}>
              <td><div className={css.cellStack}><strong>{fieldDisplay(schemaMap.offers, item.offer, 'candidate_id') ?? `录用单 #${item.id}`}</strong>
                <span className={css.cellMuted}>{fieldDisplay(schemaMap.offers, item.offer, 'offer_no') ?? `#${item.id}`}</span></div></td>
              <td>{fieldDisplay(schemaMap.offers, item.offer, 'position_id') ?? '—'}</td>
              <td>{dateOnly(item.offer.planned_start_date) ?? '—'}</td>
              <td>{statusText(schemaMap.offers, item.offer) ?? '—'}</td>
              <td>{statusSummary(schemaMap['onboarding-verifications'], item.verifications)}</td>
              <td><div className={css.cellStack}><span>{statusSummary(schemaMap['medical-checks'], item.medicals)}</span>
                {item.medicals.some(row => row.result_code !== null && row.result_code !== undefined && row.result_code !== '')
                  && <span className={css.cellMuted}>{item.medicals.map(row => fieldDisplay(schemaMap['medical-checks'], row, 'result_code')).filter(Boolean).join('、')}</span>}</div></td>
              <td><div className={css.cellStack}><span>{statusSummary(schemaMap['background-checks'], item.backgrounds)}</span>
                {item.backgroundExtra !== '' && <span className={css.cellMuted}>{item.backgroundExtra}</span>}</div></td>
              <td><div className={css.cellStack}>
                {item.tasks.length === 0 ? <span className={css.cellMuted}>未创建</span> : <>
                  <span>完成 {item.doneTasks} / {item.tasks.length}</span>
                  {item.overdueTasks > 0 && <span><span className={css.tag} data-tone="danger">逾期 {item.overdueTasks}</span></span>}
                </>}</div></td>
              {openRecord !== undefined && <td><button type="button" className={css.actionButton}
                onClick={() => { openRecord('offers', item.keyword) }}>查看录用单</button></td>}
            </tr>)}
          </tbody>
        </table>
      </div>
      <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="入职办理清单分页" />
    </>}
  </HrDerivedFrame>
}
