/** 校验技能市场代理的路径映射与方法约束，不依赖实际后台。 */
import { expect, it } from 'vitest'
import { skillsProxyRoute } from '../src/skills-proxy.ts'

it('三个列表路由只允许 GET', () => {
  expect(skillsProxyRoute('/yuanshu-skills/skills', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/skills',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skill-sources', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/skill-sources',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skill-packages', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/skill-packages',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills', 'POST')).toEqual({ type: 'method', allow: 'GET' })
})

it('安装来源与导入包只允许 POST', () => {
  expect(skillsProxyRoute('/yuanshu-skills/skills/install-from-source', 'POST')).toEqual({
    type: 'write', remote: '/api/v1/skills/install-from-source',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/import-package', 'POST')).toEqual({
    type: 'upload', remote: '/api/v1/skills/import-package',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/import-package', 'GET')).toEqual({ type: 'method', allow: 'POST' })
  expect(skillsProxyRoute('/yuanshu-skills/skills/install-from-source', 'PUT')).toEqual({ type: 'method', allow: 'POST' })
})

it('导出包与客户端包按 ID 转发为二进制', () => {
  expect(skillsProxyRoute('/yuanshu-skills/skills/skill_01h9x/export-package', 'GET')).toEqual({
    type: 'binary', remote: '/api/v1/skills/skill_01h9x/export-package',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/skill-42.v2/package', 'GET')).toEqual({
    type: 'binary', remote: '/api/v1/client/skills/skill-42.v2/package',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/skill_01h9x/export-package', 'DELETE')).toEqual({
    type: 'method', allow: 'GET',
  })
})

it('未知路径与非法 ID 不转发', () => {
  expect(skillsProxyRoute('/yuanshu-skills/unknown', 'GET')).toBeUndefined()
  expect(skillsProxyRoute('/yuanshu-skills/skills/a%2Fb/export-package', 'GET')).toBeUndefined()
})

it('工作台插件管理路由映射到后台管理接口并限制方法', () => {
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins', 'GET')).toEqual({ type: 'read', remote: '/api/v1/workbench-plugins' })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins', 'POST')).toEqual({ type: 'write', remote: '/api/v1/workbench-plugins' })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12', 'PUT')).toEqual({ type: 'write', remote: '/api/v1/workbench-plugins/12' })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12', 'DELETE')).toEqual({ type: 'delete', remote: '/api/v1/workbench-plugins/12' })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/tenant-settings', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/workbench-plugins/12/tenant-settings',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/roles', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/workbench-plugins/12/roles',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/roles', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/workbench-plugins/12/roles',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/roles', 'DELETE')).toEqual({
    type: 'method', allow: 'GET, PUT',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions', 'POST')).toEqual({
    type: 'upload', remote: '/api/v1/workbench-plugins/12/versions',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions/4', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/workbench-plugins/12/versions/4',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions/4', 'DELETE')).toEqual({
    type: 'delete', remote: '/api/v1/workbench-plugins/12/versions/4',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions/4/download', 'GET')).toEqual({
    type: 'binary', remote: '/api/v1/workbench-plugins/12/versions/4/download',
  })
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions/4/download', 'POST')).toEqual({
    type: 'method', allow: 'GET',
  })
  expect(skillsProxyRoute('/yuanshu-skills/me/workbench-plugins/12/versions/4/download', 'GET')).toEqual({
    type: 'binary', remote: '/api/v1/me/workbench-plugins/12/versions/4/download',
  })
  expect(skillsProxyRoute('/yuanshu-skills/me/workbench-plugins/12/versions/4/download', 'POST')).toEqual({
    type: 'method', allow: 'GET',
  })
  expect(skillsProxyRoute('/yuanshu-skills/me/workbench-plugins/12/roles', 'GET')).toBeUndefined()
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/12/versions', 'GET')).toEqual({ type: 'method', allow: 'POST' })
  expect(skillsProxyRoute('/workbench-plugins', 'GET')).toBeUndefined()
  expect(skillsProxyRoute('/yuanshu-skills/workbench-plugins/x/versions', 'POST')).toBeUndefined()
})

it('后台技能编辑删除、字典与智能体管理路由映射到对应后台接口', () => {
  expect(skillsProxyRoute('/yuanshu-skills/skills/12', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/skills/12',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/12', 'PUT')).toEqual({
    type: 'write', remote: '/api/v1/skills/12',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/12', 'DELETE')).toEqual({
    type: 'delete', remote: '/api/v1/skills/12',
  })
  expect(skillsProxyRoute('/yuanshu-skills/skills/12', 'POST')).toEqual({
    type: 'method', allow: 'GET, PUT, DELETE',
  })
  expect(skillsProxyRoute('/yuanshu-skills/dicts/skill_category', 'GET')).toEqual({
    type: 'read', remote: '/api/v1/dicts/skill_category',
  })
  expect(skillsProxyRoute('/yuanshu-skills/dicts/skill_category', 'POST')).toEqual({
    type: 'method', allow: 'GET',
  })
  expect(skillsProxyRoute('/yuanshu-skills/agents', 'POST')).toEqual({
    type: 'write', remote: '/api/v1/apps/deepseek-harness/agents',
  })
  expect(skillsProxyRoute('/yuanshu-skills/agents', 'GET')).toEqual({
    type: 'method', allow: 'POST',
  })
  expect(skillsProxyRoute('/yuanshu-skills/agents/report-agent', 'DELETE')).toEqual({
    type: 'delete', remote: '/api/v1/apps/deepseek-harness/agents/report-agent',
  })
  expect(skillsProxyRoute('/yuanshu-skills/agents/report-agent', 'GET')).toEqual({
    type: 'method', allow: 'DELETE',
  })
  expect(skillsProxyRoute('/yuanshu-skills/agents/BAD', 'DELETE')).toBeUndefined()
})

it('租户列表只读代理映射到后台租户接口', () => {
  expect(skillsProxyRoute('/yuanshu-skills/tenants', 'GET')).toEqual({ type: 'read', remote: '/api/v1/tenants' })
  expect(skillsProxyRoute('/yuanshu-skills/user-tenants', 'GET')).toEqual({ type: 'read', remote: '/api/v1/user/tenants' })
  expect(skillsProxyRoute('/yuanshu-skills/tenants', 'POST')).toEqual({ type: 'method', allow: 'GET' })
  expect(skillsProxyRoute('/yuanshu-skills/roles/all', 'GET')).toEqual({ type: 'read', remote: '/api/v1/roles/all' })
  expect(skillsProxyRoute('/yuanshu-skills/roles/all', 'POST')).toEqual({ type: 'method', allow: 'GET' })
})
