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
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { isMyWorkContributionVisible, type MyWorkContributionLoader } from '../my-work-contribution-loader.ts'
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

/** 数据驱动贡献区块：通过共享加载器读取待办并按统一事项列表渲染。 */
function ItemsContribution({ contribution, loader, openPanel }: {
  readonly contribution: MyWorkContributionEntry
  readonly loader: MyWorkContributionLoader
  readonly openPanel: (panelId: string) => boolean
}) {
  const [data, setData] = useState<MyWorkContributionData>({ state: 'loading', items: [] })
  useEffect(() => {
    let active = true
    setData({ state: 'loading', items: [] })
    void loader.load(contribution).then((next) => {
      if (active) setData(next)
    })
    return () => { active = false }
  }, [contribution, loader])
  const panelId = contribution.items?.panelId ?? ''
  const open = useCallback((): void => { openPanel(panelId) }, [openPanel, panelId])
  const source = contribution.items
  if (source === undefined) return null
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
function ContributionBody({ contribution, loader, refresh, openPanel }: {
  readonly contribution: MyWorkContributionEntry
  readonly loader: MyWorkContributionLoader
  readonly refresh: () => void
  readonly openPanel: (panelId: string) => boolean
}) {
  if (contribution.items !== undefined) {
    return <ItemsContribution contribution={contribution} loader={loader} openPanel={openPanel} />
  }
  const Contribution = contribution.component
  if (Contribution === undefined) return null
  return <Contribution refresh={refresh} openPanel={openPanel} />
}

/**
 * 渲染我的工作贡献列表。
 * @param props - 贡献条目、共享加载器、整页刷新回调与主面板跳转能力。
 * @returns 贡献区块列表；没有可见贡献时不渲染。
 */
export function MyWorkContributionList({ contributions, contributionLoader, refresh, openPanel }: {
  readonly contributions: readonly MyWorkContributionEntry[]
  readonly contributionLoader: MyWorkContributionLoader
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
            <ContributionBody contribution={contribution} loader={contributionLoader} refresh={refresh}
              openPanel={openPanel} />
          </SectionCard>
        </ContributionBoundary>
      ))}
    </>
  )
}
