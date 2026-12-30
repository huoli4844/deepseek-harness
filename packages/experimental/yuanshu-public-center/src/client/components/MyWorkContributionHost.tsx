/**
 * 我的工作扩展区块宿主：渲染其他插件注册的我的工作贡献，并隔离单个区块异常。
 *
 * 支持两种贡献：数据驱动的插件待办由宿主统一渲染并汇总到待办页；
 * 自定义组件贡献继续由插件自行读取数据，宿主负责标题、容器与浏览器能力回调。
 */
import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  PluginWorkItems,
  type MyWorkContributionData,
  type MyWorkContributionEntry,
  type MyWorkContributionItemsSource,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { SectionCard } from './Primitives.tsx'
import css from '../public-center.module.css'

class ContributionBoundary extends Component<{ readonly title: string; readonly children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  override render() {
    if (this.state.failed) {
      return (
        <SectionCard title={this.props.title}>
          <p className={css.myWorkEmpty}>该扩展区块暂时无法显示，其他内容不受影响。</p>
        </SectionCard>
      )
    }
    return this.props.children
  }
}

/**
 * 判断我的工作贡献当前是否可见；可见性判断异常时按不可见处理。
 * @param contribution - 我的工作贡献条目。
 * @returns 可见时返回 true。
 */
export function isMyWorkContributionVisible(contribution: MyWorkContributionEntry): boolean {
  if (contribution.visible === undefined) return true
  try {
    return contribution.visible()
  } catch (_visibilityError) {
    // 可见性判断失败时隐藏该贡献，避免影响我的工作其他区块。
    return false
  }
}

/** 数据驱动贡献区块：加载插件待办并按统一事项列表渲染。 */
function ItemsContribution({ contributionId, source, openPanel }: {
  readonly contributionId: string
  readonly source: MyWorkContributionItemsSource
  readonly openPanel: (panelId: string) => boolean
}) {
  const [data, setData] = useState<MyWorkContributionData>({ state: 'loading', items: [] })
  useEffect(() => {
    const controller = new AbortController()
    setData({ state: 'loading', items: [] })
    void Promise.resolve().then(() => source.load(controller.signal)).then((next) => {
      if (!controller.signal.aborted) setData(next)
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.warn('[yuanshu] my-work contribution load failed', contributionId,
        error instanceof Error ? error.name : 'unknown error')
      setData({ state: 'failure', items: [] })
    })
    return () => { controller.abort() }
  }, [contributionId, source])
  const open = useCallback((): void => { openPanel(source.panelId) }, [openPanel, source.panelId])
  return (
    <PluginWorkItems
      state={data.state}
      items={data.items}
      summary={data.summary}
      loadingText={data.loadingText}
      emptyText={data.emptyText}
      deniedText={data.deniedText}
      failureText={data.failureText}
      openLabel={source.openLabel}
      onOpen={open}
    />
  )
}

/** 渲染单个贡献的区块内容，兼容数据驱动与自定义组件两种形式。 */
function ContributionBody({ contribution, refresh, openPanel }: {
  readonly contribution: MyWorkContributionEntry
  readonly refresh: () => void
  readonly openPanel: (panelId: string) => boolean
}) {
  if (contribution.items !== undefined) {
    return <ItemsContribution contributionId={contribution.id} source={contribution.items} openPanel={openPanel} />
  }
  const Contribution = contribution.component
  if (Contribution === undefined) return null
  return <Contribution refresh={refresh} openPanel={openPanel} />
}

/**
 * 渲染我的工作贡献列表。
 * @param props - 贡献条目、整页刷新回调与主面板跳转能力。
 * @returns 贡献区块列表；没有可见贡献时不渲染。
 */
export function MyWorkContributionList({ contributions, refresh, openPanel }: {
  readonly contributions: readonly MyWorkContributionEntry[]
  readonly refresh: () => void
  readonly openPanel: (panelId: string) => boolean
}) {
  const visible = contributions.filter(isMyWorkContributionVisible)
  if (visible.length === 0) return null
  return (
    <>
      {visible.map(contribution => (
        <ContributionBoundary key={contribution.id} title={contribution.title}>
          <SectionCard title={contribution.title}>
            <ContributionBody contribution={contribution} refresh={refresh} openPanel={openPanel} />
          </SectionCard>
        </ContributionBoundary>
      ))}
    </>
  )
}
