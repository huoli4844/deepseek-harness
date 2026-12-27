/** 质量中心业务页签：检验与任务、不合格与异常、闭环与追溯。 */
import { useCallback, useState } from 'react'
import { ManagementTabs } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { QualitySnapshot } from './model.ts'
import type { QualityWorkspace } from './quality-workspace.ts'
import { QualityDataWorkbench } from './QualityDataWorkbench.tsx'
import { qualityActionView } from './quality-write.ts'
import css from './quality-center.module.css'

interface TabProps {
  readonly snapshot: QualitySnapshot | undefined
  readonly workspace: QualityWorkspace
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onRequestWrite?: ((action: BusinessWriteAction) => void) | undefined
}

const INSPECTION_TABS = [
  { id: 'records', label: '检验记录' },
  { id: 'plans', label: '检验计划' },
  { id: 'tasks', label: '检验任务' },
] as const
const ISSUE_TABS = [
  { id: 'ncm', label: '不合格品单' },
  { id: 'exceptions', label: '质量异常' },
] as const
const CLOSURE_TABS = [
  { id: 'arrivals', label: '到货批次关联' },
  { id: 'capa', label: 'CAPA 与放行' },
] as const
const INSPECTION_PROMPTS = ['汇总这项检验的关键信息', '核对这项检验关联的异常与不合格'] as const
const PLAN_PROMPTS = ['说明这项检验计划的要点', '核对计划的检验类型与采样规则'] as const
const NCM_PROMPTS = ['汇总这项不合格的处置与关联证据', '生成这项不合格的跟进摘要'] as const
const EXCEPTION_PROMPTS = ['汇总这项异常的原因与整改措施', '生成这项异常的跟进摘要'] as const
const ARRIVAL_PROMPTS = ['核对这批到货关联的检验与质量异常', '列出这批到货需要关注的风险'] as const

/** 检验与任务页签：检验记录可登记检验结论，检验计划只读查询；检验任务等待后台确认资源契约。 */
export function QualityInspectionsTab({ snapshot, workspace, onAskAssistant, onRequestWrite }: TabProps) {
  const [sub, setSub] = useState<'records' | 'plans' | 'tasks'>('records')
  const changeSub = useCallback((value: string) => {
    if (value === 'records' || value === 'plans' || value === 'tasks') setSub(value)
  }, [])
  return <>
    <ManagementTabs label="检验与任务视图" value={sub} variant="segmented" onChange={changeSub} items={INSPECTION_TABS} />
    {sub === 'records' && <QualityDataWorkbench key="inspections" title="检验记录" ariaLabel="检验记录"
      read={snapshot?.inspections} items={workspace.inspections} assistantPrompts={INSPECTION_PROMPTS}
      note="检验记录字段完整时可登记检验结论；写操作需二次确认，提交成功后自动重新读取质量数据；其他检验判定流程请回到业务单据流程。"
      writeKind="inspection" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
    {sub === 'plans' && <QualityDataWorkbench key="plans" title="检验计划" ariaLabel="检验计划"
      read={snapshot?.['inspection-plans']} items={workspace.plans} assistantPrompts={PLAN_PROMPTS}
      note="只读视图：检验计划用于核对采样规则与版本；新建或变更计划请回到业务单据流程。"
      onAskAssistant={onAskAssistant} />}
    {sub === 'tasks' && <section className={css.pendingPanel} aria-label="检验任务">
      <h2>检验任务 · 接口待接入（C/B）</h2>
      <p>{'后台已有 workbench/quality-statistics、MES 相关路径与 admin/inspection-tasks/schedule，'
        + '但响应字段、资源枚举与逐行字段尚未确认；当前先以“检验记录 + 检验计划”承载，不把估算任务数当真实数据。'}</p>
      <ul className={css.pendingList}>
        <li>待确认字段：报检单号、关联项目/采购/到货、报检日期、计划完成时间、实际完成时间、检验数量、不合格数量、结论、状态、是否超期</li>
        <li>已有入口：GET workbench/quality-statistics（权限 shaoshi.mes.quality.tasks:list；响应字段当前为空）</li>
        <li>MES 资源：projects/{'{'}code{'}'}/mes/{'{'}resource{'}'} 与 admin/inspection-tasks/schedule 字段待后台确认</li>
        <li>确认后页面将提供检验任务队列、检验任务详情及与检验记录/异常的关联；未确认前不显示数量与写入口</li>
      </ul>
    </section>}
  </>
}

/** 不合格与异常页签：不合格品单与质量异常分别检索、查看详情并接收对象级写操作入口。 */
export function QualityIssuesTab({ snapshot, workspace, onAskAssistant, onRequestWrite }: TabProps) {
  const [sub, setSub] = useState<'ncm' | 'exceptions'>('ncm')
  const changeSub = useCallback((value: string) => {
    if (value === 'ncm' || value === 'exceptions') setSub(value)
  }, [])
  return <>
    <ManagementTabs label="不合格与异常视图" value={sub} variant="segmented" onChange={changeSub} items={ISSUE_TABS} />
    {sub === 'ncm' && <QualityDataWorkbench key="ncm" title="不合格品单" ariaLabel="不合格品单"
      read={snapshot?.['ncm-orders']} items={workspace.ncm} assistantPrompts={NCM_PROMPTS}
      note="不合格品单字段完整时可登记处置；写操作需二次确认，提交成功后自动重新读取质量数据；处置审批请回到业务单据流程。"
      writeKind="ncm" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
    {sub === 'exceptions' && <QualityDataWorkbench key="exceptions" title="质量异常" ariaLabel="质量异常"
      read={snapshot?.['quality-exceptions']} items={workspace.exceptions} assistantPrompts={EXCEPTION_PROMPTS}
      note="质量异常字段完整时可更新异常进展；写操作需二次确认，提交成功后自动重新读取质量数据；登记、转派与关闭请回到业务单据流程。"
      writeKind="exception" onAskAssistant={onAskAssistant} onRequestWrite={onRequestWrite} />}
  </>
}

/** 闭环与追溯页签：到货批次关联保留只读台账；CAPA 与放行说明缺口，并提供质量异常整改措施写入口。 */
export function QualityClosureTab({ snapshot, workspace, onAskAssistant, onRequestWrite }: TabProps) {
  const [sub, setSub] = useState<'arrivals' | 'capa'>('arrivals')
  const changeSub = useCallback((value: string) => {
    if (value === 'arrivals' || value === 'capa') setSub(value)
  }, [])
  return <>
    <ManagementTabs label="闭环与追溯视图" value={sub} variant="segmented" onChange={changeSub} items={CLOSURE_TABS} />
    {sub === 'arrivals' && <QualityDataWorkbench key="arrivals" title="到货批次关联" ariaLabel="到货批次关联"
      read={snapshot?.arrivals} items={workspace.arrivals} assistantPrompts={ARRIVAL_PROMPTS}
      note="只读视图：按到货记录核对关联检验与质量异常；批次放行状态需以后台正式接口为准。"
      onAskAssistant={onAskAssistant} />}
    {sub === 'capa' && <>
      <section className={css.pendingPanel} aria-label="CAPA 与放行">
        <h2>CAPA / 批次放行 · 接口待接入（C）</h2>
        <p>当前没有正式只读或写接口，页面不以静态流程冒充闭环结果；已有到货批次与检验、异常关联线索用于追溯。</p>
        <ul className={css.pendingList}>
          <li>CAPA 查询计划字段：主键、关联异常/审核发现/项目、计划完成日期、状态、验证和关闭时间；区分七日内到期与逾期</li>
          <li>批次质量状态计划字段：批次号、项目/物料、计量单位、质量放行状态、让步接收含义与有效范围</li>
          <li>已有替代线索：arrivals、inspections、ncm-orders、quality-exceptions 按 ID 可核对关联；不能据此推断放行状态</li>
          <li>缺口：qa_capa_actions / qwh_lots 正式查询与写入契约、CP/验证流程、批次放行写权限</li>
        </ul>
      </section>
      <section className={css.pendingPanel} aria-label="整改措施维护">
        <h2>整改措施维护（质量异常）</h2>
        <p>CAPA 独立查询与写入接口尚未发布；当前可直接维护质量异常的根因、纠正措施与预防措施，提交后由后台更新并重新读取质量数据。</p>
        {workspace.exceptions.length === 0
          ? <p>当前没有可维护整改措施的质量异常记录。</p>
          : <ul className={css.capaList}>
            {workspace.exceptions.map((item) => {
              const actionView = qualityActionView('exception', item.record)
              return <li key={item.id} className={css.capaRow}>
                <span className={css.capaRowMain}>
                  <strong>{item.title}</strong>
                  <small>{item.summary}</small>
                </span>
                {onRequestWrite !== undefined && <button type="button" className={css.actionButton}
                  disabled={actionView.action === undefined} title={actionView.hint}
                  onClick={() => { if (actionView.action !== undefined) onRequestWrite(actionView.action) }}>
                  维护整改措施
                </button>}
              </li>
            })}
          </ul>}
      </section>
    </>}
  </>
}
