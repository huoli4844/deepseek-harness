/** 定义工作台私有的会话和消息快照，按成员期隔离，不依赖助手会话。 */
export interface Room {
  readonly id: string
  readonly membership_id: string
  readonly name: string
  readonly unread: number
  readonly preview: string
  readonly revision: number
  readonly read_seq: number
  readonly first_seq: number
}
/** 仅保留面板需要展示的消息字段。 */
export interface Line {
  readonly message_id: string
  readonly seq: number
  readonly recalled: boolean
  readonly content: string
  readonly sender_name: string
  readonly created_at: string
  readonly file_name?: string | undefined
}
/** 已拉取范围与服务端确认的版本必须一起更新。 */
export interface WindowState {
  readonly membership: string
  readonly version: number
  readonly next: number
  readonly items: readonly Line[]
}
