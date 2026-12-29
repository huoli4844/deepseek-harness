/** 财务工作台快捷办理模型：描述当前可执行的合规动作与对应队列筛选入口。 */
import type { BusinessWriteAction } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { FinanceQueueFilter, FinanceWorkItem } from './finance-queue-model.ts'

/** 快捷办理卡片上的队列筛选目标。 */
export interface FinanceQuickFilter {
  readonly filter: FinanceQueueFilter
  readonly focus?: FinanceWorkItem['kind'] | undefined
}

/** 一张快捷办理卡片：展示办理数量、说明、可执行动作或筛选入口。 */
export interface FinanceQuickAction {
  readonly key: 'payment' | 'invoice'
  readonly label: string
  readonly value?: string | undefined
  readonly detail: string
  readonly action?: BusinessWriteAction | undefined
  readonly actionLabel?: string | undefined
  readonly filter?: FinanceQuickFilter | undefined
  readonly filterLabel?: string | undefined
}
