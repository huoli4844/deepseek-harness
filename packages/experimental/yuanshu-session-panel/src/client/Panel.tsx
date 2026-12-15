/** 原文件右栏展示：完整保留内容和三维交互，在隔离 iframe 中运行原型数据，不访问业务后台。 */
import type { PanelViewModel } from './model.ts'
import { ReferenceFrame } from './ReferenceFrame.tsx'

/** 使用用户提供的右侧面板原型，保持与宿主会话接口兼容。 */
export function Panel({ value }: { readonly value: PanelViewModel }) {
  return <ReferenceFrame key={value.sessionId} running={value.running} />
}
