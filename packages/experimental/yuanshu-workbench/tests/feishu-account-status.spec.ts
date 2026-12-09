/** 飞书展示投影仅保留状态和账号说明，不透传认证凭据或其他运行时数据。 */
import { expect, it } from 'vitest'
import { feishuAccountView } from '../src/feishu-account-status.ts'

it('已连接时显示插件报告的真实账号中文说明', () => {
  expect(feishuAccountView({ phase: 'connected', status: { zh: '已连接', en: 'Connected' },
    detail: { zh: '当前账号：张三', en: 'Signed in as Zhang' } })).toEqual({
    state: 'connected', status: '已连接', detail: '当前账号：张三',
  })
})
it('未安装、未授权和读取失败不报告为已连接', () => {
  expect(feishuAccountView(undefined).state).toBe('not-loaded')
  expect(feishuAccountView({ phase: 'disconnected', status: { zh: '未连接' } }).state).toBe('disconnected')
  expect(feishuAccountView({ phase: 'unavailable', status: { zh: '状态不可用' } }).state).toBe('unavailable')
})
