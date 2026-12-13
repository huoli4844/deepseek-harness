/** AI 入口坐标规则；只约束可见边界，不访问浏览器、存储或业务数据。 */
export interface LauncherPosition {
  readonly x: number
  readonly y: number
}
/** 窗口缩小后仍保留整个按钮在可见区域。 */
export function fitLauncher(point: LauncherPosition, width: number, height: number,
  buttonWidth: number, buttonHeight: number): LauncherPosition {
  return { x: Math.max(0, Math.min(point.x, width - buttonWidth)),
    y: Math.max(0, Math.min(point.y, height - buttonHeight)) }
}
