/** 在已启用的航宇客户端中注册业务入口，不管理租户状态或导航选中项。 */
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { brandString } from '@deepseek-ai/dsh-brand'
import {
  IconChecklistOutlineRegular,
  IconClockOutlineRegular,
  IconGaugeOutlineRegular,
  IconLightOutlineRegular,
  IconShieldOutlineRegular,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import { BusinessPage } from './BusinessPage.tsx'
import type { BusinessPageContent } from './business-page-model.ts'

interface BusinessPanel {
  readonly id: MainPanelId
  readonly label: string
  readonly icon: typeof IconGaugeOutlineRegular
  readonly content: BusinessPageContent
}

const panels: readonly BusinessPanel[] = [
  { id: brandString<MainPanelId>('yuanshu-hangyu-delivery'), label: '经营与交付', icon: IconChecklistOutlineRegular, content: { domain: 'delivery', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-capacity'), label: '产能与排产', icon: IconClockOutlineRegular, content: { domain: 'capacity', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-quality'), label: '质量与返修', icon: IconShieldOutlineRegular, content: { domain: 'quality', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-equipment'), label: '设备与效率', icon: IconGaugeOutlineRegular, content: { domain: 'equipment', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-energy'), label: '能源管理', icon: IconLightOutlineRegular, content: { domain: 'energy', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-safety'), label: '安全与环保', icon: IconShieldOutlineRegular, content: { domain: 'safety', assistant: true } },
]

/**
 * 将航宇业务面板和对应的一级侧栏入口挂入宿主。
 * @param ctx - 已经过租户检查的航宇插件上下文。
 */
export function registerBusinessPanels(ctx: Context): void {
  for (const [index, { id, label, icon, content }] of panels.entries()) {
    ctx.effect(function* () {
      const props = { label, content }
      yield ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: id, inject: () => props,
      }, BusinessPage))
      yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id, order: 17 + index, label: () => label,
      }, icon))
    })
  }
}
