/** 组织与编制阶段总览：按内容高度均衡分区展示指标带、部门与健康度、关注与编制规划。 */
import type { HrOrgOverviewModel, HrOrgTarget } from './hr-org-model.ts'
import { HR_ORG_PENDING } from './hr-org-viewmodel.ts'
import { HrOrgDepartmentTable } from './HrOrgTables.tsx'
import css from './human-center.module.css'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'
import layout from './human-workbench-layout.module.css'
import tiles from './human-workbench-tiles.module.css'

/**
 * 渲染组织与编制总览；指标缺失或读取失败时保留占位与状态说明。
 * @param props - 总览模型、加载/失败状态与下钻回调。
 * @returns 组织与编制总览内容。
 */
export function HrOrgOverview({ model, loading, failed, onRetry, onOpenTarget, onOpenDepartment }: {
  readonly model: HrOrgOverviewModel | undefined
  readonly loading: boolean
  readonly failed: boolean
  readonly onRetry: () => void
  readonly onOpenTarget: (target: HrOrgTarget) => void
  readonly onOpenDepartment: (departmentId: number) => void
}) {
  if (loading && model === undefined) return <p className={derivedCss.message} role="status">正在读取组织与编制数据…</p>
  if (failed || model === undefined) {
    return <p className={derivedCss.alert} role="alert">组织与编制数据读取失败。
      <button type="button" className={derivedCss.actionButton} onClick={onRetry}>重试</button></p>
  }
  return <div className={derivedCss.view}>
    <section className={layout.kpiSection} aria-label="组织与编制关键指标">
      <div className={layout.metaRow}>
        <span className={layout.notice}>组织、岗位与职级来自现有目录接口；核定编制等尚无正式接口的指标保留占位，不推算数值。</span>
        <button type="button" className={derivedCss.actionButton} onClick={onRetry}>刷新</button>
      </div>
      <div className={css.hrIntroGrid}>
        {model.kpis.map(kpi => <div key={kpi.id} className={css.hrIntroStat} data-tone={kpi.tone}>
          <span>{kpi.label}</span>
          <strong>{kpi.value}</strong>
          <small>{kpi.note}</small>
        </div>)}
      </div>
    </section>

    <section className={derivedCss.panel} aria-label="部门概览">
      <header className={derivedCss.header}>
        <div>
          <h2>一级部门</h2>
          <p>按组织树一级部门汇总启用账号；完整层级、负责人、编码与直属成员在办理视图的组织树查看。</p>
        </div>
      </header>
      {model.topDepartments.length === 0
        ? <p className={derivedCss.message}>{model.departmentNotice}</p>
        : <HrOrgDepartmentTable rows={model.topDepartments} onOpen={onOpenDepartment} />}
    </section>

    <section className={derivedCss.panel} aria-label="组织结构健康度">
      <header className={derivedCss.header}>
        <div>
          <h2>组织结构健康度</h2>
          <p>按组织树与启用账号派生层级、部门规模与未分配比例；核定编制、管理幅度与人均成本待后台字段确认。</p>
        </div>
      </header>
      {model.health.length === 0
        ? <p className={derivedCss.message}>{model.departmentNotice === '' ? '暂无组织结构健康度数据。' : model.departmentNotice}</p>
        : <div className={layout.cardGrid}>
          {model.health.map(item => <div key={item.id} className={tiles.miniStat}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.note}</small>
          </div>)}
        </div>}
    </section>

    <section className={derivedCss.panel} aria-label="组织与编制关注">
      <header className={derivedCss.header}>
        <div>
          <h2>组织与编制关注</h2>
          <p>公共关注项来自组织成员、岗位与职级目录，不代替个人待办。</p>
        </div>
      </header>
      {model.focuses.length === 0
        ? <p className={derivedCss.message}>{model.partialUnavailable ? '部分目录读取失败，关注项暂不可用。' : '暂无组织与编制关注项。'}</p>
        : <div className={orgCss.focusGrid}>
          {model.focuses.map(item => <div key={item.key} className={orgCss.focusCard} data-tone={item.tone}>
            <span>{item.label}</span>
            <strong>{item.value}</strong>
            <small>{item.note}</small>
            <button type="button" className={derivedCss.actionButton}
              onClick={() => {
                if (item.key === 'unassigned') onOpenDepartment(0)
                else onOpenTarget(item.target)
              }}>{item.actionLabel}</button>
          </div>)}
        </div>}
      {model.focuses.length > 0 && model.partialUnavailable
        && <p className={derivedCss.hint}>部分目录读取失败或权限受限，相关关注项暂不完整。</p>}
    </section>

    <section className={derivedCss.panel} aria-label="编制与组织规划">
      <header className={derivedCss.header}>
        <div>
          <h2>编制与组织规划</h2>
          <p>当前接口尚未提供核定编制、编制申请、组织变更与人力规划，先保留 C 类占位。</p>
        </div>
      </header>
      <div className={layout.cardGrid}>
        {HR_ORG_PENDING.map(item => <div key={item.id} className={css.hrIntroStat}>
          <span>{item.label} <span className={css.hrTag} data-tone="warn">C · 待接入</span></span>
          <strong>— — —</strong>
          <small>{item.note}</small>
        </div>)}
      </div>
      <p className={derivedCss.hint}>
        现有正式接口覆盖组织树、部门成员、岗位目录与职级目录；编制核定、组织变更版本与人力规划待后台提供正式字段契约后再接入。
      </p>
    </section>
  </div>
}
