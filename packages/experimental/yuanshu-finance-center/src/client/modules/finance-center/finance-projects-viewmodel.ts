/** 项目预算与成本投影：按风险排序项目，并生成预算、成本、分类证据和助手上下文。 */
import type { FinanceProjectViewItem, FinanceProjectsBoard } from './finance-projects-model.ts'
import { fieldsOf, money, projectBudgetState } from './finance-queue-helpers.ts'
import { projectEvidence } from './finance-queue-items.ts'
import type { FinanceBoard, FinanceProject } from './model.ts'

const FILTER_ORDER: Readonly<Record<FinanceProjectViewItem['filter'], number>> = { over: 0, incomplete: 1, healthy: 2 }

function utilizationOf(budget: bigint | null | undefined, cost: bigint | null | undefined): string | undefined {
  if (budget == null || cost == null || budget <= 0n) return undefined
  return `${(Number(cost * 10000n / budget) / 100).toFixed(1)}%`
}

function projectItem(row: FinanceProject): FinanceProjectViewItem {
  const budget = row.budget?.amount
  const cost = row.cost?.amount
  const filter = projectBudgetState(row)
  const over = filter === 'over'
  const known = filter !== 'incomplete'
  const variance = known && budget != null && cost != null ? cost - budget : undefined
  const utilization = utilizationOf(budget, cost)
  const code = row.code || '未登记编码'
  const name = row.name || code
  const gap = known ? (over ? variance : variance === undefined ? undefined : -variance) : undefined
  const amount = gap === undefined ? undefined : money(gap)
  const amountLabel = over ? '超预算' : known ? '预算结余' : undefined
  const nextStep = over ? '复核超支科目与原因，确认剩余完工投入；预算结余不等于利润。'
    : !known ? '补齐项目预算或累计成本后再判断超支风险，不用缺失值代替零。'
      : '核对预算执行与后续投入；当前预算结余不代表利润或可支付现金。'
  const period = row.startDate || row.endDate ? `${row.startDate || '—'} ~ ${row.endDate || '—'}` : undefined
  return {
    id: code, filter, title: `项目 ${name}`,
    status: over ? '成本超预算' : !known ? '预算或成本缺失' : '预算正常',
    statusTone: over ? 'warn' : !known ? 'warn' : 'ok',
    ...(amount === undefined ? {} : { amount, amountLabel }),
    summary: known ? `负责人 ${row.managerName || '未登记'} · 执行率 ${utilization ?? '待核实'}`
      : '预算尚未设置或缺少累计成本，不参与超预算判断',
    meta: `项目编码 ${code}${period === undefined ? '' : ` · ${period}`}`,
    fields: fieldsOf([
      ['项目编码', code],
      ['负责人', row.managerName || undefined],
      ['预算', money(budget ?? undefined)],
      ['累计成本', money(cost ?? undefined)],
      [over ? '超预算金额' : '预算结余', known && gap !== undefined ? money(gap) : undefined],
      ['执行率', utilization],
      ['项目周期', period],
    ]),
    evidence: projectEvidence(row), nextStep,
    assistantContext: `当前对象：项目 ${name}（${code}，${over ? '成本超预算' : !known ? '预算或成本缺失' : '预算正常'}）；`
      + `负责人 ${row.managerName || '未登记'}；预算 ${money(budget ?? undefined) ?? '待核实'}，累计成本 ${money(cost ?? undefined) ?? '待核实'}，执行率 ${utilization ?? '待核实'}。`,
    assistantPrompts: over ? ['为什么这个项目超预算？', '生成项目成本复核摘要']
      : !known ? ['这个项目缺少哪些预算或成本信息？'] : ['这个项目的预算执行情况如何？', '生成项目成本摘要'],
    ...(row.code === '' ? {} : { projectCode: row.code }),
    budgetEntries: row.budget?.entries ?? [],
  }
}

/** 从财务看板生成项目预算与成本对象列表和筛选计数。 */
export function financeProjectsView(board: FinanceBoard): FinanceProjectsBoard {
  const items = board.projects.map(projectItem).sort((left, right) => {
    const delta = FILTER_ORDER[left.filter] - FILTER_ORDER[right.filter]
    return delta === 0 ? left.id.localeCompare(right.id) : delta
  })
  return {
    items,
    counts: {
      all: items.length,
      over: items.filter(item => item.filter === 'over').length,
      incomplete: items.filter(item => item.filter === 'incomplete').length,
      healthy: items.filter(item => item.filter === 'healthy').length,
    },
  }
}

/** 将项目对象上下文与用户问题合并为助手提示。 */
export function financeProjectsPrompt(item: FinanceProjectViewItem, question: string): string {
  return `请基于以下项目预算与成本对象回答问题或生成核对摘要。\n${item.assistantContext}\n\n问题：${question}`
}
