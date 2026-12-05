/** 工作台内桌宠偏好：仅保存形象、位置与显示状态。 */
import { useState } from 'react'

export type PetCharacter = 'cat' | 'fox' | 'robot'
export type PetPosition = 'left' | 'right'
export interface PetCoordinates { readonly x: number; readonly y: number }
export interface DesktopPetPreferences {
  readonly enabled: boolean
  readonly character: PetCharacter
  readonly position: PetPosition
  readonly coordinates?: PetCoordinates
}

const storageKey = 'yuanshu-workbench-desktop-pet'
const defaults: DesktopPetPreferences = { enabled: false, character: 'cat', position: 'right' }

/** 读取本机偏好；旧值或受限存储回退到关闭状态。 */
export function readDesktopPetPreferences(): DesktopPetPreferences {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    if (typeof raw !== 'object' || raw === null) return defaults
    const character: unknown = Reflect.get(raw, 'character')
    const position: unknown = Reflect.get(raw, 'position')
    const coordinates: unknown = Reflect.get(raw, 'coordinates')
    const x: unknown = typeof coordinates === 'object' && coordinates !== null ? Reflect.get(coordinates, 'x') : undefined
    const y: unknown = typeof coordinates === 'object' && coordinates !== null ? Reflect.get(coordinates, 'y') : undefined
    return { enabled: Reflect.get(raw, 'enabled') === true,
      character: character === 'fox' || character === 'robot' ? character : 'cat',
      position: position === 'left' ? 'left' : 'right',
      ...(typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y)
        && x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { coordinates: { x, y } } : {}) }
  } catch { return defaults }
}

/** 保存外观选择，并立即通知当前工作台。 */
export function useDesktopPetPreferences() {
  const [preferences, setPreferences] = useState(readDesktopPetPreferences)
  const update = (next: DesktopPetPreferences) => {
    setPreferences(next)
    try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* 存储不可用时仍即时生效。 */ }
  }
  return { preferences, update }
}
