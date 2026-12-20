/** 智能运营监控容器：负责快照加载与页面选择状态编排，不承载业务推导规则。 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocaleId, useLocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import type { MonitorSnapshot, MonitorViewState, ViewMode } from './model.ts'
import { loadMonitorSnapshot } from './source.ts'
import { buildMonitorViewModel } from './viewmodel.ts'
import { MonitorHeader } from './components/MonitorHeader.tsx'
import { KpiGrid } from './components/KpiGrid.tsx'
import { OrderQueue } from './components/OrderQueue.tsx'
import { MessageList } from './components/MessageList.tsx'
import { FlowBoard } from './components/FlowBoard.tsx'
import { DetailPanel } from './components/DetailPanel.tsx'
import { SystemPanel } from './components/SystemPanel.tsx'
import css from './monitor-center.module.css'

const DEFAULT_VIEW: MonitorViewState = {
  viewMode: 'current',
  selection: { kind: 'order', id: 'hy-025' },
  query: '',
  messageScope: 'action',
}

/**
 * 渲染新版的智能运营监控中心页面。
 * @param props - 可选工具栏前置控件，由外层入口注入监控模式切换。
 * @returns 运营工作台页面。
 */
export function MonitorCenter({ toolbarLeading }: { readonly toolbarLeading?: ReactNode }) {
  const t = useLocaleText()
  const locale = useLocaleId()
  const [snapshot, setSnapshot] = useState<MonitorSnapshot>()
  const [error, setError] = useState('')
  const [view, setView] = useState<MonitorViewState>(DEFAULT_VIEW)

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    loadMonitorSnapshot(controller.signal, locale).then(
      (next) => { if (!controller.signal.aborted) setSnapshot(next) },
      (cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : t('monitor.error.load'))
      },
    )
    return () => { controller.abort() }
  }, [locale, t])

  const model = useMemo(
    () => (snapshot === undefined ? undefined : buildMonitorViewModel(snapshot, view, t)),
    [snapshot, view, t],
  )

  const selectOrder = useCallback((orderId: string) => {
    setView(current => ({ ...current, selection: { kind: 'order', id: orderId } }))
  }, [])

  const selectNode = useCallback((nodeId: string) => {
    setView(current => ({ ...current, selection: { kind: 'node', id: nodeId } }))
  }, [])

  const selectEntity = useCallback((entityId: string) => {
    if (snapshot === undefined || !snapshot.orders.some(order => order.id === entityId)) return
    selectOrder(entityId)
  }, [snapshot, selectOrder])

  const changeQuery = useCallback((query: string) => {
    setView(current => ({ ...current, query }))
  }, [])

  const changeScope = useCallback((messageScope: 'action' | 'all') => {
    setView(current => ({ ...current, messageScope }))
  }, [])

  const changeViewMode = useCallback((viewMode: ViewMode) => {
    setView(current => ({ ...current, viewMode }))
  }, [])

  if (error !== '') return <div className={css.stateBox} role="alert">{error}</div>
  if (snapshot === undefined || model === undefined) return <div className={css.stateBox}>{t('monitor.loading')}</div>

  return (
    <div className={css.page}>
      <MonitorHeader
        meta={model.meta}
        query={view.query}
        pendingCount={model.pendingCount}
        {...(toolbarLeading === undefined ? {} : { leading: toolbarLeading })}
        onQueryChange={changeQuery}
      />
      <div className={css.summary}>
        <KpiGrid kpis={model.kpis} />
      </div>
      <div className={css.body}>
        <aside className={css.sideLeft}>
          <OrderQueue rows={model.orders} onSelect={selectOrder} />
          <MessageList
            rows={model.messages}
            counts={model.messageCounts}
            scope={view.messageScope}
            selectedOrderId={model.selectedOrderId}
            onScopeChange={changeScope}
            onSelectEntity={selectEntity}
          />
        </aside>
        <main className={css.center}>
          <FlowBoard
            viewMode={view.viewMode}
            {...(model.flow === undefined ? {} : { flow: model.flow })}
            lanes={model.lanes}
            exceptions={model.exceptions}
            onViewModeChange={changeViewMode}
            onSelectOrder={selectOrder}
            onSelectNode={selectNode}
          />
        </main>
        <aside className={css.sideRight}>
          <DetailPanel detail={model.detail} />
          <SystemPanel systems={model.systems} />
        </aside>
      </div>
    </div>
  )
}
