/**
 * 任务与待办页面容器：编排「工作台事项」与「本机待办」双视图。
 *
 * 唯一持有状态与副作用的客户端模块；工作台事项经数据源读取宿主岗位投影，
 * 本机待办复用元枢基础服务的 TodosCard，不提供任何写接口。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ManagementTabs,
  TodosCard,
  workbenchChinese,
  type WorkbenchT,
} from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { PanelTabId, WorkbenchHomeSnapshot, WorkbenchKindFilter, WorkbenchTasksSource } from './model.ts'
import { createLiveWorkbenchTasksSource } from './source.ts'
import { buildWorkbenchItemsViewModel, type WorkbenchItemsViewState } from './viewmodel.ts'
import { WorkbenchItemsView } from './components/WorkbenchItemsView.tsx'
import css from './panel.module.css'

/** 兼容元枢基础服务的文案翻译函数。 */
const t: WorkbenchT = (key, params) => Object.entries(params ?? {}).reduce<string>(
  (value, [name, item]) => value.replaceAll('{' + name + '}', String(item)), String(workbenchChinese[key]))

/** 顶部视图页签。 */
const TAB_ITEMS: readonly { readonly id: PanelTabId; readonly label: string }[] = [
  { id: 'workbench', label: '工作台事项' },
  { id: 'local', label: '本机待办' },
]

/** 任务与待办面板属性；数据源可注入以便测试。 */
export interface PanelProps {
  readonly source?: WorkbenchTasksSource | undefined
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: WorkbenchHomeSnapshot }
  | { readonly kind: 'login-required' }
  | { readonly kind: 'denied' }
  | { readonly kind: 'failure' }

/** 把容器加载状态转换为展示组件使用的视图状态。 */
function toViewState(
  load: LoadState,
  kind: WorkbenchKindFilter,
  query: string,
  selectedKey: string | undefined,
): WorkbenchItemsViewState {
  if (load.kind !== 'ready') return { state: load.kind }
  return {
    state: 'ready',
    model: buildWorkbenchItemsViewModel(load.snapshot, { kind, query, selectedKey }),
  }
}

/**
 * 渲染任务与待办页面容器。
 * @param props - 可选数据源，缺省时使用宿主同源投影。
 * @returns 双视图面板元素。
 */
export function Panel({ source }: PanelProps = {}) {
  const [tab, setTab] = useState<PanelTabId>('workbench')
  const [kind, setKind] = useState<WorkbenchKindFilter>('all')
  const [query, setQuery] = useState('')
  const [selectedKey, setSelectedKey] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveWorkbenchTasksSource()
    setLoad({ kind: 'loading' })
    void runner.load(controller.signal).then((result) => {
      // 取消或身份/租户切换后返回的迟到响应一律丢弃，不覆盖当前页面。
      if (controller.signal.aborted || result.state === 'stale') return
      if (result.state === 'ready') {
        setLoad({ kind: 'ready', snapshot: result.snapshot })
        return
      }
      setLoad({ kind: result.state })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] my tasks workbench source failed', error instanceof Error ? error.name : 'unknown error')
      setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  const changeTab = useCallback((value: string) => {
    if (value === 'workbench' || value === 'local') setTab(value)
  }, [])
  const refresh = useCallback(() => { setReloadToken(value => value + 1) }, [])

  const viewState = useMemo(
    () => toViewState(load, kind, query, selectedKey),
    [load, kind, query, selectedKey],
  )

  return (
    <div className={css.root}>
      <div className={css.tabsRow}>
        <ManagementTabs label="任务与待办视图" items={TAB_ITEMS} value={tab} variant="segmented" onChange={changeTab} />
      </div>
      {tab === 'workbench'
        ? (
          <div className={css.content}>
            <WorkbenchItemsView
              state={viewState}
              onKindChange={setKind}
              onQueryChange={setQuery}
              onSelect={setSelectedKey}
              onRefresh={refresh}
            />
          </div>
        )
        : (
          <div className={css.content}>
            <div className={css.localPane}>
              <TodosCard t={t} />
            </div>
          </div>
        )}
    </div>
  )
}
