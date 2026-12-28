/** 工作台页面切换前的编辑保护。 */

/** 有可见弹窗或编辑表单时保守停止，避免丢弃员工输入。 */
export function navigationBlocked(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], [data-unsaved-changes="true"], [data-workbench-content] form:has(textarea)'))
    .some(element => element.getClientRects().length > 0)
}
