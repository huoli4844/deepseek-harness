// @vitest-environment jsdom
/** 体系模板的列表、预览和草稿准备联动；模拟只读代理，不写入业务数据。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProjectTemplateBrowser } from '../src/client/templates/ProjectTemplateBrowser.tsx'
import { preferredTemplateCollection, projectTemplatePrompt, templateTree } from '../src/client/templates/viewmodel.ts'
import { loadTemplateTree } from '../src/client/templates/source.ts'
import type { DoclibDocument } from '../src/client/model.ts'

const project = { code: 'P001', name: '样机研发', stage: '设计' }
const document: DoclibDocument = { id: 'd1', fileId: 'f1', title: '项目计划模板', originalName: '项目计划模板.docx',
  mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', directoryPath: '研发体系/项目管理',
  sensitivity: '', parseStatus: '', tags: [], createdAt: '', updatedAt: '' }
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks() })

function installSource() {
  localStorage.setItem('workbench-client-token', 'employee')
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:test'), revokeObjectURL: vi.fn() }))
  const fetcher = vi.fn(async (url: string) => {
    if (url.endsWith('/collections')) return Response.json({ code: 200, data: { list: [
      { id: 'other', name: '项目档案' }, { id: 'system', name: '公司体系文件知识库' },
    ] } })
    if (url.includes('/documents?')) return Response.json({ code: 200,
      data: { list: [{ id: document.id, title: document.title, original_name: document.originalName,
        mime_type: document.mimeType, directory_path: document.directoryPath }], total: 1, page: 1, page_size: 20 } })
    if (url.endsWith('/documents/d1')) return Response.json({ code: 200, data: { document: {
      id: 'd1', file_id: 'f1', original_name: document.originalName, mime_type: document.mimeType,
    } } })
    if (url.includes('/office/pdf')) return new Response('%PDF-preview', { headers: { 'content-type': 'application/pdf' } })
    if (url.endsWith('/files/f1/preview')) return new Response('original-office-file', { headers: { 'content-type': document.mimeType } })
    throw new Error(`unexpected ${url}`)
  })
  vi.stubGlobal('fetch', fetcher)
  return fetcher
}

async function openTemplateFile() {
  const root = await screen.findByTitle('研发体系')
  fireEvent.click(root)
  const folder = screen.getByTitle('项目管理')
  fireEvent.click(folder)
  return screen.getByRole('button', { name: /项目计划模板.docx/u })
}

it('自动识别体系知识库，候选缺失时不默认选择无关项目档案', () => {
  expect(preferredTemplateCollection([{ id: 'a', code: '', name: '项目文件', description: '' }])).toBe('')
  expect(preferredTemplateCollection([{ id: 'a', code: '', name: '公司体系文件', description: '' }])).toBe('a')
  expect(templateTree([document]).folders.get('研发体系')?.folders.get('项目管理')?.files).toEqual([document])
})

it('提示语包含当前项目和模板，不把文件扩展名当作生成标题', () => {
  const prompt = projectTemplatePrompt(project, document, '公司体系文件')
  expect(prompt).toContain('本项目《项目计划模板》文件')
  expect(prompt).toContain('样机研发（P001）')
  expect(prompt).toContain('当前阶段：设计')
  expect(prompt).toContain('研发体系/项目管理')
  expect(prompt).not.toContain('模板.docx》')
})

it('选择文件后展示预览，仅点击按钮才准备原始附件和提示语，保存接口从未调用', async () => {
  const fetcher = installSource()
  const onStageDraft = vi.fn(async () => {})
  render(<ProjectTemplateBrowser project={project} onStageDraft={onStageDraft} />)
  fireEvent.click(await openTemplateFile())
  await screen.findByTitle('体系文件内容预览')
  expect(onStageDraft).not.toHaveBeenCalled()
  const select = screen.getByRole('combobox', { name: '体系文件知识库' })
  expect(select).toHaveProperty('value', 'system')
  fireEvent.click(screen.getByRole('button', { name: '根据此文件生成本项目文件' }))
  await screen.findByText('模板和项目提示语已加入对话输入框，请核对后点击发送。')
  expect(onStageDraft).toHaveBeenCalledWith(expect.objectContaining({ name: document.originalName, size: 20 }),
    expect.stringContaining('样机研发（P001）'), expect.any(AbortSignal))
  expect(fetcher.mock.calls.some(([url]) => url.includes('collection_id=system'))).toBe(true)
  expect(fetcher.mock.calls.some(([url]) => /upload|ingest|delete|projects/u.test(url))).toBe(false)
})

it('对话暂存失败时保留选择和预览，员工可以重试', async () => {
  installSource()
  const onStageDraft = vi.fn(async () => { throw new Error('输入框正在发送，请稍后重试。') })
  render(<ProjectTemplateBrowser project={project} onStageDraft={onStageDraft} />)
  fireEvent.click(await openTemplateFile())
  await screen.findByTitle('体系文件内容预览')
  fireEvent.click(screen.getByRole('button', { name: '根据此文件生成本项目文件' }))
  await screen.findByText('输入框正在发送，请稍后重试。')
  expect(screen.getByTitle('体系文件内容预览')).toBeTruthy()
  await waitFor(() => { expect(screen.getByRole('button', { name: '根据此文件生成本项目文件' })).toHaveProperty('disabled', false) })
})

it('后台搜索透传当前知识库和关键词，不只在当前页过滤', async () => {
  const fetcher = installSource()
  render(<ProjectTemplateBrowser project={project} onStageDraft={undefined} />)
  await openTemplateFile()
  fireEvent.change(screen.getByRole('textbox', { name: '搜索体系文件' }), { target: { value: '项目计划' } })
  fireEvent.click(screen.getByRole('button', { name: '搜索' }))
  await waitFor(() => { expect(fetcher.mock.calls.some(([url]) => url.includes('keyword=%E9%A1%B9%E7%9B%AE%E8%AE%A1%E5%88%92'))).toBe(true) })
})

it('切换项目中止未完成的模板读取，不把旧项目提示语加入新对话', async () => {
  const fetcher = installSource()
  const onStageDraft = vi.fn(async () => {})
  const view = render(<ProjectTemplateBrowser key="P001" project={project} onStageDraft={onStageDraft} />)
  fireEvent.click(await openTemplateFile())
  await screen.findByTitle('体系文件内容预览')
  let complete: ((response: Response) => void) | undefined
  let signal: AbortSignal | null | undefined
  vi.stubGlobal('fetch', (url: string, options?: RequestInit) => {
    if (!url.endsWith('/files/f1/preview')) return fetcher(url)
    signal = options?.signal
    return new Promise<Response>((resolve) => { complete = resolve })
  })
  fireEvent.click(screen.getByRole('button', { name: '根据此文件生成本项目文件' }))
  await waitFor(() => { expect(complete).toBeDefined() })
  view.rerender(<ProjectTemplateBrowser key="P002" project={{ ...project, code: 'P002' }} onStageDraft={onStageDraft} />)
  expect(signal?.aborted).toBe(true)
  complete?.(new Response('original-office-file'))
  await waitFor(() => { expect(screen.getByRole('combobox', { name: '体系文件知识库' })).toHaveProperty('value', 'system') })
  expect(onStageDraft).not.toHaveBeenCalled()
})

it('目录加载后可通过键盘调整分栏宽度，搜索结果展开目录', async () => {
  installSource()
  render(<ProjectTemplateBrowser project={project} onStageDraft={undefined} />)
  await screen.findByTitle('研发体系')
  const divider = screen.getByRole('separator', { name: '调整目录与预览宽度' })
  fireEvent.keyDown(divider, { key: 'ArrowRight' })
  expect(divider.getAttribute('aria-valuenow')).toBe('32')
  fireEvent.change(screen.getByRole('textbox', { name: '搜索体系文件' }), { target: { value: '计划' } })
  fireEvent.click(screen.getByRole('button', { name: '搜索' }))
  const file = await screen.findByRole('button', { name: /项目计划模板.docx/u })
  expect(file.closest('details')?.open).toBe(true)
})

it('读取后续页的文件并放进对应目录', async () => {
  localStorage.setItem('workbench-client-token', 'employee')
  const fetcher = vi.fn(async (url: string) => {
    const page = Number(new URL(url, 'http://localhost').searchParams.get('page'))
    return Response.json({ code: 200, data: { page, page_size: 1, total: 2,
      list: [{ id: String(page), directory_path: page === 1 ? '研发/立项' : '采购/验收' }] } })
  })
  vi.stubGlobal('fetch', fetcher)
  const result = await loadTemplateTree('system', '', new AbortController().signal)
  const folders = templateTree(result.documents).folders
  expect(fetcher).toHaveBeenCalledTimes(2)
  expect(folders.get('采购')?.folders.get('验收')?.files[0]?.id).toBe('2')
})

it('鼠标拖动分栏按移动距离调整，拖到边界仍保留两侧空间', async () => {
  installSource()
  render(<ProjectTemplateBrowser project={project} onStageDraft={undefined} />)
  await screen.findByTitle('研发体系')
  const divider = screen.getByRole('separator', { name: '调整目录与预览宽度' })
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 600))
  Object.defineProperties(divider, {
    setPointerCapture: { value: vi.fn() },
    hasPointerCapture: { value: () => true },
  })
  fireEvent.pointerDown(divider, { button: 0, clientX: 305, pointerId: 1 })
  fireEvent.pointerMove(divider, { clientX: 405, pointerId: 1 })
  expect(divider.getAttribute('aria-valuenow')).toBe('40')
  fireEvent.pointerMove(divider, { clientX: 910, pointerId: 1 })
  expect(divider.getAttribute('aria-valuenow')).toBe('65')
})

it('模板树复用资料中心图标，通用 MIME 按扩展名识别，文件名不明确时使用 MIME', async () => {
  const { TemplateTree } = await import('../src/client/templates/TemplateTree.tsx')
  const documents = [
    { ...document, id: 'word', originalName: '任务书.docx', mimeType: 'application/octet-stream' },
    { ...document, id: 'excel', originalName: '清单.xlsx', mimeType: '' },
    { ...document, id: 'pdf', originalName: '说明.pdf', mimeType: '' },
    { ...document, id: 'image', originalName: '图片.png', mimeType: '' },
    { ...document, id: 'mime', originalName: '无扩展名', mimeType: 'application/pdf' },
  ]
  render(<TemplateTree folder={templateTree(documents)} expandAll selectedId={undefined} busy={false} onSelect={() => {}} />)
  for (const [name, kind] of [['任务书.docx', 'word'], ['清单.xlsx', 'excel'], ['说明.pdf', 'pdf'], ['图片.png', 'image'], ['无扩展名', 'pdf']] as const) {
    expect(screen.getByRole('button', { name }).querySelector('[data-kind]')?.getAttribute('data-kind')).toBe(kind)
  }
  expect(screen.getByTitle('研发体系').querySelector('[data-kind=folder]')).toBeTruthy()
})
