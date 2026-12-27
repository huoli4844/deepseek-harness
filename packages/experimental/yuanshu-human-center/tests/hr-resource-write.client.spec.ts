// @vitest-environment jsdom
/** 人力单据写入客户端回归：同源路径、方法、请求体与后台错误消息透传。 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BusinessWriteError } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import {
  createHrRecord, deleteHrRecord, fetchHrFieldOptions, updateHrRecord, uploadHrFile,
} from '../src/client/modules/human-center/hr-resource-source.ts'

beforeEach(() => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '3')
})

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear() })

it('新增、更新、删除人力单据使用对应同源路径与方法', async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => {
    if (init?.method === 'DELETE') return Response.json({ code: 200, data: { id: 7 } })
    if (init?.method === 'PUT') return Response.json({ code: 200, data: { id: 7 } })
    return Response.json({ code: 200, data: { id: 8 } })
  })
  vi.stubGlobal('fetch', fetcher)
  const signal = new AbortController().signal
  await expect(createHrRecord('contracts', { contract_no: 'HT-1' }, signal)).resolves.toEqual({ id: 8 })
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/contracts')
  expect(fetcher.mock.calls[0]?.[1]?.method).toBe('POST')
  expect(fetcher.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ contract_no: 'HT-1' }))

  await expect(updateHrRecord('contracts', 7, { notes: '变更' }, signal)).resolves.toEqual({ id: 7 })
  expect(fetcher.mock.calls[1]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/contracts/7')
  expect(fetcher.mock.calls[1]?.[1]?.method).toBe('PUT')

  await expect(deleteHrRecord('contracts', 7, signal)).resolves.toEqual({ id: 7 })
  expect(fetcher.mock.calls[2]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/contracts/7')
  expect(fetcher.mock.calls[2]?.[1]?.method).toBe('DELETE')
})

it('后台拒绝时透传中文原因与状态码', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 409, message: '已生效单据只能推进状态。' }, { status: 409 })))
  await expect(deleteHrRecord('contracts', 7, new AbortController().signal)).rejects.toMatchObject({
    status: 409, message: '已生效单据只能推进状态。',
  })
  await expect(deleteHrRecord('contracts', 7, new AbortController().signal)).rejects.toBeInstanceOf(BusinessWriteError)
})

it('读取关联字段选项并传递关键字、父级与回显参数', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ code: 200, data: [
    { value: 9, label: '张三', facts: { employee_id: 9, position_id: 3 } }, { value: 10, label: '李四' },
  ] }))
  vi.stubGlobal('fetch', fetcher)
  await expect(fetchHrFieldOptions('contracts', 'employee_id', new AbortController().signal))
    .resolves.toEqual([
      { value: '9', label: '张三', facts: { employee_id: 9, position_id: 3 } },
      { value: '10', label: '李四' },
    ])
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-workbench/organization/hr-records/contracts/options/employee_id')
  await expect(fetchHrFieldOptions('payroll-items', 'performance_result_id', new AbortController().signal, {
    keyword: '张', parent: '12', selected: '9',
  })).resolves.toHaveLength(2)
  expect(fetcher.mock.calls[1]?.[0])
    .toBe('/yuanshu-workbench/organization/hr-records/payroll-items/options/performance_result_id?keyword=%E5%BC%A0&parent=12&selected=9')
})

it('上传文件通过资料库同源代理并返回文件标识与名称', async () => {
  const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ code: 200, data: { id: 321, name: '背调授权.pdf' } }))
  vi.stubGlobal('fetch', fetcher)
  const file = new File(['content'], '授权.pdf', { type: 'application/pdf' })
  await expect(uploadHrFile(file, new AbortController().signal)).resolves.toEqual({ id: 321, name: '背调授权.pdf' })
  expect(fetcher.mock.calls[0]?.[0]).toBe('/yuanshu-doclib/files/upload')
  expect(fetcher.mock.calls[0]?.[1]?.method).toBe('POST')
  expect(fetcher.mock.calls[0]?.[1]?.body).toBeInstanceOf(FormData)
})

it('上传失败时透传后台中文原因', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ code: 413, message: '文件超过大小限制' }, { status: 413 })))
  await expect(uploadHrFile(new File(['x'], 'big.pdf'), new AbortController().signal))
    .rejects.toMatchObject({ status: 413, message: '文件超过大小限制' })
})
