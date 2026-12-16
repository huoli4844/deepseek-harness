// @vitest-environment jsdom
/** 左侧插件列表设置行：排序投影渲染、开关写回隐藏偏好、拖拽落点写回用户排序。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { bindSnapshotSelector, makeTranslate } from '@deepseek-ai/dsh-client-test-runtime'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { PanelListSettingsRow } from '../src/client/PanelListSettingsRow.tsx'
import type { SidebarPanelMetadata } from '../src/client/contract/slots.ts'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import { en } from '../src/client/locales.ts'

afterEach(cleanup)

const panel = (id: string, order: number, label = id): SidebarPanelMetadata => ({ id: id as MainPanelId, order, label })

/** 构造注入的设置行 props：快照源 + 写回动作 spy。 */
function makeProps(
  panels: readonly SidebarPanelMetadata[],
  unpinned: readonly string[] = [],
  order: readonly string[] = [],
  options: { readonly moreHidden?: boolean; readonly entryActions?: boolean } = {},
) {
  const panelsStore = createSnapshotStore(panels)
  const unpinnedStore = createSnapshotStore(unpinned)
  const orderStore = createSnapshotStore(order)
  const moreHiddenStore = createSnapshotStore(options.moreHidden ?? false)
  const entryActionsStore = createSnapshotStore(options.entryActions ?? false)
  return {
    props: {
      usePanels: bindSnapshotSelector(panelsStore),
      useOrder: bindSnapshotSelector(orderStore),
      useUnpinned: bindSnapshotSelector(unpinnedStore),
      useMoreHidden: bindSnapshotSelector(moreHiddenStore),
      useEntryActions: bindSnapshotSelector(entryActionsStore),
      setOrder: vi.fn(),
      setPinned: vi.fn(),
      setMoreHidden: vi.fn(),
      t: makeTranslate(en),
    } as Parameters<typeof PanelListSettingsRow>[0],
    stores: { panelsStore, unpinnedStore, orderStore },
  }
}

/** jsdom 无 DragEvent：手派发带 dataTransfer 的拖拽事件。 */
function fireDrag(type: string, element: Element): void {
  const event = new Event(type, { bubbles: true, cancelable: true }) as DragEvent
  Object.defineProperty(event, 'dataTransfer', { value: { effectAllowed: '', dropEffect: '', setData: vi.fn() } })
  fireEvent(element, event)
}

describe('左侧插件列表设置行', () => {
  it('按用户排序渲染全部面板行，包含插件管理面板', () => {
    const { props } = makeProps([panel('plugins', 0), panel('a', 1), panel('b', 2)], [], ['b', 'a'])
    render(<PanelListSettingsRow {...props} />)
    const labels = screen.getAllByRole('listitem').map(row => row.textContent)
    expect(labels).toEqual(['b', 'a', 'plugins'])
    expect(screen.getByText(en['panels.settings.title'])).toBeTruthy()
  })

  it('开关写回显示偏好：已隐藏面板带 data-hidden', () => {
    const { props, stores } = makeProps([panel('a', 1)], ['a'])
    render(<PanelListSettingsRow {...props} />)
    const row = screen.getByRole('listitem')
    expect(row.hasAttribute('data-hidden')).toBe(true)
    const toggle = screen.getByRole('switch', { name: en['panels.settings.toggle'].replace('{name}', 'a') })
    fireEvent.click(toggle)
    expect(props.setPinned).toHaveBeenCalledWith('a', true)
    // 显示后取消隐藏状态。
    act(() => { stores.unpinnedStore.set([]) })
    expect(row.hasAttribute('data-hidden')).toBe(false)
  })

  it('隐藏面板的开关写回隐藏偏好', () => {
    const { props } = makeProps([panel('a', 1)])
    render(<PanelListSettingsRow {...props} />)
    fireEvent.click(screen.getByRole('switch', { name: en['panels.settings.toggle'].replace('{name}', 'a') }))
    expect(props.setPinned).toHaveBeenCalledWith('a', false)
  })

  it('更多菜单有动作时显示开关行，并写回隐藏偏好', () => {
    const { props } = makeProps([panel('a', 1)], [], [], { moreHidden: true, entryActions: true })
    render(<PanelListSettingsRow {...props} />)
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[1]!.textContent).toContain(en['panels.more'])
    expect(rows[1]!.hasAttribute('data-hidden')).toBe(true)
    fireEvent.click(screen.getByRole('switch', { name: en['panels.settings.toggle'].replace('{name}', en['panels.more']) }))
    expect(props.setMoreHidden).toHaveBeenCalledWith(false)
  })

  it('没有更多菜单动作时不显示更多行', () => {
    const { props } = makeProps([panel('a', 1)], [], [], { entryActions: false })
    render(<PanelListSettingsRow {...props} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(1)
  })

  it('拖拽到目标行后写回用户排序', () => {
    const { props } = makeProps([panel('a', 1), panel('b', 2), panel('c', 3)])
    render(<PanelListSettingsRow {...props} />)
    const rows = screen.getAllByRole('listitem')
    fireDrag('dragstart', rows[0]!)
    fireDrag('dragover', rows[2]!)
    fireDrag('drop', rows[2]!)
    fireDrag('dragend', rows[0]!)
    // a 拖到 c 之前：注册顺序 [a, b, c] → [b, c, a]。
    expect(props.setOrder).toHaveBeenCalledWith(['b', 'c', 'a'])
  })

  it('拖拽自身不写回排序', () => {
    const { props } = makeProps([panel('a', 1), panel('b', 2)])
    render(<PanelListSettingsRow {...props} />)
    const rows = screen.getAllByRole('listitem')
    fireDrag('dragstart', rows[0]!)
    fireDrag('dragover', rows[0]!)
    fireDrag('drop', rows[0]!)
    expect(props.setOrder).not.toHaveBeenCalled()
  })
})
