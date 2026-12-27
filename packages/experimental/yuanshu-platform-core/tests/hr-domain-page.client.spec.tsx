// @vitest-environment jsdom
/** 业务域页面骨架回归：没有概览的域不渲染概览页签，直接展示首个办理视图。 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { HrDomainPage } from '../src/client/modules/human-center/HrDomainPage.tsx'
import { HR_RESOURCE_GROUPS } from '../src/client/modules/human-center/hr-resource-model.ts'

afterEach(cleanup)

const recruit = HR_RESOURCE_GROUPS.find(group => group.tab === 'recruit')

it('招聘与配置不提供概览页签，默认直接展示首个办理视图', () => {
  if (recruit === undefined) throw new Error('缺少招聘与配置分组定义')
  render(<HrDomainPage group={recruit} section="overview" onSectionChange={() => {}}
    overview={undefined} resource="candidates" onResourceChange={() => {}} schemaMap={{}}
    views={[{ id: 'view:recruitment-progress', label: '招聘进展', content: <p>招聘进展内容</p> }]} />)
  const tabs = within(screen.getByRole('tablist', { name: '招聘与配置页面分区' }))
  expect(tabs.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['招聘进展', '明细'])
  expect(tabs.getByRole('tab', { name: '招聘进展' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.getByText('招聘进展内容')).toBeTruthy()
})
