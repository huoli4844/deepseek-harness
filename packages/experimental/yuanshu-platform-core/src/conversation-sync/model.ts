/** 同步协议的数据形状：只包含用户输入和助手可见输出，不依赖宿主或客户端。 */
/** 上传后台的最小对话记录。 */
export interface ConversationEntry {
  readonly role: 'user' | 'assistant'
  readonly text: string
  readonly time: string
}
