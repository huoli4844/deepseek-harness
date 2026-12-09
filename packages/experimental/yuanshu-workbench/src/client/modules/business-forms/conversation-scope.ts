/** 判断对话是否由航宇问答持有；只消费会话来源计数，不依赖React、网络或界面状态。 */

/** 航宇会话不挂接企业表单轮询；来源释放后恢复普通企业会话的行为。 */
export function hasHangyuConversation(sources: Readonly<Record<string, number | undefined>> | undefined): boolean {
  return (sources?.yuanshuHangyu ?? 0) > 0
}
