/** 语言政策范围验证：只豁免元枢包，避免通过同名文件或相邻前缀扩大范围。 */
import { expect, it } from 'vitest'
import { isChineseOnlyYuanshuPackage } from './ui-language-policy.ts'

it.each([
  'packages/experimental/yuanshu-platform-core',
  'packages/experimental/yuanshu-doclib/src/client/Form.tsx',
  'packages\\experimental\\yuanshu-future\\locale\\zh.json',
])('元枢包采用中文单语言规则：%s', (path) => {
  expect(isChineseOnlyYuanshuPackage(path)).toBe(true)
})
it.each([
  'packages/client/yuanshu-example/src/View.tsx',
  'packages/experimental/yuanshu/src/View.tsx',
  'packages/experimental/other/yuanshu-example.ts',
  'apps/desktop/src/main.ts',
])('Harness 和非元枢包继续执行国际化：%s', (path) => {
  expect(isChineseOnlyYuanshuPackage(path)).toBe(false)
})
