/** 在已启用的航宇客户端中注册业务入口，不管理租户状态或导航选中项。 */
import type { Context } from '@deepseek-ai/cordis'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { SnapshotStore } from '@deepseek-ai/dsh-client-store'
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
import type { HangyuLocaleKey } from './locales.ts'
import { withLocaleScope, type HangyuLocaleScope } from './locale-scope.ts'

interface BusinessPanel {
  readonly id: MainPanelId
  readonly labelKey: HangyuLocaleKey
  readonly icon: typeof IconGaugeOutlineRegular
  readonly content: BusinessPageContent
}

/** 经营与交付主面板标识，供运行面板的全局经营总览导航复用。 */
export const HANGYU_DELIVERY_PANEL_ID = brandString<MainPanelId>('yuanshu-hangyu-delivery')

const panels: readonly BusinessPanel[] = [
  { id: HANGYU_DELIVERY_PANEL_ID, labelKey: 'panel.delivery', icon: IconChecklistOutlineRegular, content: { domain: 'delivery', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-capacity'), labelKey: 'panel.capacity', icon: IconClockOutlineRegular, content: { domain: 'capacity', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-quality'), labelKey: 'panel.quality', icon: IconShieldOutlineRegular, content: { domain: 'quality', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-equipment'), labelKey: 'panel.equipment', icon: IconGaugeOutlineRegular, content: { domain: 'equipment', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-energy'), labelKey: 'panel.energy', icon: IconLightOutlineRegular, content: { domain: 'energy', assistant: true } },
  { id: brandString<MainPanelId>('yuanshu-hangyu-safety'), labelKey: 'panel.safety', icon: IconShieldOutlineRegular, content: { domain: 'safety', assistant: true } },
]

/**
 * 将航宇业务面板和对应的一级侧栏入口挂入宿主。
 * @param ctx - 已经过租户检查的航宇插件上下文。
 * @param destination - 运行面板进入全局经营总览或风控中心时的目标导航快照。
 * @param scope - apply(ctx) 创建的语言作用域，用于补全插槽组件的语言上下文。
 */
export function registerBusinessPanels(
  ctx: Context,
  destination: SnapshotStore<string | undefined> | undefined,
  scope: HangyuLocaleScope,
): void {
  const ScopedBusinessPage = withLocaleScope(scope, BusinessPage)
  for (const [index, { id, labelKey, icon, content }] of panels.entries()) {
    ctx.effect(function* () {
      const label = scope.t(labelKey)
      const props = content.domain === 'delivery' && destination !== undefined
        ? { label, labelKey, content, hooks: { destination }, onDestinationConsumed: () => { destination.set(undefined) } }
        : { label, labelKey, content }
      yield ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main', key: id, inject: () => props,
      }, ScopedBusinessPage))
      yield ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist', id, order: 17 + index, label: () => scope.t(labelKey),
      }, icon))
    })
  }
}
