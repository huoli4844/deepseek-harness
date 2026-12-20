/** 数字人语音状态、唤醒与错误提示的中英文文案：只保存界面文案，不访问网络或组件。 */
import type { LocaleText } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 数字人语音插件文案命名空间。 */
export const AVATAR_VOICE_NAMESPACE = 'yuanshu.avatarVoice'

/** 数字人语音的英文文案。 */
export const en = {
  'status.waiting': 'Waiting for wake word · Say “{phrase}”',
  'status.listening': 'Listening',
  'status.recognizing': 'Recognizing',
  'status.thinking': 'Thinking',
  'status.answering': 'Answering',
  'status.preparingListen': 'Preparing to listen',
  'status.preparing': 'Preparing',
  'status.openingMicrophone': 'Opening microphone',
  'status.timeout': 'Voice timed out. Click to retry.',
  'status.playbackFailed': 'Voice playback failed. Click to retry.',
  'status.seeTextChat': 'View the response in the text chat.',
  'status.emptyReply': 'No speakable reply was received.',
  'status.conversationFailed': 'Voice conversation failed. Click to retry.',
  'status.microphoneDisconnected': 'Microphone disconnected',
  'status.microphoneCheck': 'Check the microphone and voice settings.',
  'error.speechUnavailable': 'Install or enable a Chinese system voice.',
  'error.speechFailed': 'Unable to speak. Check the Chinese system voice.',
  'error.targetChanged': 'The conversation changed. Click the digital human again.',
  'error.sessionRunning': 'The current conversation is still answering. Try again later.',
  'error.workspace': 'Check the workspace in Settings > Digital human.',
  'error.unauthorized': 'Sign in to the workbench again.',
  'error.forbidden': 'Check the current account and tenant permissions.',
  'error.identity': 'Employee verification failed. Try again.',
  'error.bind': 'Failed to bind the voice session. Try again.',
  'error.create': 'Failed to create the voice session. Try again.',
  'error.wakeLocalOnly': 'Turn on wake in the local workbench.',
  'error.speechSettings': 'Check the system speech settings.',
  'error.localRecognition': 'Local recognition failed. Wake is turned off.',
  'error.noConversation': 'Open a conversation in the workspace first.',
  'error.recognitionUnavailable': 'Speech recognition is unavailable.',
  'error.configureRecognition': 'Configure a recognition service in Voice Input first.',
  'error.prepareLocalModel': 'Download and prepare the local model in Voice Input first.',
  'error.wakeNotReady': 'Local wake is not ready yet. Check the Voice Input settings.',
  'error.wakeUnavailable': 'Local wake is unavailable.',
} as const

/** 数字人语音对应的中文原文，键集合与英文完全一致。 */
export const zh: Record<keyof typeof en, string> = {
  'status.waiting': '待唤醒 · 说“{phrase}”',
  'status.listening': '聆听中',
  'status.recognizing': '识别中',
  'status.thinking': '思考中',
  'status.answering': '正在回答',
  'status.preparingListen': '准备聆听',
  'status.preparing': '准备中',
  'status.openingMicrophone': '正在开启麦克风',
  'status.timeout': '语音超时，点击重试',
  'status.playbackFailed': '语音播报失败，点击重试',
  'status.seeTextChat': '请在文字问答中查看内容',
  'status.emptyReply': '未收到可播报的回答',
  'status.conversationFailed': '语音对话失败，点击重试',
  'status.microphoneDisconnected': '麦克风已断开',
  'status.microphoneCheck': '请检查麦克风和语音设置',
  'error.speechUnavailable': '请安装或启用系统中文语音',
  'error.speechFailed': '无法播报，请检查系统中文语音',
  'error.targetChanged': '对话已切换，请重新点击数字人',
  'error.sessionRunning': '当前对话正在回答，请稍后再试',
  'error.workspace': '请在设置的「数字人」中检查工作区',
  'error.unauthorized': '请重新登录工作台',
  'error.forbidden': '请确认当前账号和租户权限',
  'error.identity': '员工身份验证失败，请重试',
  'error.bind': '语音会话绑定失败，请重试',
  'error.create': '语音会话创建失败，请重试',
  'error.wakeLocalOnly': '请在本机工作台开启唤醒',
  'error.speechSettings': '请检查系统语音播报设置',
  'error.localRecognition': '本地识别失败，唤醒已关闭',
  'error.noConversation': '请先在工作区打开一个对话',
  'error.recognitionUnavailable': '识别服务不可用',
  'error.configureRecognition': '请先在语音输入中配置识别服务',
  'error.prepareLocalModel': '请先在「语音输入」下载并准备本地模型',
  'error.wakeNotReady': '本地唤醒服务尚未就绪，请检查语音输入设置',
  'error.wakeUnavailable': '本地唤醒不可用',
}

/** 数字人语音文案 key。 */
export type AvatarVoiceLocaleKey = keyof typeof en

const zhEntries = new Map<string, string>(Object.entries(zh))

/**
 * 缺省中文翻译函数：未挂载 locale 作用域的测试仍输出既有中文。
 * @param key - 文案键。
 * @param params - 模板参数。
 * @returns 替换占位符后的中文文本。
 */
export const defaultZhText: LocaleText = (key, params) => {
  const template = zhEntries.get(key) ?? key
  if (params === undefined) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match)
}
