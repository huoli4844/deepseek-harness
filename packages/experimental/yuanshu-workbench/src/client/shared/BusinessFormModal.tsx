/** 工作台共享弹窗。复用平台交互与当前界面外观，不参与数据读写。 */
import { useContext, type ComponentProps } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { WorkbenchAppearanceContext } from '../app/workbench-appearance.ts'
import css from './business-form-modal.module.css'

/** 将当前工作台外观应用到独立挂载的弹窗，原生对话沿用宿主设置。 */
export function WorkbenchModal({
  className, contentClassName, ...props
}: ComponentProps<typeof Modal>) {
  const appearance = useContext(WorkbenchAppearanceContext)
  return <Modal {...props}
    className={[css.modal, appearance && css.workbench, appearance, className].filter(Boolean).join(' ')}
    contentClassName={[css.content, contentClassName].filter(Boolean).join(' ')} />
}

/** 对话业务表单沿用同一套弹窗外观与平台交互。 */
export const BusinessFormModal = WorkbenchModal
