/** Host half of the decoration bundle; the Client module owns the rendering. */
export function apply(ctx) {
  // 新插件默认通过 ctx.logger 输出日志，由宿主统一写入本地日志文件；不要使用 console。
  ctx.logger.debug('decoration plugin applied')
}
