/** 成员部门调整弹窗：按部门名称或编码搜索并选择目标部门，提交期间禁止重复操作。 */
import { useCallback, useMemo, useState } from 'react'
import { WorkbenchModal } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HrOrgDepartmentRow } from './hr-org-model.ts'
import css from './hr-org.module.css'

/**
 * 渲染成员部门调整弹窗；选择目标部门后由调用方提交并等待回执，失败时保留弹窗与错误。
 * @param props - 成员与当前部门信息、可选部门、提交状态、错误文案与回调。
 * @returns 部门选择弹窗。
 */
export function HrOrgDepartmentPicker({ memberName, currentDepartmentId, currentDepartmentName, departments,
  moving, error, onPick, onClose }: {
  readonly memberName: string
  readonly currentDepartmentId: number
  readonly currentDepartmentName: string
  readonly departments: readonly HrOrgDepartmentRow[]
  readonly moving: boolean
  readonly error: string | undefined
  readonly onPick: (department: HrOrgDepartmentRow) => void
  readonly onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (keyword === '') return departments
    return departments.filter(row => row.name.toLowerCase().includes(keyword)
      || row.code.toLowerCase().includes(keyword) || row.parentName.toLowerCase().includes(keyword))
  }, [departments, query])
  const close = useCallback(() => { if (!moving) onClose() }, [moving, onClose])
  return <WorkbenchModal open title={`调整「${memberName}」的部门`} closeLabel="关闭"
    onClose={close} maxWidth={460}>
    <div className={css.picker}>
      <p className={css.pickerLead}>
        当前部门：{currentDepartmentName}。选择目标部门后立即提交，原部门与目标部门的直属成员会同步更新。
      </p>
      {error !== undefined && <p className={css.pickerError} role="alert">{error}</p>}
      <input className={css.pickerSearch} type="search" aria-label="搜索目标部门"
        placeholder="输入部门名称或编码搜索" autoFocus value={query}
        onChange={(event) => { setQuery(event.target.value) }} />
      {filtered.length === 0
        ? <p className={css.pickerEmpty}>没有匹配的部门。</p>
        : <ul className={css.pickerList} aria-label="目标部门列表">
          {filtered.map(row => <li key={row.id}>
            <button type="button" className={css.pickerOption} disabled={moving || row.id === currentDepartmentId}
              onClick={() => { onPick(row) }}>
              <span className={css.pickerName}>{row.name}
                {row.id === currentDepartmentId && <span className={css.pickerCurrent}>当前</span>}</span>
              <small>{row.code === '' ? `部门 #${String(row.id)}` : row.code}
                {' · '}{row.parentName === '' ? '一级部门' : `上级 ${row.parentName}`}
                {' · '}含下级 {row.activeTotal} 人</small>
            </button>
          </li>)}
        </ul>}
      {moving && <p className={css.pickerMoving} role="status">正在调整部门…</p>}
    </div>
  </WorkbenchModal>
}
