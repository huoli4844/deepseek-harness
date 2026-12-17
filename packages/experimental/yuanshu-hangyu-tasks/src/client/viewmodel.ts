/** 航宇个人待办筛选与统计，只处理传入快照，不访问网络或界面。 */
import type { HangyuTodoItem, Selection } from './model.ts'

const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' })
function stamp(value: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : ''
}

/** 类型只用于本地检索，不修改员工记录。 */
export const kinds = ['任务', '里程碑', '会议', '风险', '文档'] as const
/** 状态由完成标记与截止时间组合得到。 */
export const statuses = ['全部事项', '待跟进', '今日到期', '已逾期', '已完成'] as const

function classify(text: string): typeof kinds[number] {
  if (/风险|隐患|异常|故障/u.test(text)) return '风险'
  if (/里程碑|关键节点|上线节点/u.test(text)) return '里程碑'
  if (/会议|例会|评审会|开会|周会/u.test(text)) return '会议'
  if (/文档|报告|清单|方案|纪要|图纸/u.test(text)) return '文档'
  return '任务'
}

function project(item: HangyuTodoItem, now: number, today: string) {
  const due = stamp(item.dueAt)
  const dueToday = !item.done && due.startsWith(today)
  const overdue = !item.done && item.dueAt !== null && Date.parse(item.dueAt) < now
  const status = item.done ? '已完成' : overdue ? '已逾期' : dueToday ? '今日到期' : '待跟进'
  const updated = stamp(item.updatedAt)
  const priority = item.priority ?? '未设置'
  return { ...item, status, overdue, dueToday, kind: classify(`${item.title} ${item.note ?? ''}`),
    priorityLabel: priority, priorityTone: ({ P0: 'red', P1: 'orange', P2: 'blue', P3: 'green',
      高: 'red', 中: 'gold', 低: 'green', 未设置: 'none' })[priority],
    dueText: due || null, dueLabel: due ? due.slice(5, 16) : '未设置', updated,
    updateLabel: updated.slice(5, 16), inputTime: due.replace(' ', 'T'),
    tone: item.done ? 'green' : overdue ? 'red' : dueToday ? 'gold' : 'blue' }
}

/** 将航宇待办映射为面板展示模型。 */
export function todoViewModel(items: readonly HangyuTodoItem[], selection: Selection = {}, now = Date.now()) {
  const today = date.format(now).slice(0, 10)
  const all = items.map(item => project(item, now, today))
  const { status = statuses[0], kind, sort, descending } = selection
  const rows = all.filter(row => (!kind || row.kind === kind) && (status === statuses[0]
    || (status === '待跟进' && !row.done) || (status === '今日到期' && row.dueToday) || row.status === status))
  const recent = [...rows].sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 3)
  if (sort) rows.sort((a, b) => {
    if (sort === 'priority') {
      if (!a.priority || !b.priority) return Number(!!b.priority) - Number(!!a.priority)
      const rank = { P0: 4, P1: 3, P2: 2, P3: 1, 高: 3, 中: 2, 低: 1 }
      return (rank[a.priority] - rank[b.priority]) * (descending ? -1 : 1)
    }
    return (a[sort] ?? '\uffff').localeCompare(b[sort] ?? '\uffff', 'zh-CN') * (descending ? -1 : 1)
  })
  const open = rows.filter(row => !row.done)
  const risks = open.filter(row => row.kind === '风险')
  const milestones = open.filter(row => row.kind === '里程碑')
  const cards = [
    { label: '待跟进事项', count: open.length, detail: `今日到期 ${open.filter(row => row.dueToday).length} 项　逾期 ${open.filter(row => row.overdue).length} 项`, tone: 'orange' },
    { label: '已完成事项', count: rows.length - open.length, detail: `共 ${rows.length} 项，剩余 ${open.length} 项`, tone: 'blue' },
    { label: '风险问题', count: risks.length, detail: `已逾期 ${risks.filter(row => row.overdue).length} 项`, tone: 'gold' },
    { label: '里程碑节点', count: milestones.length, detail: `本月到期 ${milestones.filter(row => row.dueText?.startsWith(today.slice(0, 7))).length} 项`, tone: 'purple' },
  ]
  return { rows, recent, cards, openCount: open.length, selection, status, empty: items.length === 0 }
}

/** 航宇待办面板展示模型。 */
export type TodoViewModel = ReturnType<typeof todoViewModel>

function estimateWidth(text: string, fontSize = 13): number {
  let width = 0
  for (const char of text) width += /[\u2e80-\uffff]/u.test(char) ? fontSize : fontSize * 0.6
  return Math.ceil(width)
}

/**
 * 按当前内容估算表格列宽：事项名称列返回 0 表示占用剩余宽度，其余列按文字长度收敛。
 * @param value - 待办展示模型。
 * @returns 六列宽度数组，单位像素；首项为 0 表示自适应。
 */
export function defaultColumnWidths(value: TodoViewModel): readonly number[] {
  const rows = value.rows
  const header = (label: string, sortKey: Selection['sort']): number =>
    estimateWidth(label) + 8 + (value.selection.sort === sortKey ? 14 : 0)
  const content = (texts: readonly string[], extra = 0): number =>
    Math.max(0, ...texts.map(text => estimateWidth(text) + extra))
  const widths = [
    header('事项类型', 'kind') + 22,
    Math.max(header('当前状态', 'status'), content(rows.map(row => row.status), 18)) + 22,
    Math.max(header('截止时间', 'dueAt'), content(rows.map(row => row.dueLabel))) + 22,
    Math.max(header('最近更新', 'updatedAt'), content(rows.map(row => row.updateLabel))) + 22,
    Math.max(header('优先级', 'priority'), content(rows.map(row => row.priorityLabel), 18)) + 22,
  ]
  return [0, ...widths]
}
