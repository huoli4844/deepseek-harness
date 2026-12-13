// @vitest-environment jsdom
/** 配置 JSON 默认展开，保存中与失败状态明确显示。 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { PersonalConfigPanel } from '../src/client/modules/personal-config/PersonalConfigPanel.tsx'
import type { PersonalConfiguration } from '../src/client/modules/personal-config/model.ts'
afterEach(cleanup)
it('默认展示完整配置，失败保留内容并允许重试', () => {
  const value: PersonalConfiguration = { schemaVersion: 1, appearance: { theme: 'dark', textSize: 'small' },
    assistant: { placement: 'embedded', openOnEdge: false, closeOnKnowledge: false, hideOnLeave: false },
    personalPages: [], skills: [], agents: [] }
  const retry = vi.fn()
  const { rerender } = render(<PersonalConfigPanel value={value} status={{ phase: 'saving' }} onRetry={retry} />)
  expect(screen.getByLabelText('个人配置 JSON').textContent).toContain('"theme": "dark"')
  expect(screen.getByRole('button', { name: '重试同步' }).hasAttribute('disabled')).toBe(true)
  rerender(<PersonalConfigPanel value={value} status={{ phase: 'error', message: '网络不可用' }} onRetry={retry} />)
  expect(screen.getByRole('alert').textContent).toBe('同步失败')
  expect(screen.getByText('网络不可用')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '重试同步' }))
  expect(retry).toHaveBeenCalledOnce()
})
