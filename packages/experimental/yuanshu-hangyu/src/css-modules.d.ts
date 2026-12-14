/** 航宇宿主与iframe共用的局部主题令牌，无JavaScript导出。 */
declare module '*brain-dispatch-tokens.css' {}

declare module '*.module.css' {
  const styles: Record<string, string>
  export default styles
}
