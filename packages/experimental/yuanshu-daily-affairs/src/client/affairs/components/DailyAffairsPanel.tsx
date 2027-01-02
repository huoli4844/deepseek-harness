/**
 * 常用办理页签容器：独立承载请购、报销、请假入口与我的申请、公告。
 *
 * 唯一持有状态与副作用的位置；能力与列表映射全部下沉到视图模型，
 * 未接入接口与权限受限按真实状态展示，不伪造申请或审批结果。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BusinessReadError,
  BusinessWriteModal,
  businessObject,
  createAccessRead,
  type BusinessWriteAction,
  type BusinessWriteValues,
  type PersonalAccess,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {
  AffairsKind,
  AffairsLoadState,
  ApplicationRow,
  ExpenseListResult,
  NoticeRow,
} from '../affairs-model.ts'
import {
  buildAffairsCards,
  parseMyExpenseReports,
  parseMyRequisitions,
  parseNotices,
} from '../affairs-viewmodel.ts'
import { buildExpenseBodies, buildRequisitionBody, expenseCreateAction, requisitionCreateAction } from '../affairs-actions.ts'
import { createLiveAffairsSource, type AffairsSource } from '../affairs-source.ts'
import { NoticesCard } from './NoticesCard.tsx'
import css from '../../public-center.module.css'

/** 常用办理容器属性；测试可注入数据源与身份读取器。 */
export interface DailyAffairsPanelProps {
  readonly source?: AffairsSource | undefined
  readonly accessReader?: ((signal: AbortSignal) => Promise<PersonalAccess>) | undefined
}

function recordField(data: unknown, key: string): string {
  if (!businessObject(data)) return ''
  const value = data[key]
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
}

function failureKind(error: unknown): 'denied' | 'failure' {
  return error instanceof BusinessReadError && (error.status === 401 || error.status === 403) ? 'denied' : 'failure'
}

/** 我的申请列表区块：区分加载、受限、失败、空列表与记录行。 */
function ApplicationSection({ title, note, state, emptyText }: {
  readonly title: string
  readonly note: string
  readonly state: AffairsLoadState<readonly ApplicationRow[]>
  readonly emptyText: string
}) {
  return (
    <section className={css.section} aria-label={title}>
      <header className={css.sectionHeader}>
        <h3 className={css.sectionTitle}>{title}</h3>
        <p className={css.sectionNote}>{note}</p>
      </header>
      {state.kind === 'loading' && <p className={css.myWorkEmpty} role="status">正在读取{title}…</p>}
      {state.kind === 'denied' && <p className={css.stateNotice}>当前账号未开通该办理的读取权限，或登录状态已失效。</p>}
      {state.kind === 'failure' && <p className={css.stateNotice}>{title}读取失败，请稍后重试。</p>}
      {state.kind === 'ready' && state.value.length === 0 && <p className={css.myWorkEmpty}>{emptyText}</p>}
      {state.kind === 'ready' && state.value.length > 0 && (
        <ul className={css.affairsRowList}>
          {state.value.map(row => (
            <li key={row.id} className={css.rowItem}>
              <div className={css.itemHeader}>
                <span className={css.rowTitle}>{row.title}</span>
                <span className={css.tag}>{row.status}</span>
              </div>
              <span className={css.rowDetail}>{row.summary}</span>
              <span className={css.fieldMeta}>{row.meta}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/**
 * 渲染常用办理页签。
 * @param props - 可替换的数据源与身份读取器。
 * @returns 常用办理页签元素。
 */
export function DailyAffairsPanel({ source, accessReader }: DailyAffairsPanelProps) {
  const runner = useMemo(() => source ?? createLiveAffairsSource(), [source])
  const readAccess = useMemo(() => accessReader ?? createAccessRead(), [accessReader])
  const [access, setAccess] = useState<PersonalAccess>({ state: 'loading' })
  const [requisitions, setRequisitions] = useState<AffairsLoadState<readonly ApplicationRow[]>>({ kind: 'loading' })
  const [expenses, setExpenses] = useState<AffairsLoadState<ExpenseListResult>>({ kind: 'loading' })
  const [notices, setNotices] = useState<AffairsLoadState<readonly NoticeRow[]>>({ kind: 'loading' })
  const [reloadToken, setReloadToken] = useState(0)
  const [action, setAction] = useState<BusinessWriteAction | undefined>(undefined)

  useEffect(() => {
    const controller = new AbortController()
    setAccess({ state: 'loading' })
    setRequisitions({ kind: 'loading' })
    setExpenses({ kind: 'loading' })
    setNotices({ kind: 'loading' })
    void readAccess(controller.signal).then((result) => {
      if (controller.signal.aborted) return
      setAccess(result)
      if (result.state !== 'ready') {
        if (result.state === 'denied') {
          setRequisitions({ kind: 'denied' })
          setExpenses({ kind: 'denied' })
        } else {
          setRequisitions({ kind: 'failure' })
          setExpenses({ kind: 'failure' })
        }
        return
      }
      const userId = result.userId
      void runner.loadRequisitions(controller.signal).then((data) => {
        if (!controller.signal.aborted) setRequisitions({ kind: 'ready', value: parseMyRequisitions(data, userId) })
      }, (error: unknown) => {
        if (!controller.signal.aborted) setRequisitions({ kind: failureKind(error) })
      })
      void runner.loadExpenseReports(controller.signal).then((data) => {
        if (!controller.signal.aborted) setExpenses({ kind: 'ready', value: parseMyExpenseReports(data, userId) })
      }, (error: unknown) => {
        if (!controller.signal.aborted) setExpenses({ kind: failureKind(error) })
      })
    })
    void runner.loadNotices(controller.signal).then((data) => {
      if (!controller.signal.aborted) setNotices({ kind: 'ready', value: parseNotices(data) })
    }, (error: unknown) => {
      if (!controller.signal.aborted) setNotices({ kind: failureKind(error) })
    })
    return () => { controller.abort() }
  }, [readAccess, runner, reloadToken])

  const cards = useMemo(() => buildAffairsCards(access), [access])
  const openAction = useCallback((kind: AffairsKind) => {
    if (kind === 'requisition') setAction(requisitionCreateAction())
    else if (kind === 'expense') setAction(expenseCreateAction())
  }, [])
  const closeAction = useCallback(() => { setAction(undefined) }, [])
  const submitAction = useCallback(async (values: BusinessWriteValues): Promise<string> => {
    if (action === undefined) throw /* plain-error: 弹窗提交时动作已失效，提示用户重新打开办理入口 */ new Error('未选择办理事项')
    const signal = new AbortController().signal
    if (action.id === 'affairs-requisition-create') {
      const created = await runner.createRequisition(buildRequisitionBody(values), signal)
      setReloadToken(value => value + 1)
      const code = recordField(created, 'code') || recordField(created, 'id')
      return code === '' ? '请购单已创建。' : `请购单已创建（编号 ${code}）。`
    }
    if (action.id === 'affairs-expense-create') {
      const bodies = buildExpenseBodies(values)
      const created = await runner.createExpenseReport(bodies.report, signal)
      const id = recordField(created, 'id')
      const code = recordField(created, 'report_no') || id
      if (!/^[1-9]\d*$/u.test(id)) {
        throw /* plain-error: 主单已创建但缺少有效标识，必须让用户看到部分成功状态 */ new Error('报销单已创建但未返回有效单据标识，请到财务工作台核对。')
      }
      try {
        await runner.addExpenseLine(id, bodies.line, signal)
        await runner.submitExpenseReport(id, signal)
      } catch (error) {
        setReloadToken(value => value + 1)
        const reason = error instanceof Error && error.message.trim() !== '' ? error.message.trim() : '提交失败'
        throw /* plain-error: 主单已创建而后续步骤失败，需向用户报告部分成功与单号 */ new Error(`报销单已创建（单号 ${code}），但明细或提交未完成：${reason}。请到财务工作台继续办理。`)
      }
      setReloadToken(value => value + 1)
      return `报销申请已提交（单号 ${code}）。`
    }
    throw /* plain-error: 办理动作标识仅由本容器生成，出现未知标识属于程序缺陷 */ new Error('未知办理操作')
  }, [action, runner])

  const expenseRows: AffairsLoadState<readonly ApplicationRow[]> = expenses.kind === 'ready'
    ? { kind: 'ready', value: expenses.value.rows }
    : expenses
  const expenseNote = expenses.kind === 'ready' && !expenses.value.ownershipKnown
    ? '接口未声明报销单归属字段，无法筛选本人单据；请在财务工作台查看。'
    : '仅展示归属当前员工的报销单。'

  return (
    <div className={css.stack}>
      <section className={css.section} aria-label="常用办理">
        <header className={css.sectionHeader}>
          <h3 className={css.sectionTitle}>常用办理</h3>
          <p className={css.sectionNote}>不依赖采购、财务等岗位插件；按当前账号权限办理并查看本人申请。</p>
        </header>
        <div className={css.quickGrid}>
          {cards.map(card => (
            <article key={card.kind} className={css.affairsCard} data-kind={card.kind}>
              <span className={css.quickTitle}>{card.title}</span>
              <p className={css.quickDescription}>{card.description}</p>
              <span className={css.tag}>{card.statusText}</span>
              <button type="button" className={css.actionButton} disabled={card.capability !== 'available'}
                title={card.capability === 'available' ? undefined : card.statusText}
                onClick={() => { openAction(card.kind) }}>{card.actionLabel}</button>
            </article>
          ))}
        </div>
      </section>
      <ApplicationSection title="我的请购" note="按申请人筛选当前员工发起的请购单。"
        state={requisitions} emptyText="暂无本人发起的请购单。" />
      <ApplicationSection title="我的报销" note={expenseNote}
        state={expenseRows} emptyText="暂无本人报销单。" />
      <NoticesCard state={notices} />
      {action !== undefined && <BusinessWriteModal action={action} onClose={closeAction} onSubmit={submitAction} />}
    </div>
  )
}
