/** 登录页 OEM 公开配置：轮播规范化和系统图标地址解析。 */
import { expect, it } from 'vitest'
import { FALLBACK_SLIDES, normalizeSlides, resolveSystemIcon } from '../src/api/oem-config.ts'

it('轮播按 slide_index 排序并过滤无效项，空配置回退本地文案', () => {
  const slides = normalizeSlides([
    { slide_index: 2, tag: 'B', title: '二', description: 'd2' },
    { slide_index: 1, tag: 'A', title: '一', description: 'd1' },
  ])
  expect(slides.map(s => s.slide_index)).toEqual([1, 2])
  expect(normalizeSlides(undefined)).toBe(FALLBACK_SLIDES)
  expect(normalizeSlides([])).toBe(FALLBACK_SLIDES)
})

it('系统图标 file 引用与相对路径走公开图标接口，外链图片原样使用', () => {
  expect(resolveSystemIcon('', '', 'https://api.example')).toBe('')
  expect(resolveSystemIcon('file:20216', 'shaoshi', 'https://api.example'))
    .toBe('https://api.example/api/v1/oem-configs/public/icon?tenant_code=shaoshi')
  expect(resolveSystemIcon('/uploads/logo.png', '', 'https://api.example'))
    .toBe('https://api.example/api/v1/oem-configs/public/icon')
  expect(resolveSystemIcon('https://cdn.example/logo.png', 'shaoshi', 'https://api.example'))
    .toBe('https://cdn.example/logo.png')
})
