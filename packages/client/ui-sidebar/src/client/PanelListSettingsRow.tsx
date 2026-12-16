/**
 * General 设置「显示」分组中的左侧插件列表行：每行一个面板，
 * 拖拽行调整侧栏顺序，开关控制是否显示在侧栏（隐藏后仍留在「更多」菜单）。
 * 纯展示组件：数据经注入快照读取，写回只调用注入动作。
 */
import { useCallback, useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { IconDragDotsFillRegular, Switch, useRowDragPreview } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { SidebarPanelMetadata } from './contract/slots.ts'
import { sortPanelsByUserOrder } from './panel-display.ts'
import css from './PanelListSettingsRow.module.css'

/** 拖拽插入点相对目标行的位置。 */
type RowHalf = 'before' | 'after'

/** 设置行注入的面板数据源与写回动作。 */
export interface PanelListSettingsInjected {
  hooks: {
    /** 当前注册的全局面板，已按注册顺序排序。 */
    panels: ObservableSnapshot<readonly SidebarPanelMetadata[]>
    /** 用户排序的面板 id。 */
    order: ObservableSnapshot<readonly string[]>
    /** 隐藏（取消固定）的面板 id。 */
    unpinned: ObservableSnapshot<readonly string[]>
    /** 是否隐藏「更多」菜单启动器。 */
    moreHidden: ObservableSnapshot<boolean>
    /** `sidebar.panellist.actions` 是否有注册项；没有时侧栏不显示「更多」。 */
    entryActions: ObservableSnapshot<boolean>
  }
  /**
   * 写回用户排序。
   * @param ids - 按用户期望顺序排列的面板 id。
   */
  setOrder: (ids: readonly string[]) => void
  /**
   * 显示（true）或隐藏（false）一个面板启动器。
   * @param id - Panel id.
   * @param pinned - 是否显示在侧栏。
   */
  setPinned: (id: string, pinned: boolean) => void
  /**
   * 显示或隐藏「更多」菜单启动器。
   * @param hidden - 是否隐藏。
   */
  setMoreHidden: (hidden: boolean) => void
}

/** 指针在行内的上下半区决定插入点。 */
function rowHalf(event: DragEvent<HTMLElement>): RowHalf {
  const rect = event.currentTarget.getBoundingClientRect()
  return event.clientY < rect.top + rect.height / 2 ? 'before' : 'after'
}

/** 单个面板行的拖拽状态与落点动作，由列表行统一持有。 */
interface PanelRowDrag {
  /** 正在拖拽的面板 id；无拖拽时为 undefined。 */
  readonly dragging: string | undefined
  /** 当前插入点目标行及半区；无拖拽时为 undefined。 */
  readonly target: { readonly id: string; readonly half: RowHalf } | undefined
  /** 拖拽是否允许放置（即列表正处于拖拽中）。 */
  readonly canDrop: boolean
  /** @param id - 目标行面板 id。 @param half - 插入半区。 */
  readonly onDrop: (id: string, half: RowHalf) => void
  /** @param id - 目标行面板 id。 @param half - 插入半区。 */
  readonly onOver: (id: string, half: RowHalf) => void
  /** @param id - 离开的目标行面板 id。 */
  readonly onLeave: (id: string) => void
  /** @param id - 开始拖拽的面板 id。 @param event - 拖拽开始事件。 */
  readonly onStart: (id: string, event: DragEvent<HTMLElement>) => void
  /** 拖拽结束（含取消）。 */
  readonly onEnd: () => void
}

/** 单个面板行：拖拽源 + 显示开关。 */
function PanelPreferenceRow({ panel, pinned, drag, setPinned, t }: {
  readonly panel: SidebarPanelMetadata
  readonly pinned: boolean
  readonly drag: PanelRowDrag
  readonly setPinned: (id: string, pinned: boolean) => void
  readonly t: (key: 'panels.settings.toggle', params: { readonly name: string }) => string
}): ReactNode {
  const change = useCallback((next: boolean): void => { setPinned(panel.id, next) }, [panel.id, setPinned])
  return (
    <li
      className={css.panelRow}
      data-hidden={!pinned || undefined}
      data-dragging={drag.dragging === panel.id || undefined}
      data-drop-target={drag.canDrop && drag.target?.id === panel.id ? drag.target.half : undefined}
      draggable
      onDragStart={(event) => { drag.onStart(panel.id, event) }}
      onDragEnd={() => { drag.onEnd() }}
      onDragOver={(event) => {
        if (!drag.canDrop) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        drag.onOver(panel.id, rowHalf(event))
      }}
      onDragLeave={(event) => {
        if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
        drag.onLeave(panel.id)
      }}
      onDrop={(event) => {
        if (!drag.canDrop) return
        event.preventDefault()
        drag.onDrop(panel.id, rowHalf(event))
      }}
    >
      <span className={css.grip} aria-hidden="true"><IconDragDotsFillRegular /></span>
      <span className={css.label}>{panel.label}</span>
      <Switch checked={pinned} label={t('panels.settings.toggle', { name: panel.label })} onChange={change} />
    </li>
  )
}

/**
 * 渲染左侧插件列表的显示偏好行。
 * @param props - 面板数据源、写回动作与本地化文案。
 * @returns General 设置行。
 */
export function PanelListSettingsRow({
  usePanels, useOrder, useUnpinned, useMoreHidden, useEntryActions, setOrder, setPinned, setMoreHidden, t,
}: PropsRuntime<'settings.general.group.display.item'> & PropsLocale<'sidebar'> & InjectFace<PanelListSettingsInjected>): ReactNode {
  const panels = usePanels(value => value)
  const order = useOrder(value => value)
  const unpinned = useUnpinned(value => value)
  const moreHidden = useMoreHidden(value => value)
  const hasEntryActions = useEntryActions(value => value)
  const preview = useRowDragPreview(css['panelDragPreview'] as string)
  const [dragging, setDragging] = useState<string>()
  const [target, setTarget] = useState<{ readonly id: string; readonly half: RowHalf }>()
  const resetDrag = useCallback((): void => { setDragging(undefined); setTarget(undefined) }, [])
  const changeMore = useCallback((next: boolean): void => { setMoreHidden(!next) }, [setMoreHidden])
  const rows = sortPanelsByUserOrder(panels, order)
  const canDrop = dragging !== undefined
  const dropAt = (overId: string, half: RowHalf): void => {
    if (dragging === undefined || dragging === overId) { resetDrag(); return }
    const ids: readonly string[] = rows.map(({ id }) => id)
    const from = ids.indexOf(dragging)
    const insertion = ids.indexOf(overId) + (half === 'after' ? 1 : 0)
    const to = insertion > from ? insertion - 1 : insertion
    if (from >= 0 && to !== from) {
      const next = [...ids]
      const moved = next.splice(from, 1)
      next.splice(to, 0, ...moved)
      setOrder(next)
    }
    resetDrag()
  }
  const dragState: PanelRowDrag = {
    dragging, target, canDrop,
    onDrop: dropAt,
    onOver: (id, half) => { setTarget(current => current?.id === id && current.half === half ? current : { id, half }) },
    onLeave: (id) => { setTarget(current => current?.id === id ? undefined : current) },
    onStart: (id, event) => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('application/x-dsh-sidebar-panel-order', id)
      setDragging(id)
      preview.start(event)
    },
    onEnd: () => { if (preview.clear()) resetDrag() },
  }
  return (
    <div className={css.row}>
      <div>
        <div className={css.title}>{t('panels.settings.title')}</div>
        <div className={css.description}>{t('panels.settings.description')}</div>
      </div>
      {(rows.length > 0 || hasEntryActions) && (
        <ul className={css.list}>
          {rows.map(panel => (
            <PanelPreferenceRow
              key={panel.id}
              panel={panel}
              pinned={!unpinned.includes(panel.id)}
              drag={dragState}
              setPinned={setPinned}
              t={t}
            />
          ))}
          {hasEntryActions && (
            <li className={css.panelRow} data-hidden={moreHidden || undefined}>
              <span className={css.grip} aria-hidden="true" />
              <span className={css.label}>{t('panels.more')}</span>
              <Switch checked={!moreHidden} label={t('panels.settings.toggle', { name: t('panels.more') })} onChange={changeMore} />
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
