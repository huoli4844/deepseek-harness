/** 人力中心容器：加载员工生命周期概览并提供手动刷新；不在展示层读取接口。 */
import { useEffect, useMemo, useState } from 'react'
import { Button, IconRefreshOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { fetchHrLifecycleOverview } from './lifecycle-source.ts'
import type { HrLifecycleOverview } from './lifecycle-source.ts'
import { humanBoard } from './viewmodel.ts'
import { fetchHumanRecordCounts } from './records-source.ts'
import type { HumanRecordCount } from './records-source.ts'
import { humanRecordItems } from './records-viewmodel.ts'
import { HumanScreen } from './HumanScreen.tsx'
import css from './human-center.module.css'

/** 展示本人有权访问的人力资源概览。 */
export function HumanCenter() {
  const [overview, setOverview] = useState<HrLifecycleOverview>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [recordCounts, setRecordCounts] = useState<readonly HumanRecordCount[]>()
  const [recordsLoading, setRecordsLoading] = useState(true)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    setOverview(undefined)
    setLoading(true)
    setError(false)
    setRecordCounts(undefined)
    setRecordsLoading(true)
    void fetchHrLifecycleOverview(controller.signal).then((value) => {
      if (!controller.signal.aborted) setOverview(value)
    }).catch(() => {
      if (!controller.signal.aborted) { setOverview(undefined); setError(true) }
    }).finally(() => { if (!controller.signal.aborted) setLoading(false) })
    void fetchHumanRecordCounts(controller.signal).then((value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).finally(() => { if (!controller.signal.aborted) setRecordsLoading(false) })
    return () => { controller.abort() }
  }, [revision])
  const board = useMemo(() => humanBoard(overview), [overview])
  return <div className={css.page}>
    <div className={css.toolbar}>
      <span>员工状态、司龄及最近变更</span>
      <Button size="sm" variant="toolbar" disabled={loading} aria-label="刷新人力数据" title="刷新人力数据"
        icon={<IconRefreshOutlineRegular size={16} />} onClick={() => { setRevision(value => value + 1) }} />
    </div>
    <HumanScreen board={board} records={humanRecordItems(recordCounts)}
      loading={loading} recordsLoading={recordsLoading} error={error} />
  </div>
}
