/** 语音只提供设备采集与播报，识别、会话和界面由调用它的插件决定。 */
export const name = 'yuanshu-voice-runtime'
/** 客户端服务随插件注册，宿主不注册工具和路由。 */
export function apply(): void {}
