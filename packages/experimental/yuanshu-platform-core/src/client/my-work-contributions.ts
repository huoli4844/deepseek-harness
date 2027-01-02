/**
 * 我的工作页面扩展点：业务插件注册卡片或区块，由公共中心的「我的工作」统一呈现。
 *
 * 贡献组件自行读取所属插件或平台接口的数据，宿主只负责排序、布局与错误隔离，
 * 不让公共中心硬编码每个业务插件的数据来源。
 */
import type { ComponentType } from 'react'

/** 贡献区块在我的工作页面中的布局位置。 */
export type MyWorkContributionPlacement = 'main' | 'side' | 'bottom'

/** 插件事项的状态色语义，与各业务工作台的既有状态色保持一致。 */
export type PluginWorkItemTone = 'warn' | 'accent' | 'ok' | 'neutral'

/** 插件提交到「我的工作」的单条待办事项。 */
export interface PluginWorkItem {
  readonly id: string
  readonly title: string
  readonly status?: string | undefined
  readonly summary?: string | undefined
  readonly meta?: string | undefined
  readonly tone?: PluginWorkItemTone | undefined
  /** 事项截止或计划日期（北京时间 YYYY-MM-DD），用于在工作日历中展示。 */
  readonly dueDate?: string | undefined
  /** 是否已完成；固定待办等反映外部提交状态的来源使用，默认未完成。 */
  readonly done?: boolean | undefined
}

/** 贡献插件读取待办数据的状态；受限与失败不伪装成空集合。 */
export type MyWorkContributionDataState = 'loading' | 'ready' | 'denied' | 'failure'

/** 贡献插件一次读取得到的待办数据，供概览区块与待办汇总页共用。 */
export interface MyWorkContributionData {
  readonly state: MyWorkContributionDataState
  readonly items: readonly PluginWorkItem[]
  readonly summary?: string | undefined
  readonly loadingText?: string | undefined
  readonly emptyText?: string | undefined
  readonly deniedText?: string | undefined
  readonly failureText?: string | undefined
}

/** 贡献插件的待办数据源：宿主据此渲染概览区块并汇总到待办页。 */
export interface MyWorkContributionItemsSource {
  /** 点击事项或入口时打开的宿主主面板标识。 */
  readonly panelId: string
  /** 打开工作台的按钮文案。 */
  readonly openLabel: string
  /**
   * 读取当前员工的插件待办数据。
   * @param signal - 请求取消信号。
   * @returns 待办数据或受限、失败状态。
   */
  readonly load: (signal: AbortSignal) => Promise<MyWorkContributionData>
}

/** 我的工作宿主传给贡献组件的上下文能力。 */
export interface MyWorkContributionProps {
  /** 触发我的工作整页刷新，重新读取宿主数据与贡献内容。 */
  readonly refresh: () => void
  /**
   * 切换宿主主面板，用于点击事项直接打开对应业务工作台。
   * @param panelId - 目标主面板标识，例如 yuanshu-procurement-center。
   * @returns 目标面板存在并切换成功时为 true。
   */
  readonly openPanel: (panelId: string) => boolean
}

/** 业务插件注册的我的工作贡献定义。 */
export interface MyWorkContributionDefinition {
  /** 贡献唯一标识，用于卸载与排序。 */
  readonly id: string
  /** 区块标题，宿主会渲染为区块标题。 */
  readonly title: string
  /** 主内容区、侧栏或页尾位置，默认 main。 */
  readonly placement?: MyWorkContributionPlacement | undefined
  /** 同一位置内的排序值，越小越靠前，默认 100。 */
  readonly order?: number | undefined
  /** 可选可见性判断；返回 false 时宿主不渲染该贡献，异常按不可见处理。 */
  readonly visible?: (() => boolean) | undefined
  /** 贡献区块渲染组件，可自行读取所属插件数据；与 `items` 至少提供一个。 */
  readonly component?: ComponentType<MyWorkContributionProps> | undefined
  /** 待办数据源；提供后宿主统一渲染概览区块并汇总到「待办汇总」页，与 `component` 至少提供一个。 */
  readonly items?: MyWorkContributionItemsSource | undefined
}

/** 规范化后的我的工作贡献条目。 */
export interface MyWorkContributionEntry extends MyWorkContributionDefinition {
  readonly placement: MyWorkContributionPlacement
  readonly order: number
}

/** 我的工作贡献注册表服务。 */
export interface MyWorkContributionService {
  /**
   * 注册一个我的工作贡献，返回释放函数。
   * @param definition - 贡献定义。
   * @returns 注销该贡献的函数。
   */
  register(definition: MyWorkContributionDefinition): () => void
  /**
   * 读取当前已注册贡献的有序快照。
   * @returns 按 placement 与 order 排序的贡献列表。
   */
  getSnapshot(): readonly MyWorkContributionEntry[]
  /**
   * 订阅贡献注册变化。
   * @param listener - 变化回调。
   * @returns 取消订阅的函数。
   */
  subscribe(listener: () => void): () => void
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** 我的工作页面贡献注册服务。 */
    yuanshuMyWorkContributions: MyWorkContributionService
  }
}

/**
 * 创建我的工作贡献注册服务。
 * @returns 支持注册、排序、快照与订阅的服务实例。
 */
export function createMyWorkContributionService(): MyWorkContributionService {
  let snapshot: readonly MyWorkContributionEntry[] = []
  const listeners = new Set<() => void>()
  const notify = (): void => {
    for (const listener of listeners) listener()
  }
  return {
    register(definition) {
      if (snapshot.some(entry => entry.id === definition.id)) {
        throw new Error(`Duplicate my-work contribution id: ${definition.id}`)
      }
      if (definition.component === undefined && definition.items === undefined) {
        throw new Error(`Invalid my-work contribution without component or items: ${definition.id}`)
      }
      const entry: MyWorkContributionEntry = {
        ...definition,
        placement: definition.placement ?? 'main',
        order: definition.order ?? 100,
      }
      snapshot = [...snapshot, entry].sort((left, right) =>
        left.placement.localeCompare(right.placement) || left.order - right.order || left.id.localeCompare(right.id))
      notify()
      let disposed = false
      return () => {
        if (disposed) return
        disposed = true
        snapshot = snapshot.filter(item => item.id !== definition.id)
        notify()
      }
    },
    getSnapshot() {
      return snapshot
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}
