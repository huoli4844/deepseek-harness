/** 桌宠设置：外观与位置即时生效；对话沿用工作台现有会话。 */
import { useState } from 'react'
import { PetPortrait } from './DesktopPet.tsx'
import type { DesktopPetPreferences, PetCharacter, PetPosition } from './desktop-pet.ts'
import css from './DesktopPetSettings.module.css'
import { switchWindowMode, useWindowMode, type WindowMode } from './desktop-window-mode.ts'
import { WindowModeShortcuts } from './WindowModeShortcuts.tsx'

const characters: readonly { readonly id: PetCharacter; readonly label: string }[] = [
  { id: 'cat', label: '小猫' }, { id: 'fox', label: '小狐' }, { id: 'robot', label: '小机器人' },
]

/** 纯设置面板，由工作台容器持久化偏好。 */
export function DesktopPetSettings({ value, onChange }: {
  readonly value: DesktopPetPreferences
  readonly onChange: (value: DesktopPetPreferences) => void
}) {
  const windowMode = useWindowMode()
  const [modeError, setModeError] = useState('')
  const chooseMode = (mode: WindowMode) => {
    void switchWindowMode(mode).catch((error: unknown) => {
      setModeError(error instanceof Error ? error.message : '窗口切换失败')
    })
  }
  const setPosition = (position: PetPosition) => {
    const { coordinates: _coordinates, ...rest } = value
    onChange({ ...rest, position })
  }
  return <section className={css.section} aria-label="桌面宠物">
    <div className={css.positions} role="group" aria-label="工作台模式">
      <span>工作台模式</span>
      {windowMode.available ? ([['workbench', '完整工作台'], ['chat', '极简对话'], ['pet', '桌面宠物']] as const)
        .map(([mode, label]) => <button key={mode} type="button" aria-pressed={windowMode.mode === mode}
          onClick={() => { chooseMode(mode) }}>{label}</button>) : <span>仅桌面应用支持独立窗口</span>}
    </div>
    {modeError && <p role="alert">{modeError}</p>}
    {windowMode.available && <WindowModeShortcuts />}
    <div className={css.heading}><h3>桌面宠物</h3><label className={css.toggle}>
      <input type="checkbox" checked={value.enabled} onChange={(event) => { onChange({ ...value, enabled: event.currentTarget.checked }) }} />
      <span>在工作台中显示</span>
    </label></div>
    <p>形象可在工作台内拖动。鼠标移入后显示快捷操作，有临期待办时会提醒。</p>
    <div className={css.characters} role="group" aria-label="选择卡通形象">
      {characters.map(item => <button type="button" key={item.id} className={css.character}
        data-character={item.id} aria-pressed={value.character === item.id}
        onClick={() => { onChange({ ...value, character: item.id }) }}>
        <PetPortrait character={item.id} /><span>{item.label}</span>
      </button>)}
    </div>
    <div className={css.positions} role="group" aria-label="宠物位置">
      <span>显示位置</span>
      <button type="button" aria-pressed={value.position === 'left'} onClick={() => { setPosition('left') }}>左下角</button>
      <button type="button" aria-pressed={value.position === 'right'} onClick={() => { setPosition('right') }}>右下角</button>
    </div>
  </section>
}
