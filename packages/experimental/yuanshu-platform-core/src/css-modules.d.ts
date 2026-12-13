declare module '*.module.css' {
  const classes: Readonly<Record<string, string>>
  export default classes
}

/** 随包品牌资源由客户端构建器提供 URL。 */
declare module '*.svg' {
  const url: string
  export default url
}
