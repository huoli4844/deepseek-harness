// @vitest-environment jsdom
/** 验证受控表面、内容变更、真实保存结果和纯展示弹窗，不写线上数据。 */
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
import type { DocumentView } from '../src/business-forms/project-document-model.ts'
import { documentSurface } from '../src/business-forms/project-document.ts'
import { documentControls, documentErrorKey } from '../src/client/modules/project-document/viewmodel.ts'
import { DocumentEditor } from '../src/client/modules/project-document/DocumentEditor.tsx'
import { projectDocumentZh } from '../src/client/modules/project-document/project-document-locales.ts'
import { pendingDocument, saveDocument } from '../src/client/modules/project-document/source.ts'

const job: DocumentView = { id: '00000000-0000-4000-8000-000000000001',
  template: { documentId: '8', fileId: '9', name: '项目计划模板.docx', hash: 'test',
    slots: [{ key: 'field_0', label: '项目名称' }], excerpt: '{{项目名称}}' },
  project: { id: 'P1', name: '甲项目' }, values: { field_0: '甲项目' }, sources: { field_0: 'project' },
  fileName: '项目计划.docx', stage: 'generated', updatedAt: '2026-11-30T00:00:00Z' }
const strings: Readonly<Record<string, string>> = projectDocumentZh
const t: WorkbenchT = key => strings[key] ?? key

afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals() })

it('修改字段或文件名后禁止保存旧文件和上传，结果不明确时冻结写入', () => {
  expect(documentControls(job, { field_0: '乙项目' }, job.fileName)).toMatchObject({ canUpload: false, canUseFile: false })
  expect(documentControls(job, job.values, '新名称.docx')).toMatchObject({ canUpload: false, dirty: true })
  expect(documentControls({ ...job, stage: 'uncertain' }, job.values, job.fileName)).toMatchObject({ locked: true, canUpload: false })
  expect(documentErrorKey(new TypeError('network'))).toBe('projectDocument.error')
})

it('弹窗展示真实字段、来源、独立上传确认和缓存状态，处理中不能关闭', () => {
  const action = vi.fn()
  render(<DocumentEditor job={job} values={job.values} name={job.fileName} collections={[{ id: '3', name: '项目资料' }]}
    collection="3" directory="" preview="" error="" notice="" busy controls={documentControls(job, job.values, job.fileName)}
    t={t} change={() => {}} action={action} />)
  expect(screen.getByRole('dialog', { name: '生成项目文件' }).textContent).toContain('项目资料')
  expect(screen.getByRole('textbox', { name: /项目名称/u })).toHaveProperty('value', '甲项目')
  const close = screen.getAllByRole('button', { name: '暂存并关闭' }).at(-1)
  if (!close) throw new Error('缺少暂存按钮')
  fireEvent.click(close)
  expect(action).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: '确认上传归档' })).toHaveProperty('disabled', true)
})

it('桌面保存尊重取消及真实路径，不把浏览器下载请求当作已保存', async () => {
  const save = vi.fn(async (_session: string, _mode: string) => ({ status: 'cancelled' as const }))
  await expect(saveDocument('chat', job, { canSaveAs: true, save })).resolves.toEqual({ status: 'cancelled' })
  expect(save.mock.calls[0]?.[1]).toBe('saveAs')
  await expect(saveDocument('chat', job, { canSaveAs: true, save: async () => ({ status: 'saved', path: '/chosen/project.docx' }) }))
    .resolves.toEqual({ status: 'saved', path: '/chosen/project.docx' })
})

it('篡改 A2UI 动作不能进入界面渲染', async () => {
  localStorage.setItem('workbench-client-token', 'test')
  localStorage.setItem('yuanshu-active-tenant', '1')
  const surface = documentSurface(job)
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ data: { job, selection: null,
    surface: { ...surface, beginRendering: { surfaceId: job.id, root: 'injected-action' } } } })))
  await expect(pendingDocument('chat', AbortSignal.timeout(1000))).rejects.toThrow('response')
})

it('受控表面快照包含模板字段与人工动作，不能携带执行地址', () => {
  expect(documentSurface(job)).toMatchSnapshot()
})
