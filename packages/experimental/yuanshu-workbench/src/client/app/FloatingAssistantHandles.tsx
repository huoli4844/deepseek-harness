/** 浮窗八方向缩放命中区；纯展示，不持有几何状态或存储布局。 */
import type { KeyboardEvent, PointerEvent } from 'react'
import type { FloatingResizeEdge } from './floating-assistant-model.ts'
import css from './floating-assistant.module.css'

const handles: readonly { readonly edge: FloatingResizeEdge; readonly label: string }[] = [
  { edge: 'n', label: '上边' }, { edge: 'ne', label: '右上角' }, { edge: 'e', label: '右边' }, { edge: 'se', label: '右下角' },
  { edge: 's', label: '下边' }, { edge: 'sw', label: '左下角' }, { edge: 'w', label: '左边' }, { edge: 'nw', label: '左上角' },
]

/** 所有边角支持鼠标拖拽，聚焦后支持方向键微调。 */
export function FloatingAssistantHandles({ onResize, onKeyboardResize }: {
  readonly onResize: (event: PointerEvent, edge: FloatingResizeEdge) => void
  readonly onKeyboardResize: (event: KeyboardEvent, edge: FloatingResizeEdge) => void
}) {
  return <>{handles.map(({ edge, label }) => <div key={edge} className={css.handle} data-resize-edge={edge}
    role="separator" tabIndex={0} aria-label={`从${label}调整智能问答大小`} title={`拖动${label}调整大小；方向键微调`}
    onPointerDown={(event) => { onResize(event, edge) }} onKeyDown={(event) => { onKeyboardResize(event, edge) }} />)}</>
}
