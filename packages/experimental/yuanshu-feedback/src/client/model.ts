/** 反馈领域模型：定义附件回执与输入约束；不依赖网络和界面。 */
import { isFeedbackFileType } from '../feedback/file-policy.ts'

/** 服务端上传后的附件。 */
export interface FeedbackAttachment {
  readonly file_id: number
  readonly name: string
  readonly mime_type: string
  readonly size: number
  readonly url: string
}

/** 前端可选择的文件类型。 */
export function isFeedbackFile(file: File): boolean {
  return isFeedbackFileType(file.name, file.type)
}
