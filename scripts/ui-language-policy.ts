/** 界面语言检查范围：元枢业务插件只维护中文，不改变 Harness 原生和其他插件的国际化要求。 */

/**
 * 判断仓库相对路径是否属于元枢插件；支持原生路径分隔符，不豁免其他目录中的同名文件。
 * @param file 仓库相对的文件或目录路径。
 * @returns 元枢插件范围内为 true。
 */
export function isChineseOnlyYuanshuPackage(file: string): boolean {
  return /^packages\/experimental\/yuanshu-[^/]+(?:\/|$)/u.test(file.replaceAll('\\', '/'))
}
