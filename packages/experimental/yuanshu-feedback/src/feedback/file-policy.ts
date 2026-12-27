/** 问题反馈附件类型规则：允许截图、视频和日志文本文件。 */
const LOG_FILE_EXTENSION = /\.(?:log|jsonl|ndjson|txt)$/iu

/**
 * 判断文件的媒体类型与名称是否可作为问题反馈附件。
 * @param name - 文件名。
 * @param type - 浏览器提供的媒体类型。
 * @returns 允许上传时为 true。
 */
export function isFeedbackFileType(name: string, type: string): boolean {
  return type.startsWith('image/') || type.startsWith('video/') || type.startsWith('text/')
    || LOG_FILE_EXTENSION.test(name)
}
