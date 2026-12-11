/** 项目管理只读代理路径契约，不依赖客户端或网络。 */
import { expect, it } from 'vitest'
import { projectProxyRoute } from '../src/project-proxy.ts'

it('新增管理资源只允许读取且保留项目编码，字典代理不放开任意路径', () => {
  for (const resource of ['risks', 'changes', 'deliveries', 'acceptances']) {
    expect(projectProxyRoute(`/yuanshu-workbench/projects/P001/${resource}`)).toEqual({
      path: `/api/v1/apps/shaoshi/projects/P001/${resource}`, methods: ['GET'],
    })
    expect(projectProxyRoute(`/yuanshu-workbench/projects/P001/${resource}/1`)).toBeUndefined()
  }
  expect(projectProxyRoute('/yuanshu-workbench/dicts/ss_project_risk_status')?.methods).toEqual(['GET'])
  expect(projectProxyRoute('/yuanshu-workbench/dicts/private')).toBeUndefined()
})
