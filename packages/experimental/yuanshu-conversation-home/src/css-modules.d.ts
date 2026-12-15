/** 插件私有 CSS Module 类型；不暴露全局样式。 */
declare module '*.module.css' { const classes: Record<string, string>; export default classes }
