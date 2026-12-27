// @vitest-environment jsdom
/** 元枢市场卡片版本不一致提醒：本机插件提示上传新版本，后台目录提示下载新版本。 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SkillsMarket } from '../src/client/SkillsMarket.tsx'
import { zh } from '../src/client/locales.ts'

const t: React.ComponentProps<typeof SkillsMarket>['t'] = (key, args) => Object.entries(args ?? {})
  .reduce<string>((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
    String(Object.getOwnPropertyDescriptor(zh, key)?.value ?? key))

afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear() })

it('已安装插件卡片提示版本不一致并可打开上传新版本弹窗', async () => {
  localStorage.setItem('workbench-client-token', 'token')
  localStorage.setItem('yuanshu-active-tenant', '18')
  const backendPlugin = {
    id: 21, plugin_key: 'dsh-local-report', name: '@deepseek-ai/dsh-local-report', scope: 'tenant',
    category: '', description: '本地报表插件', icon: '', mandatory: true, published: true, tenant_enabled: true,
    allowed_version_range: '', platform_shared: false,
  }
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    if (url === '/yuanshu-skills/skills') return Response.json({ data: { list: [] } })
    if (url === '/yuanshu-workbench/skill-store/local') return Response.json({ data: [] })
    if (url === '/yuanshu-workbench/skill-store/bundled') return Response.json({ data: [] })
    if (url === '/yuanshu-workbench/agent-store' || url === '/yuanshu-workbench/agent-store/local') {
      return Response.json({ data: { items: [] } })
    }
    if (url.startsWith('/yuanshu-skills/workbench-plugins?')) {
      return Response.json({ data: { list: [backendPlugin], total: 1, platform_admin: false } })
    }
    if (url === '/yuanshu-skills/workbench-plugins/21') {
      return Response.json({ data: { plugin: backendPlugin, versions: [
        { id: 31, plugin_id: 21, version: '2.0.0', filename: 'report.zip',
          workbench_version_range: '', release_notes: '', published: true, is_recommended: true },
      ] } })
    }
    if (url.startsWith('/yuanshu-skills/tenants') || url.startsWith('/yuanshu-skills/user-tenants')) {
      return Response.json({ data: { list: [], total: 0 } })
    }
    if (url === '/yuanshu-skills/roles/all?status=1') return Response.json({ data: [] })
    return Response.json({ data: {} })
  }))
  render(<SkillsMarket t={t} loadPlugins={async () => [
    { name: '@deepseek-ai/dsh-local-report', version: '1.0.0', description: '本地报表插件', enabled: true },
  ]} loadAgentPresets={async () => []} />)
  fireEvent.click(await screen.findByRole('button', { name: /已安装插件/u }))
  const note = await screen.findByRole('note')
  expect(note.textContent).toContain('版本不一致')
  expect(note.textContent).toContain('本地 1.0.0')
  expect(note.textContent).toContain('后台 2.0.0')
  fireEvent.click(screen.getByRole('button', { name: '上传新版本' }))
  await waitFor(() => {
    expect(screen.getByText('检测到后台已有对应插件，提交后将向该插件上传本地新版本。')).toBeTruthy()
  })
})
