/**
 * 经营工作台页面容器：负责数据加载状态机、页签与筛选选中编排。
 *
 * 唯一持有状态与副作用的客户端模块；业务规则与档位判定集中在视图模型层，
 * 展示组件只接收视图模型与回调。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { RoleBusinessFlow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type {
  ExecutivePanelId,
  ExecutiveSnapshot,
  ExecutiveSource,
  ExecutiveTabId,
  HomeSubTabId,
  RiskSubTabId,
} from './model.ts'
import type { ExecutiveViewModel } from './view-model.ts'
import { buildExecutiveViewModel } from './viewmodel/index.ts'
import { createLiveExecutiveSource } from './source.ts'
import { CockpitView } from './components/CockpitView.tsx'
import { DrillView } from './components/DrillView.tsx'
import { MineView } from './components/MineView.tsx'
import { OverviewView } from './components/OverviewView.tsx'
import { ReportsView } from './components/ReportsView.tsx'
import { RisksView } from './components/RisksView.tsx'
import { TabBar, type TabItem } from './components/Primitives.tsx'
import { readExecutiveSnapshotCache, writeExecutiveSnapshotCache } from './snapshot-cache.ts'
import css from './executive.module.css'

/** 页面容器属性。 */
export interface PanelProps {
  readonly onAskAssistant?: ((prompt: string) => void) | undefined
  readonly onOpenWorkbench?: ((panelId: ExecutivePanelId) => boolean) | undefined
  readonly source?: ExecutiveSource | undefined
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: ExecutiveSnapshot }
  | { readonly kind: 'failure' }

const TAB_ITEMS: readonly TabItem<ExecutiveTabId>[] = [
  { id: 'home', label: '工作台' },
  { id: 'overview', label: '经营总览' },
  { id: 'risks', label: '风险与协同' },
  { id: 'drill', label: '专题下钻' },
  { id: 'reports', label: '经营报告' },
]

const HOME_TAB_ITEMS: readonly TabItem<HomeSubTabId>[] = [
  { id: 'mine', label: '我的工作台' },
  { id: 'cockpit', label: '经营驾驶舱' },
  { id: 'flow', label: '业务流程' },
]

/** 渲染对应页签内容。 */
function renderTab(
  tab: ExecutiveTabId,
  model: ExecutiveViewModel,
  handlers: {
    readonly homeTab: HomeSubTabId
    readonly onSelectHomeTab: (tab: HomeSubTabId) => void
    readonly riskTab: RiskSubTabId
    readonly onSelectRiskTab: (tab: RiskSubTabId) => void
    readonly onDecisionQueryChange: (query: string) => void
    readonly onSelectDecision: (id: string) => void
    readonly onSelectTab: (tab: ExecutiveTabId) => void
    readonly onOpenWorkbench: (panelId: ExecutivePanelId, label: string) => void
    readonly onAskAssistant: (prompt: string, label: string) => void
    readonly onRefresh: () => void
  },
) {
  if (tab === 'home') {
    return (
      <>
        <TabBar ariaLabel="工作台视图" items={HOME_TAB_ITEMS} active={handlers.homeTab} onChange={handlers.onSelectHomeTab} />
        {handlers.homeTab === 'mine'
          ? (
            <MineView
              model={model.home.mine}
              onDecisionQueryChange={handlers.onDecisionQueryChange}
              onSelectDecision={handlers.onSelectDecision}
              onOpenTab={handlers.onSelectTab}
            />
          )
          : handlers.homeTab === 'cockpit'
            ? <CockpitView model={model.home.cockpit} onRefresh={handlers.onRefresh} />
            : null}
      </>
    )
  }
  if (tab === 'overview') {
    return <OverviewView model={model.overview} onOpenWorkbench={handlers.onOpenWorkbench} />
  }
  if (tab === 'risks') {
    return (
      <RisksView
        model={model.risks}
        activeTab={handlers.riskTab}
        onSelectTab={handlers.onSelectRiskTab}
        onDecisionQueryChange={handlers.onDecisionQueryChange}
        onSelectDecision={handlers.onSelectDecision}
      />
    )
  }
  if (tab === 'drill') {
    return <DrillView model={model.drill} onOpenWorkbench={handlers.onOpenWorkbench} />
  }
  return <ReportsView model={model.reports} onAskAssistant={handlers.onAskAssistant} />
}

/**
 * 渲染经营工作台页面容器。
 * @param props - 注入的助手与导航回调，以及可替换数据源。
 * @returns 经营工作台元素。
 */
export function Panel({ onAskAssistant, onOpenWorkbench, source }: PanelProps) {
  const [tab, setTab] = useState<ExecutiveTabId>('home')
  const [homeTab, setHomeTab] = useState<HomeSubTabId>('mine')
  const [riskTab, setRiskTab] = useState<RiskSubTabId>('risks')
  const [decisionQuery, setDecisionQuery] = useState('')
  const [selectedDecisionId, setSelectedDecisionId] = useState<string | undefined>(undefined)
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveExecutiveSource()
    const live = source === undefined
    const cached = live ? readExecutiveSnapshotCache() : undefined
    if (cached !== undefined) setLoad({ kind: 'ready', snapshot: cached })
    else setLoad({ kind: 'loading' })
    void runner.load(controller.signal).then((snapshot) => {
      if (controller.signal.aborted) return
      if (live) writeExecutiveSnapshotCache(snapshot)
      setLoad({ kind: 'ready', snapshot })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] executive center load failed', error instanceof Error ? error.name : 'unknown error')
      if (cached === undefined) setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  const model = useMemo(
    () => load.kind === 'ready' ? buildExecutiveViewModel(load.snapshot, { decisionQuery, selectedDecisionId }) : undefined,
    [load, decisionQuery, selectedDecisionId],
  )

  const selectTab = useCallback((next: ExecutiveTabId) => {
    setTab(next)
    setNotice(undefined)
  }, [])
  const refresh = useCallback(() => { setReloadToken(value => value + 1) }, [])

  const openWorkbench = useCallback((panelId: ExecutivePanelId, workbenchLabel: string) => {
    if (onOpenWorkbench === undefined) {
      setNotice(`未能打开${workbenchLabel}：当前未连接宿主导航服务。`)
      return
    }
    let opened = false
    try {
      opened = onOpenWorkbench(panelId)
    } catch (error) {
      console.warn('[yuanshu] executive center open workbench failed', error instanceof Error ? error.name : 'unknown error')
      opened = false
    }
    setNotice(opened ? undefined : `未能打开${workbenchLabel}：该工作台可能未在当前租户启用或尚未注册，请从左侧菜单确认。`)
  }, [onOpenWorkbench])

  const askAssistant = useCallback((prompt: string, label: string) => {
    if (onAskAssistant === undefined) {
      setNotice(`智能助手服务当前不可用，无法生成${label}草稿。`)
      return
    }
    setNotice(undefined)
    try {
      onAskAssistant(prompt)
    } catch (error) {
      console.error('[yuanshu] executive assistant request failed', error instanceof Error ? error.name : 'unknown error')
      setNotice('智能助手请求失败，请稍后重试。')
    }
  }, [onAskAssistant])

  return (
    <div className={css.root}>
      <header className={css.toolbar}>
        <TabBar ariaLabel="经营工作台页签" items={TAB_ITEMS} active={tab} onChange={selectTab} />
      </header>
      {notice !== undefined && <p className={css.notice} role="status">{notice}</p>}
      <div className={css.content}>
        {tab === 'home' && homeTab === 'flow' ? (
          <>
            <TabBar ariaLabel="工作台视图" items={HOME_TAB_ITEMS} active={homeTab} onChange={setHomeTab} />
            <RoleBusinessFlow role="executive" />
          </>
        ) : (
          <>
            {tab === 'home' && load.kind !== 'ready' && (
              <TabBar ariaLabel="工作台视图" items={HOME_TAB_ITEMS} active={homeTab} onChange={setHomeTab} />
            )}
            {load.kind === 'loading' && <p className={css.placeholderState}>正在读取当前岗位与经营数据……</p>}
            {load.kind === 'failure' && (
              <div className={css.failureState}>
                <p>工作台数据读取失败，请重试或检查登录状态。</p>
                <button
                  type="button"
                  className={css.actionButton}
                  onClick={refresh}
                >
                  重试
                </button>
              </div>
            )}
            {load.kind === 'ready' && model !== undefined && renderTab(tab, model, {
              homeTab,
              onSelectHomeTab: setHomeTab,
              riskTab,
              onSelectRiskTab: setRiskTab,
              onDecisionQueryChange: setDecisionQuery,
              onSelectDecision: setSelectedDecisionId,
              onSelectTab: selectTab,
              onOpenWorkbench: openWorkbench,
              onAskAssistant: askAssistant,
              onRefresh: refresh,
            })}
          </>
        )}
      </div>
    </div>
  )
}
