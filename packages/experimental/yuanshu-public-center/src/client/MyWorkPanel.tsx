/**
 * 我的工作页面容器：统一承载工作台概览、工作台事项和本机待办。
 *
 * 唯一持有状态与副作用的客户端模块；概览与工作台事项共享同一次工作台投影读取，
 * 本机待办复用元枢基础服务的 TodosCard，不提供业务写接口。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ManagementTabs,
  TodosCard,
  workbenchChinese,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MyWorkPanelId, MyWorkSnapshot, MyWorkSource } from './my-work-model.ts'
import { buildMyWorkViewModel } from './my-work-viewmodel.ts'
import { createLiveMyWorkSource } from './my-work-source.ts'
import { buildWorkbenchItemsViewModel, type WorkbenchItemsViewState } from './my-tasks-viewmodel.ts'
import type { WorkbenchKindFilter } from './my-tasks-model.ts'
import { MyWorkView } from './components/MyWorkView.tsx'
import { WorkbenchItemsView } from './components/MyTasksView.tsx'
import { type MyWorkTabId, subscribeMyWorkTab, takeMyWorkTabRequest } from './my-work-tab.ts'
import css from './public-center.module.css'

/** 兼容元枢基础服务的文案翻译函数。 */
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/** 我的工作页面容器属性。 */
export interface MyWorkPanelProps {
  readonly onOpenWorkbench?: ((panelId: MyWorkPanelId) => boolean) | undefined
  readonly source?: MyWorkSource | undefined
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: MyWorkSnapshot }
  | { readonly kind: 'failure' }

const TAB_ITEMS: readonly { readonly id: MyWorkTabId; readonly label: string }[] = [
  { id: 'overview', label: '概览' },
  { id: 'workbench', label: '工作台事项' },
  { id: 'local', label: '本机待办' },
]

/** 把我的工作投影转换为工作台事项视图状态。 */
function taskViewState(load: LoadState, kind: WorkbenchKindFilter, query: string,
  selectedKey: string | undefined): WorkbenchItemsViewState {
  if (load.kind === 'loading') return { state: 'loading' }
  if (load.kind === 'failure') return { state: 'failure' }
  const items = load.snapshot.items
  if (items.state !== 'ready') return { state: items.state === 'denied' ? 'denied' : 'failure' }
  return {
    state: 'ready',
    model: buildWorkbenchItemsViewModel({ name: items.data.name, items: items.data.items }, { kind, query, selectedKey }),
  }
}

/**
 * 渲染我的工作页面容器。
 * @param props - 注入的工作台跳转回调与可替换数据源。
 * @returns 我的工作页面元素。
 */
export function MyWorkPanel({ onOpenWorkbench, source }: MyWorkPanelProps) {
  const [tab, setTab] = useState<MyWorkTabId>(() => takeMyWorkTabRequest() ?? 'overview')
  const [kind, setKind] = useState<WorkbenchKindFilter>('all')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined)
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })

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
  const taskState = useMemo(
    () => taskViewState(load, kind, query, selectedKey),
    [load, kind, query, selectedKey],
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
    if (value === 'overview' || value === 'workbench' || value === 'local') setTab(value)
  }, [])
  const openItems = useCallback((filter: WorkbenchKindFilter, selectedItemId?: string) => {
    setSelectedKey(selectedItemId)
    setKind(filter)
    setQuery('')
    setTab('workbench')
  }, [])
  const refresh = useCallback(() => { setReloadToken(value => value + 1) }, [])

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
              <MyWorkView model={model} onOpenWorkbench={openWorkbench} onOpenItems={openItems} />
            )}
          </>
        )}
        {tab === 'workbench' && (
          <WorkbenchItemsView
            state={taskState}
            onKindChange={setKind}
            onQueryChange={setQuery}
            onSelect={setSelectedKey}
            onRefresh={refresh}
          />
        )}
        {tab === 'local' && (
          <div className={css.localPane}>
            <TodosCard t={t} />
          </div>
        )}
      </div>
    </div>
  )
}
