// @vitest-environment jsdom
/** 工作方法交互回归：业务链路始终可选，显示模式只作用于当前链路，不请求网络。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { WorkMethodsScreen } from '../../yuanshu-doclib/src/client/work-methods/WorkMethodsScreen.tsx'
import { zh } from '../src/client/core/locales/locales.ts'
import type { WorkbenchT } from '../src/client/app/page-api.ts'
vi.mock('../../yuanshu-doclib/src/client/business-flow/BusinessFlowScreen.tsx', () => ({
  BusinessFlowScreen: ({ flowKey }: { flowKey?: string }) => <div data-testid="graph">{flowKey}</div>,
}))
vi.mock('../../yuanshu-doclib/src/client/procurement-chain/ProcurementChain.tsx', () => ({
  FlowChainView: ({ template }: { template: { title: string } }) => <div data-testid="static">{template.title}</div>,
}))
const translations: Record<string, string> = zh
const t: WorkbenchT = key => translations[key] ?? key
afterEach(cleanup)
it('链路作为第一层级，默认静态，图谱绑定当前链路，切换链路重新显示静态', () => {
  render(<WorkMethodsScreen t={t} />)
  expect(screen.getByTestId('static').textContent).toBe('procurementChain.title')
  fireEvent.click(screen.getByRole('button', { name: '业务流程图谱' }))
  expect(screen.getByTestId('graph').textContent).toBe('procurement')
  expect(screen.queryByTestId('static')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: t('qualityChain.title') }))
  expect(screen.getByTestId('static').textContent).toBe('qualityChain.title')
  fireEvent.click(screen.getByRole('button', { name: '业务流程图谱' }))
  expect(screen.getByTestId('graph').textContent).toBe('quality')
  fireEvent.click(screen.getByRole('button', { name: t('devChain.title') }))
  fireEvent.click(screen.getByRole('button', { name: '业务流程图谱' }))
  expect(screen.getByTestId('graph').textContent).toBe('engineering')
})
