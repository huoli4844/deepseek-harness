/**
 * 我的工作页面容器：统一承载工作台概览、待办汇总和工作日历。
 *
 * 唯一持有状态与副作用的客户端模块；待办汇总合并各业务插件提交的待办贡献与
 * 本机待办并统一呈现，仅本机待办支持完成/删除，插件待办只读跳转办理。
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import {
  ManagementTabs,
  type MyWorkContributionEntry,
  type MyWorkContributionService,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkPanelId, MyWorkSnapshot, MyWorkSource } from './my-work-model.ts'
import { MY_WORK_PANEL_ID } from './my-work-model.ts'
import { buildMyWorkViewModel } from './my-work-viewmodel.ts'
import { createLiveMyWorkSource } from './my-work-source.ts'
import { createFixedTodoContribution } from './fixed-todo-source.ts'
import { MyWorkView } from './components/MyWorkView.tsx'
import { WorkCalendar } from './components/WorkCalendar.tsx'
import { DailyAffairsPanel } from './affairs/components/DailyAffairsPanel.tsx'
import { MyWorkItemsPanel } from './MyWorkItemsPanel.tsx'
import { createMyWorkContributionLoader } from './my-work-contribution-loader.ts'
import { type MyWorkTabId, subscribeMyWorkTab, takeMyWorkTabRequest } from './my-work-tab.ts'
import css from './public-center.module.css'

/** 我的工作页面容器属性。 */
export interface MyWorkPanelProps {
  readonly onOpenWorkbench?: ((panelId: MyWorkPanelId) => boolean) | undefined
  readonly onOpenPanel?: ((panelId: string) => boolean) | undefined
  /** 当前登录员工已启用的工作台主面板标识；未提供时不按插件权限过滤工作台区块。 */
  readonly availablePanels?: readonly string[] | undefined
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
  { id: 'affairs', label: '常用办理' },
  { id: 'workbench', label: '待办汇总' },
  { id: 'calendar', label: '工作日历' },
]

/**
 * 渲染我的工作页面容器。
 * @param props - 注入的工作台跳转回调与可替换数据源。
 * @returns 我的工作页面元素。
 */
export function MyWorkPanel({ onOpenWorkbench, onOpenPanel, availablePanels, source, contributionService }: MyWorkPanelProps) {
  const subscribeContributions = useCallback((listener: () => void) =>
    contributionService === undefined ? noContributionSubscribe() : contributionService.subscribe(listener),
  [contributionService])
  const getContributions = useCallback(() =>
    contributionService === undefined ? NO_CONTRIBUTIONS : contributionService.getSnapshot(),
  [contributionService])
  const registeredContributions = useSyncExternalStore(subscribeContributions, getContributions, noContributionSnapshot)
  const fixedContribution = useMemo(() => createFixedTodoContribution(), [])
  const contributions = useMemo(
    () => [fixedContribution, ...registeredContributions],
    [fixedContribution, registeredContributions],
  )
  const [tab, setTab] = useState<MyWorkTabId>(() => takeMyWorkTabRequest() ?? 'overview')
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const contributionLoader = useMemo(() => createMyWorkContributionLoader(), [])

  useEffect(() => subscribeMyWorkTab((next) => { setTab(next) }), [])

  const hasPanel = useCallback((panelId: MyWorkPanelId): boolean =>
    availablePanels === undefined || availablePanels.includes(panelId), [availablePanels])
  // 经营工作台与项目工作台未在当前员工生效插件内时，不读取其投影也不展示对应区块。
  const executiveWorkbench = hasPanel('yuanshu-executive-center')
  const projectWorkbench = executiveWorkbench || hasPanel('yuanshu-project-management')

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveMyWorkSource({
      executiveWorkbench,
      projectTotal: projectWorkbench,
    })
    setLoad({ kind: 'loading' })
    void runner.load(controller.signal).then((snapshot) => {
      if (!controller.signal.aborted) setLoad({ kind: 'ready', snapshot })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center my work load failed', error instanceof Error ? error.name : 'unknown error')
      setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken, executiveWorkbench, projectWorkbench])

  const model = useMemo(
    () => load.kind === 'ready'
      ? buildMyWorkViewModel(load.snapshot, { filter: 'all', availablePanels })
      : undefined,
    [load, availablePanels],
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
    if (value === 'overview' || value === 'affairs' || value === 'workbench' || value === 'calendar') setTab(value)
  }, [])
  const refresh = useCallback(() => {
    contributionLoader.invalidate()
    setReloadToken(value => value + 1)
  }, [contributionLoader])
  const openTodoList = useCallback(() => { setTab('workbench') }, [])
  const openPanel = useCallback((panelId: string): boolean => {
    if (panelId === MY_WORK_PANEL_ID) {
      setTab('calendar')
      return true
    }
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
                onOpenTodoList={openTodoList} showExecutiveSections={executiveWorkbench}
                showProjectTotal={projectWorkbench} />
            )}
          </>
        )}
        {tab === 'affairs' && <DailyAffairsPanel />}
        {tab === 'workbench' && (
          <div className={css.workbenchPane}>
            <MyWorkItemsPanel contributions={contributions} openPanel={openPanel}
              loader={contributionLoader} onRefresh={refresh} />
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
                onOpenPanel={openPanel} showWorkbench={executiveWorkbench} />
            )}
          </>
        )}
      </div>
    </div>
  )
}
