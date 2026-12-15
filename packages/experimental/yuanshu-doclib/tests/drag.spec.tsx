// @vitest-environment jsdom
/** 验证资料库文件行可拖拽到对话输入框：按下预取字节、dragstart 交给宿主拖拽服务。 */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { FileDragActions } from '@deepseek-ai/dsh-client-ui-primitives'
import { DocumentTable } from '../src/client/components/DocumentTable.tsx'
import type { DoclibDocument } from '../src/client/model.ts'
import { t } from './support.client.ts'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  localStorage.clear()
})

/** 拖拽服务桩：记录预取内容，返回可观察的 start/release。 */
function dragStub() {
  const start = vi.fn(() => true)
  const release = vi.fn()
  const prepare = vi.fn(async () => ({ start, release }))
  const reportFailure = vi.fn()
  return { actions: { prepare, reportFailure } satisfies FileDragActions, prepare, start, release, reportFailure }
}

/** 拖拽事件载荷：jsdom 没有 DataTransfer 构造器，用最小可写对象代替。 */
function transfer(): DataTransfer {
  return { types: ['application/x-dsh-file'], setData: vi.fn(), items: [], effectAllowed: 'copy' } as unknown as DataTransfer
}

/** 等预取的 Promise 链跑完，再触发 dragstart。 */
async function settle(): Promise<void> {
  await act(async () => { await Promise.resolve() })
}

it('知识库文档行按文件类型与标题预取', async () => {
  const drag = dragStub()
  const document: DoclibDocument = {
    id: 'doc-1', title: '质量手册', originalName: 'quality.pdf', directoryPath: '体系文件',
    mimeType: 'application/pdf', sensitivity: 'internal', parseStatus: 'parsed', tags: [],
    createdAt: '2026-11-25T00:30:00+08:00', updatedAt: '2026-11-25T01:00:00+08:00', fileId: 'file-9',
  }
  const noop = vi.fn()
  render(<DocumentTable documents={[document]} page={1} pageCount={1} total={1}
    loading={false} error={undefined} t={t} selected={new Set()} sort={undefined}
    onPage={noop} onOpen={noop} onMenu={noop} onToggle={noop} onToggleAll={noop}
    onSort={noop} onRetry={noop} fileDrag={drag.actions}
    dragFile={() => ({ name: 'quality.pdf', mimeType: 'application/pdf', load: async () => new Blob(['pdf']) })} />)

  const name = screen.getByRole('button', { name: '质量手册' })
  const row = name.closest('tr')!
  expect(row.getAttribute('draggable')).toBe('true')
  fireEvent.pointerDown(name, { button: 0 })
  await waitFor(() => { expect(drag.prepare).toHaveBeenCalledWith(expect.objectContaining({
    kind: 'blob', name: 'quality.pdf', mediaType: 'application/pdf',
  }), expect.any(AbortSignal)) })

  await settle()
  fireEvent.dragStart(row, { dataTransfer: transfer() })
  expect(drag.start).toHaveBeenCalled()
})
