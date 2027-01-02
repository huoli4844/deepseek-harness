/** 定义工作台私有的会话、消息、通讯录与终端快照，字段逐一对应后台 IM 契约，按成员期隔离。 */

/** 会话类型：direct 私聊，group 自建群，department 部门群。 */
export type ConversationKind = 'direct' | 'group' | 'department'

/** 附件消息的业务类别，与后台 IMMessage.category 枚举一致。 */
export type MessageCategory = 'image' | 'graph' | 'document' | 'audio' | 'video' | 'archive' | 'other'

/** 左栏页签：chats 会话列表，contacts 联系人通讯录。 */
export type Pane = 'chats' | 'contacts'

/** 会话操作动作，与后台 actions 契约枚举一致。 */
export type ConversationAction = 'add_member' | 'remove_member' | 'quit' | 'dissolve' | 'name'
  | 'notice' | 'transfer' | 'takeover' | 'admin' | 'pin' | 'mute'

/** 我的会话快照；字段与后台 IMConversation 契约一致。 */
export interface Room {
  readonly id: string
  readonly kind: ConversationKind
  readonly name: string
  readonly avatar: string
  readonly notice: string
  readonly owner_id: number
  readonly admin: boolean
  readonly membership_id: string
  readonly latest_seq: number
  readonly first_seq: number
  readonly read_seq: number
  readonly revision: number
  readonly pinned: boolean
  readonly muted: boolean
  readonly count: number
  readonly mentioned: boolean
  readonly unread: number
  readonly preview: string
  readonly updated_at: string
}

/** 面板展示的消息字段；category、附件三字段与引用两字段按契约可缺省。 */
export interface Line {
  readonly message_id: string
  readonly conversation_id: string
  readonly seq: number
  readonly sender_id: number
  readonly sender_name: string
  readonly sender_avatar: string
  readonly created_at: string
  readonly content: string
  readonly recalled: boolean
  readonly category?: MessageCategory | undefined
  readonly file_name?: string | undefined
  readonly file_size?: number | undefined
  /** 附件 MIME 类型，用于在类别缺失或归类不准时识别图片与视频。 */
  readonly media_type?: string | undefined
  /** 被引用消息的标识与内容摘要，服务端随消息一并返回。 */
  readonly reply_to_message_id?: string | undefined
  readonly reply_content?: string | undefined
}

/** 会话文件条目；字段与后台 IMFile 契约一致，来自文件页签查询。 */
export interface ChatFile {
  readonly message_id: string
  readonly conversation_id: string
  readonly seq: number
  readonly sender_id: number
  readonly sender_name: string
  readonly sender_avatar: string
  readonly created_at: string
  readonly content: string
  readonly recalled: boolean
  readonly category: MessageCategory
  readonly file_name: string
  readonly file_size: number
  readonly media_type: string
}

/** 已拉取范围与服务端确认的版本必须一起更新。 */
export interface WindowState {
  readonly membership: string
  /** 服务端时间与本机时间之差，单位毫秒，仅用于本次在线撤回计时。 */
  readonly clockOffset?: number
  readonly version: number
  readonly next: number
  readonly items: readonly Line[]
}

/** 聊天通讯录中的员工，字段与后台 IMPerson 契约一致。 */
export interface Person {
  readonly id: number
  readonly name: string
  readonly avatar: string
  readonly department: string
  readonly position: string
  readonly admin: boolean
}

/** 租户聊天开关与本人身份；admin 表示可执行管理员操作。 */
export interface ChatSettings {
  readonly enabled: boolean
  readonly admin: boolean
  readonly user_id: number
}

/** 一次性推送握手票据；票据即连接凭据，复用会被上游拒绝。 */
export interface PushTicket {
  readonly ticket: string
  readonly session_id: string
}

/** 本地在其他端的活跃聊天终端；client_type 与后台枚举一致。 */
export interface ChatSession {
  readonly session_id: string
  readonly client_type: 'pc' | 'android' | 'ios' | 'harmony' | 'h5' | 'dsh'
  readonly last_seen: string
}

/** 会话操作请求体；只携带所选动作需要的字段（改名/公告用 value，单目标用 user_id，邀请用 members）。 */
export interface ActionInput {
  readonly action: ConversationAction
  readonly enabled?: boolean
  readonly user_id?: number
  readonly members?: readonly number[]
  readonly value?: string
}

/** 终端类型的中文含义，用于多端提示展示。 */
export const SESSION_LABELS: Readonly<Record<ChatSession['client_type'], string>> = {
  pc: 'PC 端', android: '安卓端', ios: 'iOS 端', harmony: '鸿蒙端', h5: '网页端', dsh: 'DSH 工作台',
}

/** 本地登记库中的一条聊天文件记录；库中只存绝对路径引用，文件本体保存在聊天文件夹。 */
export interface SavedFileEntry {
  readonly message_id: string
  readonly room_id: string
  readonly file_name: string
  readonly path: string
  readonly saved_at: number
}
