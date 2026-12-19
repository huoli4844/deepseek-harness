/**
 * 我的工作页面容器：负责数据加载状态机、筛选与选中编排，以及工作台跳转说明。
 *
 * 唯一持有状态与副作用的客户端模块；业务规则与档位判定集中在视图模型层，
 * 展示组件只接收视图模型与回调。
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { MyWorkPanelId, MyWorkSnapshot, MyWorkSource } from './my-work-model.ts'
import type { MyWorkItemFilter } from './my-work-viewmodel.ts'
import { buildMyWorkViewModel } from './my-work-viewmodel.ts'
import { createLiveMyWorkSource } from './my-work-source.ts'
import { MyWorkView } from './components/MyWorkView.tsx'
import css from './public-center.module.css'

/** 我的工作页面容器属性。 */
export interface MyWorkPanelProps {
  readonly onOpenWorkbench?: ((panelId: MyWorkPanelId) => boolean) | undefined
  readonly source?: MyWorkSource | undefined
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: MyWorkSnapshot }
  | { readonly kind: 'failure' }

/**
 * 渲染我的工作页面容器。
 * @param props - 注入的工作台跳转回调与可替换数据源。
 * @returns 我的工作页面元素。
 */
export function MyWorkPanel({ onOpenWorkbench, source }: MyWorkPanelProps) {
  const [filter, setFilter] = useState<MyWorkItemFilter>('all')
  const [selectedItemId, setSelectedItemId] = useState<string | undefined>(undefined)
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })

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
    () => load.kind === 'ready'
      ? buildMyWorkViewModel(load.snapshot, { filter, selectedItemId })
      : undefined,
    [load, filter, selectedItemId],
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

  const changeFilter = useCallback((next: MyWorkItemFilter) => {
    setFilter(next)
    setSelectedItemId(undefined)
  }, [])

  return (
    <div className={css.root}>
      {notice !== undefined && <p className={css.notice} role="status">{notice}</p>}
      <div className={css.content}>
        {load.kind === 'loading' && <p className={css.placeholderState}>正在读取当前岗位与工作台投影数据……</p>}
        {load.kind === 'failure' && (
          <div className={css.failureState}>
            <p>我的工作数据读取失败，请重试或检查登录状态。</p>
            <button
              type="button"
              className={css.actionButton}
              onClick={() => { setReloadToken(value => value + 1) }}
            >
              重试
            </button>
          </div>
        )}
        {load.kind === 'ready' && model !== undefined && (
          <MyWorkView
            model={model}
            onFilterChange={changeFilter}
            onSelectItem={setSelectedItemId}
            onOpenWorkbench={openWorkbench}
          />
        )}
      </div>
    </div>
  )
}
