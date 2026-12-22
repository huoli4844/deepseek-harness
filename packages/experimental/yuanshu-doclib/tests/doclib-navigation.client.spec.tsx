// @vitest-environment jsdom
/** 核对资料中心隐藏的分类入口不可见，保留的分类仍可访问。 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DoclibRail } from '../src/client/components/DoclibRail.tsx'
import { t } from './support.client.ts'

afterEach(cleanup)

it('保留网盘与项目分类，并隐藏公司制度文件和本体数据菜单', () => {
  render(<DoclibRail
    active="drive-personal" t={t} collections={[]} collectionId="" collectionsLoading={false}
    collectionsError={false} directories={[]} directory="" collapsedDirectories={new Set()} indexLoading={false}
    onSelectTab={vi.fn()} onSelectCollection={vi.fn()} onSelectDirectory={vi.fn()}
    onToggleDirectory={vi.fn()} onOpenStorage={vi.fn()}
  />)
  expect(screen.getByRole('button', { name: '个人网盘' })).toBeDefined()
  expect(screen.getByRole('button', { name: '公共网盘' })).toBeDefined()
  expect(screen.getByRole('button', { name: '项目文件夹' })).toBeDefined()
  expect(screen.queryByRole('button', { name: '公司制度文件' })).toBeNull()
  expect(screen.queryByRole('button', { name: '本体数据' })).toBeNull()
})
