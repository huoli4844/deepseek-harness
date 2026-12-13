/** 项目文档受限 A2UI 表面与界面投影；只允许本地注册的字段和动作，不依赖网络。 */
import documentTemplate from './templates/project-document.v1.json' with { type: 'json' }
import type { DocumentOption, DocumentView } from './project-document-model.ts'
import { property } from './project-document-model.ts'

/** 模板和项目选择请求，选项由后台授权查询产生。 */
export interface DocumentSelection {
  readonly id: string
  readonly query: string
  readonly projects: readonly DocumentOption[]
  readonly collections: readonly DocumentOption[]
}

/** 对话轮询只投影本人的选择请求或文件任务。 */
export interface PendingDocument {
  readonly selection: DocumentSelection | null
  readonly job: DocumentView | null
}

/** 由模板字段定义生成 A2UI v0.8 白名单组件，动作只绑定人工通道。 */
export function documentSurface(job: DocumentView) {
  const fields = job.template.slots.map(slot => ({ id: slot.key,
    component: { TextField: { label: { literalString: slot.label }, text: { path: `/${slot.key}` }, textFieldType: 'longText' } } }))
  const actions = [...documentTemplate.fileActions, ...documentTemplate.layout.footer]
  return {
    surfaceUpdate: { surfaceId: job.id, components: [
      { id: 'root', component: { Column: { children: { explicitList: ['fileName', ...fields.map(field => field.id), 'collection', 'directory', ...actions] } } } },
      ...fields,
      ...['fileName', 'collection', 'directory'].map(key => ({ id: key, component: { TextField: {
        label: { literalString: `projectDocument.${key}` }, text: { path: `/${key}` },
      } } })),
      ...actions.map(action => ({ id: `${action}-label`, component: { Text: { text: { literalString: `projectDocument.${action}` } } } })),
      ...actions.map(action => ({ id: action, component: { Button: { child: `${action}-label`, action: { name: `project-document.${action}` } } } })),
    ] },
    dataModelUpdate: { surfaceId: job.id, path: '/', contents: [...job.template.slots.map(slot => ({ key: slot.key, valueString: job.values[slot.key] ?? '' })),
      { key: 'fileName', valueString: job.fileName }, { key: 'collection', valueString: job.destination?.collection ?? '' },
      { key: 'directory', valueString: job.destination?.directory ?? '' }] },
    beginRendering: { surfaceId: job.id, root: 'root' },
  }
}

/** 选择器也使用受控 A2UI，不接受模型指定样式或后台动作。 */
export function selectionSurface(selection: DocumentSelection) {
  const controls = ['project', 'collection', 'keyword', 'template']
  return { surfaceUpdate: { surfaceId: selection.id, components: [
    { id: 'root', component: { Column: { children: { explicitList: [...controls, 'prepare', 'close'] } } } },
    ...controls.map(key => ({ id: key, component: { TextField: { label: { literalString: `projectDocument.${key}` }, text: { path: `/${key}` } } } })),
    ...['prepare', 'close'].map(key => ({ id: key, component: { Button: { child: `${key}-label`, action: { name: `project-document.${key}` } } } })),
    ...['prepare', 'close'].map(key => ({ id: `${key}-label`, component: { Text: { text: { literalString: `projectDocument.${key}` } } } })),
  ] }, beginRendering: { surfaceId: selection.id, root: 'root' } }
}

/** 检查网络投影为已知数据类型，组件只接受验证后的值。 */
export function isDocumentView(raw: unknown): raw is DocumentView {
  const id = property(raw, 'id'), template = property(raw, 'template'), slots = property(template, 'slots')
  const values = property(raw, 'values'), sources = property(raw, 'sources')
  return typeof id === 'string' && /^[0-9a-f-]{36}$/u.test(id) && Array.isArray(slots) && slots.length <= 100
    && typeof property(raw, 'fileName') === 'string' && typeof property(property(raw, 'project'), 'name') === 'string'
    && typeof property(property(raw, 'project'), 'id') === 'string'
    && typeof values === 'object' && values !== null && Object.values(values).every(value => typeof value === 'string')
    && typeof sources === 'object' && sources !== null && Object.values(sources).every(value => typeof value === 'string')
    && typeof property(template, 'name') === 'string'
    && slots.every(slot => typeof property(slot, 'key') === 'string' && typeof property(slot, 'label') === 'string')
    && ['editing', 'generated', 'uploading', 'uploaded', 'failed', 'uncertain'].includes(String(property(raw, 'stage')))
}
