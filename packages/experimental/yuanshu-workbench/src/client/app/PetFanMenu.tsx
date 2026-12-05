/** 两种桌宠外形共用的悬停快捷操作。 */
import minimalIcon from '../assets/desktop-pet-icons/panel-right.svg'
import petIcon from '../assets/desktop-pet-icons/bot.svg'
import exitIcon from '../assets/desktop-pet-icons/log-out.svg'
import tasksIcon from '../assets/desktop-pet-icons/list-todo.svg'
import { IconMicrophoneOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './desktop-window-mode.module.css'

/** 使用本地图标的蒙版，颜色跟随工作台主题。 */
function PetActionIcon({ src }: { readonly src: string }) {
  return <span className={css.petFanIcon} style={{ maskImage: `url("${src}")` }} aria-hidden="true" />
}

/** 弧形菜单只派发用户明确点击的动作。 */
export function PetFanMenu({ openCount, currentMode, onMode, onTasks, onVoice }: {
  readonly openCount?: number | undefined
  readonly currentMode: 'workbench' | 'pet'
  readonly onMode: (mode: 'workbench' | 'chat' | 'pet') => void
  readonly onTasks: () => void
  readonly onVoice: (action: 'dialogue' | 'dictation') => void
}) {
  return <div className={css.petFan} role="group" aria-label="桌宠快捷操作">
    <div role="group" aria-label="窗口模式">
      <button type="button" className={css.petFanMinimal} data-tooltip="切换极简模式" aria-label="切换极简模式"
        onClick={() => { onMode('chat') }}><PetActionIcon src={minimalIcon} /></button>
      <button type="button" className={css.petFanPet} data-tooltip="切换桌宠模式" aria-label="切换桌宠模式"
        aria-current={currentMode === 'pet' ? 'true' : undefined}
        onClick={() => { onMode('pet') }}><PetActionIcon src={petIcon} /></button>
      <button type="button" className={css.petFanExit} data-tooltip="退出桌宠" aria-label="退出桌宠"
        onClick={() => { onMode('workbench') }}><PetActionIcon src={exitIcon} /></button>
    </div>
    <button type="button" className={css.petFanTasks} data-tooltip="打开我的任务"
      aria-label={`未完成待办 ${openCount ?? '未知'}，打开我的任务`}
      onClick={onTasks}><PetActionIcon src={tasksIcon} /><span>{openCount ?? '—'}</span></button>
    <div role="group" aria-label="语音操作">
      <button type="button" className={css.petFanDictation} data-tooltip="直接听写" aria-label="直接听写"
        onClick={() => { onVoice('dictation') }}><IconMicrophoneOutlineRegular size={18} /></button>
      <button type="button" className={css.petFanDialogue} data-tooltip="语音对话" aria-label="语音对话"
        onClick={() => { onVoice('dialogue') }}><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path fill="currentColor" d="M6.6 10.8c1.4 2.8 3.8 5.2 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1C10.6 21 3 13.4 3 4c0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.4 0 .8-.2 1l-2.3 2.2z" />
        </svg></button>
    </div>
  </div>
}
