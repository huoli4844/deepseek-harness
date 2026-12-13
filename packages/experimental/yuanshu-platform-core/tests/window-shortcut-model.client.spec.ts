/** 客户端工作台模式快捷键录制规则的跨平台测试。 */
import { expect, it } from 'vitest'
import { displayWindowShortcut, shortcutFromKey } from '../src/client/app/window-shortcut-model.ts'

it('按当前系统生成系统键与 Alt 的组合', () => {
  expect(shortcutFromKey({ code: 'Digit2', metaKey: true, ctrlKey: false, altKey: true, shiftKey: false }, 'macos'))
    .toBe('Command+Alt+2')
  expect(shortcutFromKey({ code: 'KeyP', metaKey: false, ctrlKey: true, altKey: true, shiftKey: true }, 'windows'))
    .toBe('Control+Alt+Shift+P')
  expect(displayWindowShortcut('Command+Alt+Shift+P', 'macos')).toBe('⌘⌥⇧P')
  expect(displayWindowShortcut('Control+Alt+3', 'windows')).toBe('Ctrl+Alt+3')
})

it('拒绝单键、异平台系统键和不在白名单内的按键', () => {
  expect(shortcutFromKey({ code: 'KeyP', metaKey: false, ctrlKey: false, altKey: true, shiftKey: false }, 'macos'))
    .toBeNull()
  expect(shortcutFromKey({ code: 'KeyP', metaKey: true, ctrlKey: false, altKey: true, shiftKey: false }, 'windows'))
    .toBeNull()
  expect(shortcutFromKey({ code: 'Delete', metaKey: false, ctrlKey: true, altKey: true, shiftKey: false }, 'windows'))
    .toBeNull()
})
