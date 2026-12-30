/** 校验项目同源路径映射和允许的方法，不依赖实际后台。 */
import { expect, it } from 'vitest'
import { projectProxyRoute } from '../src/project-proxy.ts'

it('项目与工时通过少仕接口，周报按用户每周走独立应用接口', () => {
  expect(projectProxyRoute('/yuanshu-workbench/dicts/ss_cost_category')).toEqual({
    path: '/api/v1/dicts/ss_cost_category', methods: ['GET'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/projects')).toEqual({ path: '/api/v1/apps/shaoshi/projects', methods: ['GET', 'POST'] })
  expect(projectProxyRoute('/yuanshu-workbench/projects/EP220501')).toEqual({ path: '/api/v1/apps/shaoshi/projects/EP220501', methods: ['GET'] })
  expect(projectProxyRoute('/yuanshu-workbench/projects/P-1/labor-hours/42')).toEqual({
    path: '/api/v1/apps/shaoshi/projects/P-1/labor-hours/42', methods: ['PUT', 'DELETE'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/weekly-reports')).toEqual({
    path: '/api/v1/apps/deepseek-harness/weekly-reports', methods: ['GET', 'PUT'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/weekly-reports/submit')).toEqual({
    path: '/api/v1/apps/deepseek-harness/weekly-reports/submit', methods: ['POST'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/daily-reports/2026-12-30')).toEqual({
    path: '/api/v1/apps/deepseek-harness/daily-reports/2026-12-30', methods: ['GET', 'PUT'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/daily-reports/calendar')).toEqual({
    path: '/api/v1/apps/deepseek-harness/daily-reports/calendar', methods: ['GET'],
  })
})

it('不映射未实现的项目路由、错误资源标识、编码路径分隔符和已下线的工时提交路径', () => {
  for (const path of ['P-1/weekly-reports', 'P-1/weekly-reports/2', 'P-1/labor-hours/0', 'P-1/labor-hours/submit',
    'P-1/labor-hours/42/submit', 'a%2Fb/labor-hours']) {
    expect(projectProxyRoute(`/yuanshu-workbench/projects/${path}`)).toBeUndefined()
  }
})

it('项目合同仅开放列表查询和草稿创建所用的集合路径', () => {
  expect(projectProxyRoute('/yuanshu-workbench/projects/P-1/contracts')).toEqual({
    path: '/api/v1/apps/shaoshi/projects/P-1/contracts', methods: ['GET', 'POST'],
  })
  expect(projectProxyRoute('/yuanshu-workbench/projects/P-1/contracts/1')).toBeUndefined()
  expect(projectProxyRoute('/yuanshu-workbench/projects/P-1/contracts/submit')).toBeUndefined()
})

it('项目详情扩展资源仅允许集合读取，不开放写入和单条操作', () => {
  for (const resource of ['finance-summary', 'purchase-orders', 'milestones', 'gates', 'stakeholders', 'documents', 'reports', 'equipment-hours']) {
    expect(projectProxyRoute(`/yuanshu-workbench/projects/P-1/${resource}`)).toEqual({
      path: `/api/v1/apps/shaoshi/projects/P-1/${resource}`, methods: ['GET'],
    })
    expect(projectProxyRoute(`/yuanshu-workbench/projects/P-1/${resource}/42`)).toBeUndefined()
  }
})

it('业务图谱与节点数量代理统一读取少仕流程接口，项目业务操作仍保留原命名空间', () => {
  expect(projectProxyRoute('/yuanshu-workbench/business-flows/engineering'))
    .toEqual({ path: '/api/v1/apps/shaoshi/business-flows/engineering', methods: ['GET'] })
  expect(projectProxyRoute('/yuanshu-workbench/business-flows/hr'))
    .toEqual({ path: '/api/v1/apps/shaoshi/business-flows/hr', methods: ['GET'] })
  expect(projectProxyRoute('/yuanshu-workbench/business-flows/procurement/counts'))
    .toEqual({ path: '/api/v1/apps/shaoshi/business-flows/procurement/counts', methods: ['GET'] })
  expect(projectProxyRoute('/yuanshu-workbench/projects')).toEqual({ path: '/api/v1/apps/shaoshi/projects', methods: ['GET', 'POST'] })
})


/** 质量与门禁字典必须通过代理读取，供写操作下拉选项使用。 */
it('allows quality and gate dictionaries through the read proxy', () => {
  expect(projectProxyRoute('/yuanshu-workbench/dicts/shaoshi_gate_status')?.path).toBe('/api/v1/dicts/shaoshi_gate_status')
  expect(projectProxyRoute('/yuanshu-workbench/dicts/ss_nonconformance_status')?.path).toBe('/api/v1/dicts/ss_nonconformance_status')
  expect(projectProxyRoute('/yuanshu-workbench/dicts/unsafe-dict')).toBeUndefined()
})

it('通用工作台投影仅放行只读 REST workbench 路径', () => {
  for (const endpoint of ['briefing', 'decision-queue', 'home', 'positions', 'position', 'navigator']) {
    expect(projectProxyRoute(`/yuanshu-workbench/workbench/${endpoint}`)).toEqual({
      path: `/api/v1/apps/shaoshi/workbench/${endpoint}`, methods: ['GET'],
    })
  }
  expect(projectProxyRoute('/yuanshu-workbench/workbench/unknown')).toBeUndefined()
  expect(projectProxyRoute('/yuanshu-workbench/workbench/records')).toBeUndefined()
})
