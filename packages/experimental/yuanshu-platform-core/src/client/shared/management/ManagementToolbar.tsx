/** 管理分析工具栏与汇报复核；只维护用户编辑草稿，不自动提交或改变业务数据。 */
import { useCallback, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchModal } from '../BusinessFormModal.tsx'
import { downloadManagementReport } from './report-source.ts'
import css from './management.module.css'

/** 月度切换和汇报复核弹窗；汇报生成后保留用户修改。 */
export function ManagementToolbar({ month, onMonth, scope, report, reportName, updated, showReport = true }: {
  readonly showReport?: boolean
  readonly month: string
  readonly onMonth: (month: string) => void
  readonly scope: string
  readonly report: string
  readonly reportName: string
  readonly updated?: string | undefined
}) {
  const [draft, setDraft] = useState<string>()
  const openReport = useCallback(() => { setDraft(report) }, [report])
  const closeReport = useCallback(() => { setDraft(undefined) }, [])
  const downloadReport = useCallback(() => {
    if (draft !== undefined) downloadManagementReport(draft, `${reportName}-${month}.md`)
  }, [draft, reportName, month])
  return <><div className={css.toolbar}><label>分析月份<input type="month" value={month}
    onChange={(event) => { if (/^\d{4}-(?:0[1-9]|1[0-2])$/u.test(event.target.value)) onMonth(event.target.value) }} /></label>
  <span>{scope}{updated ? ` · 更新于 ${updated}` : ''}</span>
  {showReport && <Button size="sm" variant="toolbar" onClick={openReport}>生成汇报摘要</Button>}
  </div><WorkbenchModal open={draft !== undefined} title="管理汇报复核" closeLabel="关闭"
    onClose={closeReport}>
    <div className={css.report}><p>根据当前可见数据生成，请核对后补充决策建议。下载会包含此处内容，请按公司要求保管。</p>
      <textarea aria-label="汇报内容" value={draft ?? ''} onChange={(event) => { setDraft(event.target.value) }} />
      <Button onClick={downloadReport}>下载汇报</Button>
    </div></WorkbenchModal></>
}
