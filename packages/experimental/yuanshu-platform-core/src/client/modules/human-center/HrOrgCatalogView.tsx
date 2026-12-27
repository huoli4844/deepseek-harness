/** 岗位与职级办理视图：分别展示标准岗位目录与职级目录，支持关键字筛选并单独提示读取状态。 */
import { useMemo, useState } from 'react'
import { HrOrgJobGradeTable } from './HrOrgTables.tsx'
import { HrOrgPositionCards } from './HrOrgPositionCards.tsx'
import { catalogSummary, orgPartStatus } from './hr-org-viewmodel.ts'
import type { HrOrgSnapshot } from './hr-org-model.ts'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'

/**
 * 渲染岗位与职级目录；按目录展示总数、说明完整情况并支持跳转薪酬带宽台账。
 * @param props - 组织与编制快照、加载/失败状态、重试回调与台账跳转回调。
 * @returns 岗位与职级办理视图。
 */
export function HrOrgCatalogView({ snapshot, loading, failed, reload, onOpenLedger }: {
  readonly snapshot: Pick<HrOrgSnapshot, 'positions' | 'jobGrades'> | undefined
  readonly loading: boolean
  readonly failed: boolean
  readonly reload: () => void
  readonly onOpenLedger: () => void
}) {
  const positionsPart = snapshot?.positions
  const gradesPart = snapshot?.jobGrades
  const positionState = orgPartStatus(loading, failed, positionsPart)
  const gradeState = orgPartStatus(loading, failed, gradesPart)
  const positions = positionsPart?.state === 'ready' ? positionsPart.data : undefined
  const grades = gradesPart?.state === 'ready' ? gradesPart.data : undefined
  const [query, setQuery] = useState('')
  const keyword = query.trim().toLowerCase()
  const visiblePositions = useMemo(() => positions === undefined ? undefined : (keyword === '' ? positions
    : positions.filter(item => [item.name, item.code, item.description, item.sequence]
      .join(' ').toLowerCase().includes(keyword))), [positions, keyword])
  const visibleGrades = useMemo(() => grades === undefined ? undefined : (keyword === '' ? grades
    : grades.filter(item => [item.name, item.code, item.description]
      .join(' ').toLowerCase().includes(keyword))), [grades, keyword])
  const positionSummary = positions === undefined ? undefined : catalogSummary(positions)
  const gradeSummary = grades === undefined ? undefined : catalogSummary(grades)
  return <section className={derivedCss.view} aria-label="岗位与职级">
    <header className={derivedCss.header}>
      <div>
        <h2>岗位与职级</h2>
        <p>标准岗位与职级来自现有目录接口；薪酬带宽记录在岗位薪酬带宽台账，本视图不推算薪酬区间。</p>
      </div>
      <div className={orgCss.headerActions}>
        <input className={orgCss.treeSearch} type="search" aria-label="搜索岗位与职级"
          placeholder="按名称、编码或说明搜索" value={query}
          onChange={(event) => { setQuery(event.target.value) }} />
        <button type="button" className={derivedCss.actionButton} onClick={onOpenLedger}>查看岗位薪酬带宽台账</button>
        <button type="button" className={derivedCss.actionButton} disabled={loading} onClick={reload}>刷新</button>
      </div>
    </header>

    <section className={derivedCss.panel} aria-label="标准岗位目录">
      <header className={derivedCss.header}>
        <div>
          <h2>标准岗位</h2>
          <p>{positionSummary === undefined
            ? '读取岗位目录后按接口字段展示。'
            : `共 ${String(positionSummary.total)} 个 · 有职责说明 ${String(positionSummary.described)} 个`}</p>
        </div>
      </header>
      {positionState === 'loading' && <p className={derivedCss.message} role="status">正在读取岗位目录…</p>}
      {positionState === 'denied' && <p className={derivedCss.alert} role="alert">当前账号没有读取岗位目录的权限。</p>}
      {positionState === 'failure' && <p className={derivedCss.alert} role="alert">岗位目录读取失败。
        <button type="button" className={derivedCss.actionButton} onClick={reload}>重试</button></p>}
      {positionState === 'ready' && (positions === undefined || positions.length === 0
        ? <p className={derivedCss.message}>暂无岗位目录数据。</p>
        : visiblePositions !== undefined && visiblePositions.length === 0
          ? <p className={derivedCss.hint}>没有匹配的岗位。</p>
          : <><p className={derivedCss.hint}>显示 {visiblePositions?.length ?? 0} / {positions.length} 个</p>
            <HrOrgPositionCards positions={visiblePositions ?? []} /></>)}
    </section>

    <section className={derivedCss.panel} aria-label="职级目录">
      <header className={derivedCss.header}>
        <div>
          <h2>职级目录</h2>
          <p>{gradeSummary === undefined
            ? '读取职级目录后按接口字段展示。'
            : `共 ${String(gradeSummary.total)} 个 · 有说明 ${String(gradeSummary.described)} 个`}</p>
        </div>
      </header>
      {gradeState === 'loading' && <p className={derivedCss.message} role="status">正在读取职级目录…</p>}
      {gradeState === 'denied' && <p className={derivedCss.alert} role="alert">当前账号没有读取职级目录的权限。</p>}
      {gradeState === 'failure' && <p className={derivedCss.alert} role="alert">职级目录读取失败。
        <button type="button" className={derivedCss.actionButton} onClick={reload}>重试</button></p>}
      {gradeState === 'ready' && (grades === undefined || grades.length === 0
        ? <p className={derivedCss.message}>暂无职级目录数据。</p>
        : visibleGrades !== undefined && visibleGrades.length === 0
          ? <p className={derivedCss.hint}>没有匹配的职级。</p>
          : <><p className={derivedCss.hint}>显示 {visibleGrades?.length ?? 0} / {grades.length} 个</p>
            <HrOrgJobGradeTable grades={visibleGrades ?? []} /></>)}
    </section>
  </section>
}
