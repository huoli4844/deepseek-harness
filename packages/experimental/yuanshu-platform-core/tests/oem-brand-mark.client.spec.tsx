// @vitest-environment jsdom
/** 平台图标展示测试：云端图标失败时保留随包元枢标志，不回退到旧品牌。 */
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import platformLogo from '../src/client/assets/yuanshu-logo.svg'
import { OemBrandMark } from '../src/client/app/OemBrand.tsx'

afterEach(cleanup)
it('侧栏与首页共用 OEM 图标，加载失败后切换为本地平台标志', () => {
  const { container } = render(<OemBrandMark size={34} />)
  const icon = container.querySelector('img')
  expect(icon?.getAttribute('src')).toBe('/yuanshu-workbench/oem-configs/icon')
  expect(icon?.getAttribute('width')).toBe('34')
  if (!icon) throw new Error('平台图标没有渲染')
  fireEvent.error(icon)
  expect(icon.getAttribute('src')).toBe(platformLogo)
  expect(icon.getAttribute('alt')).toBe('')
})
