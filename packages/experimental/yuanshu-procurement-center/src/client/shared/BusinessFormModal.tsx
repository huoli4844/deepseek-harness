/** 工作台共享弹窗：只编排表单内容，外观与交互由原生 Modal 提供，不参与数据读写。 */
import type { ComponentProps } from 'react'
import { Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './business-form-modal.module.css'

/** 业务页面与对话统一沿用 Harness 原生弹窗。 */
export function WorkbenchModal({
  className, contentClassName, ...props
}: ComponentProps<typeof Modal>) {
  return <Modal {...props}
    className={[css.modal, className].filter(Boolean).join(' ')}
    contentClassName={[css.content, contentClassName].filter(Boolean).join(' ')} />
}

/** 对话业务表单沿用同一套弹窗外观与平台交互。 */
export const BusinessFormModal = WorkbenchModal
