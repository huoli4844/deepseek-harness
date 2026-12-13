/** 主动提醒只保留去重信息，不在本机偏好里保存标题或备注。 */
export interface History {
  since: number
  seen: string[]
}
