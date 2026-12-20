/** 登录页语言解析与文案字典：Host 偏好优先，缺失时按浏览器语言，最后保留中文。 */
import { expect, it, vi } from 'vitest'
import { en } from '../src/i18n/en.ts'
import { changeLoginLocale, formatMessage, loginLocale, setLoginLocale, t } from '../src/i18n/index.ts'
import { resolveLoginLocale } from '../src/i18n/resolve.ts'
import { zh } from '../src/i18n/zh.ts'

it('Host 设置偏好优先于浏览器语言', () => {
  expect(resolveLoginLocale('en', ['zh-CN'])).toBe('en')
  expect(resolveLoginLocale('zh-CN', ['en-US'])).toBe('zh')
})

it('偏好缺失或不受支持时回退到浏览器语言，仍无匹配时保留中文', () => {
  expect(resolveLoginLocale(undefined, ['fr-FR', 'en-US'])).toBe('en')
  expect(resolveLoginLocale(null, ['zh-Hans-CN'])).toBe('zh')
  expect(resolveLoginLocale('ja', ['fr-FR'])).toBe('zh')
})

it('英文与中文字典键集合一致且没有空文案', () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(zh).sort())
  for (const value of [...Object.values(en), ...Object.values(zh)]) expect(value.trim()).not.toBe('')
})

it('切换语言后翻译和占位符跟随变化', () => {
  setLoginLocale('zh')
  expect(t('form.submit')).toBe('登录')
  setLoginLocale('en')
  expect(t('form.submit')).toBe('Sign in')
  expect(formatMessage(t('accountOption.label'), { account: 'admin', tenant: 'Acme' })).toBe('admin (Acme)')
})

it('登录页切换语言会写回 Host 设置', async () => {
  setLoginLocale('zh')
  const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, preference: 'en' }), { status: 200 }))
  vi.stubGlobal('fetch', fetchMock)
  try {
    await changeLoginLocale('en')
    expect(loginLocale.value).toBe('en')
    expect(fetchMock).toHaveBeenCalledWith('/login-locale', expect.objectContaining({
      method: 'POST', body: JSON.stringify({ preference: 'en' }),
    }))
  } finally {
    vi.unstubAllGlobals()
    setLoginLocale('zh')
  }
})

it('登录页保存语言失败时恢复原语言', async () => {
  setLoginLocale('en')
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 503 })))
  try {
    await expect(changeLoginLocale('zh')).rejects.toThrow('HTTP 503')
    expect(loginLocale.value).toBe('en')
  } finally {
    vi.unstubAllGlobals()
    setLoginLocale('zh')
  }
})
