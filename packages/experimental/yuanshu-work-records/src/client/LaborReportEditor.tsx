/** 工时填报编辑器：同一天可添加多个项目分配，校验后逐条写入并汇总当日工时。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import {
  type LaborDraft, type RegistrationProject, type WorkbenchT,
  laborTypes, registrationWriteError, saveLabor, validLaborHours,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import css from './labor-report.module.css'

type TextKey = Parameters<WorkbenchT>[0]

/** 单条项目分配初始值；recordId 存在表示编辑已有记录。 */
export interface LaborAllocationInitial {
  readonly recordId?: number
  readonly projectCode: string
  readonly hours: string
  readonly workType: string
  readonly description: string
}

/** 编辑器初始状态。 */
export interface LaborEditorInitial {
  readonly mode: 'add' | 'edit'
  readonly workDate: string
  readonly allocations: readonly LaborAllocationInitial[]
}

interface AllocationRow extends LaborAllocationInitial {
  readonly key: string
}

/** 工时填报编辑器属性。 */
export interface LaborReportEditorProps {
  readonly t: WorkbenchT
  readonly projects: readonly RegistrationProject[]
  readonly initial: LaborEditorInitial
  readonly onCancel: () => void
  readonly onSaved: () => void
  readonly onPartialSave: () => void
}

/**
 * 渲染单日多项目工时填报表单。
 * @param props - 文案、项目目录、初始值及保存回调。
 * @returns 工时编辑区域。
 */
export function LaborReportEditor({ t, projects, initial, onCancel, onSaved, onPartialSave }: LaborReportEditorProps) {
  const [workDate, setWorkDate] = useState(initial.workDate)
  const [allocations, setAllocations] = useState<readonly AllocationRow[]>(() => initial.allocations.map(
    (item, index) => ({ ...item, key: `allocation-${index}` })))
  const [error, setError] = useState<TextKey>()
  const [busy, setBusy] = useState(false)
  const nextKey = useRef(initial.allocations.length)
  const activeRef = useRef<AbortController>(undefined)
  useEffect(() => () => { activeRef.current?.abort() }, [])
  const update = useCallback((key: string, patch: Partial<LaborAllocationInitial>) => {
    setAllocations(previous => previous.map(row => row.key === key ? { ...row, ...patch } : row))
  }, [])
  const addRow = useCallback(() => {
    const used = new Set(allocations.map(row => row.projectCode))
    const projectCode = projects.find(project => !used.has(project.code))?.code ?? projects[0]?.code ?? ''
    const key = `allocation-${nextKey.current++}`
    setAllocations(previous => [...previous, { key, projectCode, hours: '', workType: 'direct', description: '' }])
  }, [allocations, projects])
  const removeRow = useCallback((key: string) => {
    setAllocations(previous => previous.length > 1 ? previous.filter(row => row.key !== key) : previous)
  }, [])
  const submit = (): void => {
    if (busy) return
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(workDate)) { setError('laborReport.dateError'); return }
    if (allocations.length === 0 || allocations.some(row => row.projectCode === '')) {
      setError('labor.projectRequired'); return
    }
    if (allocations.some(row => !validLaborHours(row.hours))) { setError('labor.hoursError'); return }
    const controller = new AbortController()
    activeRef.current = controller
    setBusy(true)
    setError(undefined)
    const save = async (): Promise<void> => {
      let saved = 0
      try {
        for (const row of allocations) {
          const draft: LaborDraft = {
            work_date: workDate, hours: row.hours.trim(), work_type: row.workType, description: row.description.trim(),
          }
          await saveLabor(row.projectCode, row.recordId, draft, controller.signal)
          saved += 1
        }
        if (!controller.signal.aborted) onSaved()
      } catch (failure: unknown) {
        if (controller.signal.aborted) return
        if (saved > 0) onPartialSave()
        else setError(registrationWriteError(failure))
      } finally {
        if (controller.signal.aborted) return
        activeRef.current = undefined
        setBusy(false)
      }
    }
    void save()
  }
  const totalHours = allocations.reduce((sum, row) => sum + (Number(row.hours) || 0), 0)
  const totalProjects = new Set(allocations.map(row => row.projectCode).filter(code => code !== '')).size
  const title = initial.mode === 'edit' ? t('labor.edit') : t('labor.add')
  return <section className={css.editor} aria-label={title}>
    <header className={css.editorHead}>
      <h2>{title}</h2>
      {initial.mode === 'add' && <p className={css.hint}>{t('laborReport.multiProjectHint')}</p>}
    </header>
    <form className={css.form} onSubmit={(event) => { event.preventDefault(); submit() }}>
      <label className={`${css.field} ${css.dateField}`}>{t('labor.work_date')}
        <input type="date" value={workDate} disabled={busy} onChange={(event) => { setWorkDate(event.target.value) }} />
      </label>
      <div className={css.allocations}>
        {allocations.map((row, index) => <div key={row.key} className={css.allocationRow} data-index={index}>
          <label className={css.field}>{t('labor.project')}
            <select value={row.projectCode} disabled={busy || row.recordId !== undefined}
              onChange={(event) => { update(row.key, { projectCode: event.target.value }) }}>
              <option value="">{t('registration.selectProject')}</option>
              {projects.map(project => <option key={project.code} value={project.code}>{project.code} {project.name}</option>)}
            </select>
          </label>
          <label className={css.field}>{t('labor.work_type')}
            <select value={row.workType} disabled={busy}
              onChange={(event) => { update(row.key, { workType: event.target.value }) }}>
              {laborTypes.map(type => <option key={type} value={type}>{t(`labor.${type}`)}</option>)}
            </select>
          </label>
          <label className={css.field}>{t('labor.hours')}
            <input inputMode="decimal" placeholder={t('laborReport.hoursPlaceholder')} value={row.hours} disabled={busy}
              onChange={(event) => { update(row.key, { hours: event.target.value }) }} />
          </label>
          <label className={`${css.field} ${css.allocationDescription}`}>{t('labor.description')}
            <textarea rows={2} placeholder={t('labor.descriptionPlaceholder')} value={row.description} disabled={busy}
              onChange={(event) => { update(row.key, { description: event.target.value }) }} />
          </label>
          {initial.mode === 'add' && allocations.length > 1 && <button type="button" className={css.removeAllocation}
            disabled={busy} aria-label={`${t('labor.removeItem')} ${String(index + 1)}`}
            onClick={() => { removeRow(row.key) }}>{t('labor.removeItem')}</button>}
        </div>)}
      </div>
      {error !== undefined && <p role="alert" className={css.alert}>{t(error)}</p>}
      <div className={css.editorFooter}>
        {initial.mode === 'add' && <Button type="button" size="sm" variant="outline" disabled={busy || projects.length === 0}
          onClick={addRow}>{t('laborReport.addProject')}</Button>}
        <span className={css.dayTotal}>{t('laborReport.dayTotal', {
          hours: totalHours.toFixed(2), projects: String(totalProjects),
        })}</span>
        <div className={css.formActions}>
          <Button type="submit" size="sm" variant="primary" disabled={busy}>{t('registration.save')}</Button>
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={onCancel}>{t('registration.cancel')}</Button>
        </div>
      </div>
    </form>
  </section>
}
