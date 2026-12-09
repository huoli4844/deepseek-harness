/** 人力中心容器：加载员工生命周期概览；不在展示层读取接口。 */
import { useEffect, useMemo, useState } from 'react'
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
    void fetchHumanRecordCounts(controller.signal, (value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).then((value) => {
      if (!controller.signal.aborted) setRecordCounts(value)
    }).catch(() => {}).finally(() => { if (!controller.signal.aborted) setRecordsLoading(false) })
    return () => { controller.abort() }
  }, [])
  const board = useMemo(() => humanBoard(overview), [overview])
  return <div className={css.page}>
    <HumanScreen board={board} records={humanRecordItems(recordCounts)}
      loading={loading} recordsLoading={recordsLoading} error={error} />
  </div>
}
