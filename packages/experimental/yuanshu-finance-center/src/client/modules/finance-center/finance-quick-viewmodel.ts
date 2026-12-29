/** 财务工作台快捷办理投影：仅当写操作已通过白名单与权限核对时生成本页可执行入口。 */
import type { PersonalAccess } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueue, FinanceWorkItem } from './finance-queue-model.ts'
import type { FinanceQuickAction } from './finance-quick-model.ts'
import { STATE_TEXT } from './finance-queue-helpers.ts'
import { canRecordPaymentReceipt, financeInvoiceCreateView, financePaymentActionView } from './finance-write.ts'

function isEligiblePayment(item: FinanceWorkItem): boolean {
  return item.kind === 'payment-approved' && item.payment !== undefined && canRecordPaymentReceipt(item.payment)
}

function paymentQuickAction(queue: FinanceQueue, access: PersonalAccess | undefined): FinanceQuickAction {
  const requestState = queue.notices.find(notice => notice.key === 'requests')?.state ?? 'ready'
  const eligible = queue.items.filter(isEligiblePayment)
  const first = eligible[0]
  const target = first?.payment
  const view = target === undefined ? undefined : financePaymentActionView(target, access)
  const action = view?.action
  const code = target?.code ?? (target?.recordId === undefined ? '未编号' : `#${target.recordId}`)
  const permissionKnown = access?.state === 'ready'
  const detail = requestState !== 'ready' ? STATE_TEXT[requestState]
    : eligible.length === 0 ? '当前期间暂无已审批待付款的付款申请'
      : action !== undefined ? `付款申请 ${code} 已审批，可直接登记付款回执`
        : permissionKnown ? '当前账号暂无付款登记权限' : '正在核实当前账号权限，核实后可登记付款'
  return {
    key: 'payment',
    label: '待登记付款',
    value: requestState === 'ready' ? `${eligible.length} 笔` : '— — —',
    detail,
    ...(action === undefined ? {} : { action, actionLabel: `登记付款 · 付款申请 ${code}` }),
    ...(eligible.length === 0 ? {} : {
      filter: { filter: 'payments', focus: 'payment-approved' } as const,
      filterLabel: eligible.length > 1 ? `查看全部 ${eligible.length} 笔` : '查看待登记付款',
    }),
  }
}

/**
 * 由待办队列与当前账号权限生成首页快捷办理卡片。
 * @param input - 已生成的待办队列与当前账号身份权限。
 * @returns 付款登记与发票新建两张卡片中当前可办理或需说明的入口。
 */
export function financeQuickActions(input: {
  readonly queue: FinanceQueue
  readonly access?: PersonalAccess | undefined
}): readonly FinanceQuickAction[] {
  const actions: FinanceQuickAction[] = [paymentQuickAction(input.queue, input.access)]
  const invoice = financeInvoiceCreateView(input.access)
  if (invoice.action !== undefined) {
    actions.push({
      key: 'invoice',
      label: '新增发票',
      detail: '登记发票编号、金额与关联单据，提交后刷新发票台账',
      action: invoice.action,
      actionLabel: '新建发票',
    })
  }
  return actions
}
