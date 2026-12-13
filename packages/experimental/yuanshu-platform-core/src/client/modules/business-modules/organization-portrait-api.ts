/** 读取人员岗位任职记录；只解析当前用户可见的正式接口字段，不推断个人能力。 */

/** 人员实际任职信息。 */
export interface MemberPosition {
  readonly name: string
  readonly category: string
  readonly level: string
  readonly primary: boolean
  readonly startDate: string
  readonly endDate: string
}

function record(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : undefined
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** 按用户 ID 查询任职，并再次校验每条记录的归属。 */
export async function loadMemberPositions(userId: number, signal: AbortSignal): Promise<readonly MemberPosition[]> {
  const token = localStorage.getItem('workbench-client-token')
  if (!token) throw new Error('YuanShu login required')
  const headers = new Headers({ authorization: `Bearer ${token}`,
    'X-Active-Tenant': localStorage.getItem('yuanshu-active-tenant') ?? '' })
  const response = await fetch(`/yuanshu-workbench/user-positions?user_id=${userId}`, { headers, signal })
  if (!response.ok) throw new Error('YuanShu position request failed')
  const data = record(record(await response.json())?.data)
  if (!Array.isArray(data?.list)) throw new Error('Invalid YuanShu position response')
  const positions: MemberPosition[] = []
  for (const entry of data.list) {
    const row = record(entry)
    if (!row || row.user_id !== userId || row.status === 0) continue
    const position = record(row.position)
    const name = text(row.position_name) || text(position?.name)
    if (!name) continue
    positions.push({ name, category: text(row.position_category) || text(row.category) || text(position?.category),
      level: text(row.position_level) || text(row.level) || text(position?.level), primary: row.is_primary === true,
      startDate: text(row.effective_from) || text(row.start_date),
      endDate: text(row.effective_to) || text(row.end_date) })
  }
  return positions.sort((a, b) => Number(b.primary) - Number(a.primary))
}
