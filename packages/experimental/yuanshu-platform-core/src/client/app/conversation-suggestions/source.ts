/** 静态开场问题源；只提供可发起的问题，不伪造待办、预警或经营数值。 */
import type { ConversationStarterGroup, ConversationStarterSource } from './model.ts'

const STARTER_GROUPS: readonly ConversationStarterGroup[] = [
  {
    id: 'common',
    title: '常见场景',
    starters: [
      { id: 'my-work', label: '我的助理', prompt: '帮我看看今天有哪些需要我确认的事。', presentation: 'card' },
      { id: 'business-delivery', label: '经营与交付', prompt: '汽车事业部今年的经营和交付情况怎么样？', presentation: 'card' },
      { id: 'capacity-scheduling', label: '产能与排产', prompt: '六安热处理阻塞对交付影响多大？', presentation: 'card' },
      { id: 'quality-service', label: '质量与返修', prompt: '四个厂的质量和返修情况如何？', presentation: 'card' },
    ],
  },
  {
    id: 'more',
    title: '还可以问',
    starters: [
      { id: 'cross-factory', label: '跨厂协同还能怎么排？', prompt: '跨厂协同还能怎么排？', presentation: 'chip' },
      { id: 'margin-change', label: '这个月毛利为什么掉了？', prompt: '这个月毛利为什么掉了？', presentation: 'chip' },
      { id: 'quality-risk', label: '哪批货的质量风险最高？', prompt: '哪批货的质量风险最高？', presentation: 'chip' },
      { id: 'equipment-reassign', label: '设备改派要谁批？', prompt: '设备改派要谁批？', presentation: 'chip' },
    ],
  },
]

/** 当前默认场景问题的数据源。 */
export const conversationStarterSource: ConversationStarterSource = {
  /** @returns 不含实时业务断言的静态开场问题。 */
  read: () => STARTER_GROUPS,
}
