/** 会议室列表、预约表单与我的预约的文案，供工作台翻译层聚合。 */

/** 会议室模块英文键集。 */
export const meetingEn = {
  'meeting.title': 'Meeting rooms',
  'meeting.previousPage': 'Previous page',
  'meeting.nextPage': 'Next page',
  'meeting.pageStatus': 'Page {page} of {pages}',
} as const

/** 与英文文案保持一致的中文键集。 */
export const meetingZh: Record<keyof typeof meetingEn, string> = {
  'meeting.title': '会议室',
  'meeting.previousPage': '上一页',
  'meeting.nextPage': '下一页',
  'meeting.pageStatus': '第 {page} 页，共 {pages} 页',
}
