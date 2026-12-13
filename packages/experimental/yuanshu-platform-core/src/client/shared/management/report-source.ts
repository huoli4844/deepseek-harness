/** 管理汇报文件导出边界；仅下载用户确认的文本，不上传、不操作业务数据。 */
/** 下载编辑后的汇报，不覆盖任何已有文件。 */
export function downloadManagementReport(content: string, filename: string): void {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/markdown;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url; link.download = filename; link.click()
  setTimeout(() => { URL.revokeObjectURL(url) }, 1000)
}
