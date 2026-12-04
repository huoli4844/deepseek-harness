/** 主题和字体设置在重新读取时保持，损坏值回退默认。 */
import { expect, it } from 'vitest'
import { readAppearancePreferences, saveAppearancePreferences } from '../src/client/app/appearance-preferences.ts'

it('点击后的主题与字号可从本机存储恢复', () => {
  let saved = ''
  const storage = { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value } }
  saveAppearancePreferences({ theme: 'dark', textSize: 'large' }, storage)
  expect(readAppearancePreferences(storage)).toEqual({ theme: 'dark', textSize: 'large' })
  saved = '{broken'
  expect(readAppearancePreferences(storage)).toEqual({ theme: 'system', textSize: 'normal' })
})

it.each(['pine', 'sand', 'plum'] as const)('新增的 %s 主题可从本机存储恢复', (theme) => {
  let saved = ''
  const storage = { getItem: () => saved, setItem: (_key: string, value: string) => { saved = value } }
  saveAppearancePreferences({ theme, textSize: 'normal' }, storage)
  expect(readAppearancePreferences(storage).theme).toBe(theme)
})
