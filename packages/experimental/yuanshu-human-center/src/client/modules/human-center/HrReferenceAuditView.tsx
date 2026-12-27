/** 员工引用对账视图：只读展示跨库孤儿引用与员工主档部门/岗位不一致。 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { BusinessReadError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrDerivedFrame } from './HrDerivedFrame.tsx'
import { fetchHrReferenceAudit } from './hr-audit-source.ts'
import type { HrReferenceAudit } from './hr-audit-model.ts'
import { hrAuditDirectory, hrAuditDriftRows, hrAuditOrphanRows, type HrAuditDirectory } from './hr-audit-viewmodel.ts'
import { fetchHrOrgTree } from './hr-org-source.ts'
import type { HrDerivedState } from './useHrDerivedRows.ts'
import css from './hr-derived-views.module.css'

const EMPTY_DIRECTORY: HrAuditDirectory = { userNames: new Map(), departmentNames: new Map() }

/**
 * 读取并展示当前租户的员工引用对账结果，并并行读取组织目录把用户与部门编号翻译为名称。
 * @returns 员工引用对账专题视图。
 */
export function HrReferenceAuditView() {
  const [audit, setAudit] = useState<HrReferenceAudit>()
  const [directory, setDirectory] = useState<HrAuditDirectory>(EMPTY_DIRECTORY)
  const [state, setState] = useState<HrDerivedState>('loading')
  const [attempt, setAttempt] = useState(0)
  const [orphanPage, setOrphanPage] = useState(1)
  const [driftPage, setDriftPage] = useState(1)
  useEffect(() => {
    const controller = new AbortController()
    setState('loading')
    void fetchHrReferenceAudit(controller.signal).then((value) => {
      if (controller.signal.aborted) return
      setAudit(value)
      setState('ready')
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return
      setAudit(undefined)
      setDirectory(EMPTY_DIRECTORY)
      setState(error instanceof BusinessReadError && (error.status === 401 || error.status === 403) ? 'denied' : 'failure')
    })
    // 组织目录仅用于把编号翻译成名称；晚于对账返回时也不会阻塞或回滚对账结果。
    void fetchHrOrgTree(controller.signal).then((tree) => {
      if (!controller.signal.aborted) setDirectory(hrAuditDirectory(tree))
    }).catch(() => {
      if (!controller.signal.aborted) setDirectory(EMPTY_DIRECTORY)
    })
    return () => { controller.abort() }
  }, [attempt])
  const reload = useCallback(() => {
    setAttempt(value => value + 1)
    setOrphanPage(1)
    setDriftPage(1)
  }, [])
  const orphans = useMemo(() => audit === undefined ? [] : hrAuditOrphanRows(audit), [audit])
  const drifts = useMemo(() => audit === undefined ? [] : hrAuditDriftRows(audit, directory), [audit, directory])
  const orphanRange = pageWindow(orphans.length, orphanPage)
  const pageOrphans = orphans.slice(orphanRange.start, orphanRange.end)
  const driftRange = pageWindow(drifts.length, driftPage)
  const pageDrifts = drifts.slice(driftRange.start, driftRange.end)
  const changeOrphanPage = useCallback((next: number) => { setOrphanPage(next) }, [])
  const changeDriftPage = useCallback((next: number) => { setDriftPage(next) }, [])
  return <HrDerivedFrame title="员工引用对账" state={state} reload={reload}
    description="只读列出本租户跨库孤儿员工引用及员工主档与用户账号的部门、岗位不一致；结果以后台对账数据为准。">
    <div className={css.statGrid}>
      <div className={css.stat}><span>孤儿引用项</span><strong>{orphans.length}</strong><small>业务表仍引用不存在的员工主档</small></div>
      <div className={css.stat}><span>部门或岗位不一致</span><strong>{drifts.length}</strong><small>员工主档与用户账号对照</small></div>
    </div>
    <section className={css.panel} aria-label="孤儿员工引用">
      <h2 className={css.sectionTitle}>孤儿员工引用</h2>
      {orphans.length === 0 ? <p className={css.message}>未发现孤儿员工引用。</p> : <>
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead><tr><th>引用表</th><th>员工</th><th>引用记录数</th></tr></thead>
            <tbody>{pageOrphans.map(row => <tr key={row.key}>
              <td>{row.table}</td><td>{row.employee}</td><td>{row.count}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <ListPagination page={orphanRange.page} pageCount={orphanRange.pageCount}
          onPage={changeOrphanPage} ariaLabel="孤儿员工引用分页" />
      </>}
    </section>
    <section className={css.panel} aria-label="部门与岗位不一致">
      <h2 className={css.sectionTitle}>部门与岗位不一致</h2>
      {drifts.length === 0 ? <p className={css.message}>未发现部门或岗位不一致。</p> : <>
        <div className={css.tableWrap}>
          <table className={css.table}>
            <thead><tr>
              <th>用户</th><th>员工主档部门</th><th>用户账号部门</th><th>用户部门不一致</th><th>岗位不一致</th>
            </tr></thead>
            <tbody>{pageDrifts.map(row => <tr key={row.key}>
              <td>{row.user}</td><td>{row.memberDepartment}</td><td>{row.userDepartment}</td>
              <td>{row.userDrift}</td><td>{row.positionDrift}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <ListPagination page={driftRange.page} pageCount={driftRange.pageCount}
          onPage={changeDriftPage} ariaLabel="部门与岗位不一致分页" />
      </>}
    </section>
  </HrDerivedFrame>
}
