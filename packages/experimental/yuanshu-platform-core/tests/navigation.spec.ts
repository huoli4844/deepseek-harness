/** 导航队列只依据活跃界面目录，不接受越权目标或外部地址，不把排队当作成功。 */
import { expect, it } from 'vitest'
import { NavigationStore } from '../src/navigation/store.ts'
import { navigationRequestSchema } from '../src/navigation/model.ts'

const snapshot = { current: 'dashboard', blocked: false, targets: [
  { id: 'procurement-center', title: '采购工作台' },
  { id: 'project-operations', title: '项目管理', tabs: [{ id: 'documents', title: '文档生成' }] },
] }
it('只接受当前可见入口及声明的页签，任意URL和越权目标被拒绝', () => {
  const store = new NavigationStore()
  store.publish('s', 'tenant:user', snapshot)
  expect(() => store.open('s', 'tenant:user', { target: 'finance-center' })).toThrow('不可访问')
  expect(() => store.open('s', 'tenant:user', { target: 'project-operations', tab: 'unknown' })).toThrow('不可访问')
  expect(() => store.open('s', 'tenant:user', { target: 'procurement-center', projectCode: 'P01' })).toThrow('项目定位')
  expect(navigationRequestSchema.safeParse({ target: 'https://evil.test' }).success).toBe(false)
  expect(navigationRequestSchema.safeParse({ target: 'project-operations', projectCode: '../secret' }).success).toBe(false)
})
it('界面回执完成前始终pending，其他账号和不对应请求不能确认', () => {
  const store = new NavigationStore()
  store.publish('s', 'tenant:user', snapshot)
  const result = store.open('s', 'tenant:user', { target: 'project-operations', tab: 'documents', projectCode: 'P001' })
  expect(result.state).toBe('pending')
  expect(() => store.read('s', 'tenant:other')).toThrow('未就绪')
  expect(() => store.open('s', 'tenant:user', { target: 'procurement-center' })).toThrow('尚未结束')
  expect(() => { store.finish('s', 'tenant:user', { id: 'other', state: 'completed', message: '' }) }).toThrow('不匹配')
  store.finish('s', 'tenant:user', { id: result.id, state: 'completed', message: '已打开' })
  expect(store.read('s', 'tenant:user').receipt?.state).toBe('completed')
  expect(store.read('s', 'tenant:user').command).toBeUndefined()
})
it('表单阻止导航，快照过期不可用，卡住的请求转失败', () => {
  let now = 100
  const store = new NavigationStore(() => now)
  store.publish('s', 't:u', { ...snapshot, blocked: true })
  expect(() => store.open('s', 't:u', { target: 'procurement-center' })).toThrow('编辑内容')
  store.publish('s', 't:u', snapshot)
  store.open('s', 't:u', { target: 'procurement-center' })
  now += 31_000
  store.publish('s', 't:u', snapshot)
  expect(store.read('s', 't:u').receipt?.state).toBe('failed')
  now += 46_000
  expect(() => store.read('s', 't:u')).toThrow('未就绪')
})
