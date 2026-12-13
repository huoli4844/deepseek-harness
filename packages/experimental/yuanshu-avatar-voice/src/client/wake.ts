/** 只有本机工作台可使用宿主本地识别，远程访问时不发送待机音频。 */
export function localWorkspace(url: URL): boolean {
  if (url.protocol === 'dsh-app:') return url.hostname === 'app'
  return ['http:', 'https:'].includes(url.protocol) && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
}

/** 只接受独立唤醒短句和常见同音转写，谈话中提及产品名不触发。 */
export function isWakePhrase(text: string, configured = '你好，元枢'): boolean {
  const phrase = text.normalize('NFKC').replace(/[\s，,。.!！?？、]/gu, '')
  if (configured !== '你好，元枢') return !!phrase && phrase === configured
  return /^你好[元原圆袁][枢樞书書舒叔梳输]$/u.test(phrase)
}
