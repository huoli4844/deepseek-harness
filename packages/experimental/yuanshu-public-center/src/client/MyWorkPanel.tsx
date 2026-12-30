/**
 * 我的工作页面容器：统一承载工作台概览、待办汇总和工作日历。
 *
 * 唯一持有状态与副作用的客户端模块；待办汇总读取各业务插件提交的待办贡献并复用
 * 元枢基础服务的 TodosCard 展示本机待办，不提供业务写接口。
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  ManagementTabs,
  TodosCard,
  workbenchChinese,
  type MyWorkContributionEntry,
  type MyWorkContributionService,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkPanelId, MyWorkSnapshot, MyWorkSource } from './my-work-model.ts'
import { buildMyWorkViewModel } from './my-work-viewmodel.ts'
import { createLiveMyWorkSource } from './my-work-source.ts'
import { MyWorkView } from './components/MyWorkView.tsx'
import { WorkCalendar } from './components/WorkCalendar.tsx'
import { MyWorkItemsPanel } from './MyWorkItemsPanel.tsx'
import { createMyWorkContributionLoader } from './my-work-contribution-loader.ts'
import { type MyWorkTabId, subscribeMyWorkTab, takeMyWorkTabRequest } from './my-work-tab.ts'
import css from './public-center.module.css'

/** 兼容元枢基础服务的文案翻译函数。 */
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/** 我的工作页面容器属性。 */
export interface MyWorkPanelProps {
  readonly onOpenWorkbench?: ((panelId: MyWorkPanelId) => boolean) | undefined
  readonly onOpenPanel?: ((panelId: string) => boolean) | undefined
  readonly source?: MyWorkSource | undefined
  readonly contributionService?: MyWorkContributionService | undefined
}

const NO_CONTRIBUTIONS: readonly MyWorkContributionEntry[] = []
const noContributionSnapshot = (): readonly MyWorkContributionEntry[] => NO_CONTRIBUTIONS
const noContributionSubscribe = (): (() => void) => () => {}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: MyWorkSnapshot }
  | { readonly kind: 'failure' }

const TAB_ITEMS: readonly { readonly id: MyWorkTabId; readonly label: string }[] = [
  { id: 'overview', label: '概览' },
  { id: 'workbench', label: '待办汇总' },
  { id: 'calendar', label: '工作日历' },
]

/**
 * 渲染我的工作页面容器。
 * @param props - 注入的工作台跳转回调与可替换数据源。
 * @returns 我的工作页面元素。
 */
export function MyWorkPanel({ onOpenWorkbench, onOpenPanel, source, contributionService }: MyWorkPanelProps) {
  const subscribeContributions = useCallback((listener: () => void) =>
    contributionService === undefined ? noContributionSubscribe() : contributionService.subscribe(listener),
  [contributionService])
  const getContributions = useCallback(() =>
    contributionService === undefined ? NO_CONTRIBUTIONS : contributionService.getSnapshot(),
  [contributionService])
  const contributions = useSyncExternalStore(subscribeContributions, getContributions, noContributionSnapshot)
  const [tab, setTab] = useState<MyWorkTabId>(() => takeMyWorkTabRequest() ?? 'overview')
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const contributionLoader = useMemo(() => createMyWorkContributionLoader(), [])

  useEffect(() => subscribeMyWorkTab((next) => { setTab(next) }), [])

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveMyWorkSource()
    setLoad({ kind: 'loading' })
    void runner.load(controller.signal).then((snapshot) => {
      if (!controller.signal.aborted) setLoad({ kind: 'ready', snapshot })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center my work load failed', error instanceof Error ? error.name : 'unknown error')
      setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  const model = useMemo(
    () => load.kind === 'ready' ? buildMyWorkViewModel(load.snapshot, { filter: 'all' }) : undefined,
    [load],
  )

  const openWorkbench = useCallback((panelId: MyWorkPanelId, workbenchLabel: string) => {
    if (onOpenWorkbench === undefined) {
      setNotice(`未能打开${workbenchLabel}：当前未连接宿主导航服务。`)
      return
    }
    let opened = false
    try {
      opened = onOpenWorkbench(panelId)
    } catch (error) {
      console.warn('[yuanshu] public center open workbench failed', error instanceof Error ? error.name : 'unknown error')
      opened = false
    }
    setNotice(opened ? undefined : `未能打开${workbenchLabel}：该工作台可能未在当前租户启用或尚未注册，请从左侧菜单确认。`)
  }, [onOpenWorkbench])

  const changeTab = useCallback((value: string) => {
    if (value === 'overview' || value === 'workbench' || value === 'calendar') setTab(value)
  }, [])
  const refresh = useCallback(() => {
    contributionLoader.invalidate()
    setReloadToken(value => value + 1)
  }, [contributionLoader])
  const openTodoList = useCallback(() => { setTab('workbench') }, [])
  const openPanel = useCallback((panelId: string): boolean => {
    if (onOpenPanel === undefined) return false
    try {
      return onOpenPanel(panelId)
    } catch (error) {
      console.warn('[yuanshu] public center contribution navigation failed', error instanceof Error ? error.name : 'unknown error')
      return false
    }
  }, [onOpenPanel])

  return (
    <div className={css.root}>
      <div className={css.tabsRow}>
        <ManagementTabs label="我的工作视图" items={TAB_ITEMS} value={tab} variant="segmented" onChange={changeTab} />
      </div>
      {notice !== undefined && <p className={css.notice} role="status">{notice}</p>}
      <div className={css.content}>
        {tab === 'overview' && (
          <>
            {load.kind === 'loading' && <p className={css.placeholderState}>正在读取当前岗位与工作台投影数据……</p>}
            {load.kind === 'failure' && (
              <div className={css.failureState}>
                <p>我的工作数据读取失败，请重试或检查登录状态。</p>
                <button type="button" className={css.actionButton} onClick={refresh}>重试</button>
              </div>
            )}
            {load.kind === 'ready' && model !== undefined && (
              <MyWorkView model={model} contributions={contributions} contributionLoader={contributionLoader}
                onRefresh={refresh} onOpenPanel={openPanel} onOpenWorkbench={openWorkbench}
                onOpenTodoList={openTodoList} />
            )}
          </>
        )}
        {tab === 'workbench' && (
          <div className={css.workbenchPane}>
            <MyWorkItemsPanel contributions={contributions} openPanel={openPanel}
              loader={contributionLoader} onRefresh={refresh} />
            <TodosCard t={t} />
          </div>
        )}
        {tab === 'calendar' && (
          <>
            {load.kind === 'loading' && <p className={css.placeholderState}>正在读取工作日历数据……</p>}
            {load.kind === 'failure' && (
              <div className={css.failureState}>
                <p>我的工作数据读取失败，请重试后查看工作日历。</p>
                <button type="button" className={css.actionButton} onClick={refresh}>重试</button>
              </div>
            )}
            {load.kind === 'ready' && model !== undefined && (
              <WorkCalendar model={model} contributions={contributions} contributionLoader={contributionLoader}
                onOpenPanel={openPanel} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
