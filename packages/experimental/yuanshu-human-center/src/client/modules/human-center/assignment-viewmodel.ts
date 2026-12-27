/** 项目用户投入证据分析；只确认可见项目分配，不用员工编号猜测账号关联。 */
import type { ManagementPeriod } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { periodContains } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { managementId, managementDate } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { ArchiveRow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { HumanProjectEvidence, HumanRead } from './decision-model.ts'

/** 分开呈现当前分配与所选月份实际工时；部分项目不可见时不判定无投入。 */
export function assignmentDecision(read: HumanRead<readonly HumanProjectEvidence[]> | undefined, month: string, mode: ManagementPeriod = 'month') {
  if (read?.state !== 'ready') {
    return { rows: [], coverage: '项目投入数据尚未就绪', hours: undefined, recordedHours: undefined, absent: undefined }
  }
  const allLabor = read.data.every(project => project.labor.state === 'ready')
  const allMembers = read.data.every(project => project.members.state === 'ready' && project.members.data.every(row => ['0', '1'].includes(String(row.status))))
  const users = new Map<string, { name: string; projects: Set<string>; load: number; loadKnown: boolean; hours: number; pending: number }>()
  let hours = 0, validHours = true
  for (const project of read.data) {
    if (project.members.state === 'ready') for (const row of project.members.data) {
      if (String(row.status) !== '1') continue
      const id = managementId(row.user_id)
      if (!id) { validHours = false; continue }
      const user = users.get(id) ?? { name: typeof row.user_name === 'string' && row.user_name ? row.user_name : `账号 #${id}`, projects: new Set<string>(), load: 0, loadKnown: true, hours: 0, pending: 0 }
      user.projects.add(project.name)
      const load = typeof row.load_percent === 'number' || typeof row.load_percent === 'string' && row.load_percent.trim() ? Number(row.load_percent) : NaN
      if (!Number.isFinite(load) || load < 0) user.loadKnown = false
      else user.load += load
      users.set(id, user)
    }
    if (project.labor.state !== 'ready') continue
    for (const row of project.labor.data) {
      const date = managementDate(row.work_date)
      if (!date) { validHours = false; continue }
      if (!periodContains(date.slice(0, 7), month, mode)) continue
      const value = typeof row.hours === 'number' || typeof row.hours === 'string' && row.hours.trim() ? Number(row.hours) : NaN
      if (!Number.isFinite(value) || value < 0) { validHours = false; continue }
      if (row.status === 'rejected' || row.status === 'draft') continue
      const id = managementId(row.user_id)
      if (!id) { validHours = false; continue }
      const user = users.get(id) ?? { name: `账号 #${id}`, projects: new Set<string>(), load: 0, loadKnown: false, hours: 0, pending: 0 }
      if (row.status === 'approved') { user.hours += value; hours += value }
      else if (row.status === 'submitted') user.pending += value
      else { validHours = false; continue }
      users.set(id, user)
    }
  }
  const complete = allLabor && allMembers && validHours
  const recordedHours = allLabor && validHours
    ? [...users.values()].reduce((sum, user) => sum + user.hours + user.pending, 0) : undefined
  const rows: readonly ArchiveRow[] = [...users].map(([id, user]) => ({ key: id, cells: {
    name: user.name, projects: [...user.projects].join('、') || '未发现有效项目分配',
    load: allMembers && user.loadKnown ? user.load : undefined,
    hours: allLabor && validHours ? user.hours : undefined, pending: allLabor && validHours ? user.pending : undefined,
    issue: !complete ? '数据不完整，待核实' : user.loadKnown && user.load > 100 ? '当前分配超过 100%'
      : recordedHours === 0 ? '本期工时尚未录入或未同步'
        : user.hours + user.pending === 0 ? '所选期间未见已提交工时' : '已有投入记录（完整性待核实）',
  } }))
  return { rows, coverage: `项目工时 ${read.data.filter(p => p.labor.state === 'ready').length}/${read.data.length} 个，成员分配 ${read.data.filter(p => p.members.state === 'ready').length}/${read.data.length} 个`,
    hours: allLabor && validHours ? hours : undefined,
    recordedHours,
    absent: complete ? [...users.values()].filter(user => user.projects.size > 0 && user.hours + user.pending === 0).length : undefined }
}
