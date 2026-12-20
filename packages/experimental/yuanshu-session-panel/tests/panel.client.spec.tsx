// @vitest-environment jsdom
/** 原始右栏回归：检查内容、三维脚本和隔离权限，不执行后台操作。 */
import { afterEach, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
vi.mock('@deepseek-ai/dsh-yuanshu-platform-core/client', async () => ({
  ...(await import('../../yuanshu-platform-core/src/client/shared/locale-context.tsx')),
}))
import { Panel } from '../src/client/Panel.tsx'
import { referenceDocument } from '../src/client/reference/document.ts'
import { panelViewModel } from '../src/client/viewmodel.ts'
import { session, catalog } from './fixture.client.ts'
import { createTestLocale, PanelLocale } from './locale.client.tsx'
vi.mock('@deepseek-ai/dsh-yuanshu-doclib/client', () => ({ ChartView: () => null }))

afterEach(cleanup)
it('完整保留原型经营内容、三维本体及拖动动画', () => {
  render(<PanelLocale>
    <Panel value={panelViewModel(session, catalog, [], null, null)} flowFilesEnabled={false} onFlowFilesChange={() => {}} />
  </PanelLocale>)
  const frame = screen.getByTitle('元枢工业 AI 大脑运行面板（原型仿真数据）')
  expect(frame.getAttribute('sandbox')).toBe('allow-scripts')
  expect(frame.getAttribute('srcdoc')).toBe(referenceDocument)
  for (const content of ['onto3d', 'v1.1.17', 'OWL-S 1.1', 'ontoFlowCount', 'ontoFlowLeg', '年度收入', '9.82',
    '综合毛利', '交付达成', '逾期应收', 'HY-025', 'HY-021', 'pointermove', 'requestAnimationFrame']) {
    expect(referenceDocument).toContain(content)
  }
  expect(referenceDocument).not.toContain('>16 流程<')
  // 关键指标区块保留四张 KPI 卡片与实时刷新，仅移除底部调用统计状态条
  expect(referenceDocument).not.toContain('k-foot')
  expect(referenceDocument).not.toContain('kOnto')
})
it('隔离原型不加载远程字体，不包含主聊天脚本和后台写操作', () => {
  expect(referenceDocument).toContain("default-src 'none'")
  expect(referenceDocument).not.toContain('原型仿真数据 · 非后台实时经营数据')
  expect(referenceDocument).not.toContain('fetch(')
  expect(referenceDocument).not.toContain('function send(')
  expect(referenceDocument).not.toContain('https://miaoda')
})
it('语言切换后运行面板标题与隔离文档立即切换为英文', () => {
  const locale = createTestLocale('zh')
  render(<PanelLocale locale={locale}>
    <Panel value={panelViewModel(session, catalog, [], null, null)} flowFilesEnabled={false} onFlowFilesChange={() => {}} />
  </PanelLocale>)
  expect(screen.getByTitle('元枢工业 AI 大脑运行面板（原型仿真数据）')).toBeTruthy()
  act(() => { locale.setActive('en') })
  const frame = screen.getByTitle('YuanShu industrial AI brain run panel (prototype simulation data)')
  expect(frame.getAttribute('srcdoc')).toContain('Annual revenue')
  expect(frame.getAttribute('srcdoc')).not.toContain('年度收入')
})
