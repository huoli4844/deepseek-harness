/** 浮窗八方向缩放命中区；纯展示，不持有几何状态或存储布局。 */
import type { KeyboardEvent, PointerEvent } from 'react'
import type { WorkbenchKey } from '../core/locales/locales.ts'
import { useLocaleId, useLocaleText } from '../shared/locale-context.tsx'
import { fallbackWorkbenchText } from '../shared/workbench-text.ts'
import type { FloatingResizeEdge } from './floating-assistant-model.ts'
import css from './floating-assistant.module.css'

const handles: readonly FloatingResizeEdge[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']

/** 所有边角支持鼠标拖拽，聚焦后支持方向键微调。 */
export function FloatingAssistantHandles({ onResize, onKeyboardResize }: {
  readonly onResize: (event: PointerEvent, edge: FloatingResizeEdge) => void
  readonly onKeyboardResize: (event: KeyboardEvent, edge: FloatingResizeEdge) => void
}) {
  const t = useLocaleText()
  const localeId = useLocaleId()
  const text = (key: WorkbenchKey, params?: Record<string, unknown>): string => {
    const value = t(key, params)
    return value === key ? fallbackWorkbenchText(localeId, key, params) : value
  }
  return <>{handles.map((edge) => {
    const label = text(`avatar.resize.edge.${edge}`)
    return <div key={edge} className={css.handle} data-resize-edge={edge}
      role="separator" tabIndex={0} aria-label={text('avatar.resize.aria', { edge: label })}
      title={text('avatar.resize.title', { edge: label })}
      onPointerDown={(event) => { onResize(event, edge) }} onKeyDown={(event) => { onKeyboardResize(event, edge) }} />
  })}</>
}
