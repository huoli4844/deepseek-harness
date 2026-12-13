/** 个人配置对外入口：工作台只需接入同步容器与设置展示，后台访问留在数据层。 */
export { usePersonalConfig } from './use-personal-config.ts'
export { PersonalConfigPanel } from './PersonalConfigPanel.tsx'
export type { PersonalConfiguration, ConfigurationStatus } from './model.ts'
