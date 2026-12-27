/** 问题反馈文案：独立维护中文反馈契约；不依赖页面运行时。 */
/** 英文反馈文案。 */
export const feedbackEn = {
  'nav.issueFeedback': 'Feedback',
  'feedback.description': 'Describe the issue',
  'feedback.location': 'Current page',
  'feedback.placeholder': 'Tell us what happened and how to reproduce it',
  'feedback.attachments': 'Screenshots, videos or logs',
  'feedback.fileHint': 'Add images, videos or log files, or paste a screenshot here. Up to 50 MB each and 10 files.',
  'feedback.close': 'Close feedback',
  'feedback.preview': 'Image preview',
  'feedback.closePreview': 'Close image preview',
  'feedback.remove': 'Remove',
  'feedback.submit': 'Submit feedback',
  'feedback.sending': 'Submitting…',
  'feedback.success': 'Feedback submitted',
  'feedback.required': 'Please describe the issue',
  'feedback.invalidFile': 'Select an image, video or log file up to 50 MB',
  'feedback.tooMany': 'You can attach up to 10 files',
  'feedback.failed': 'Submission failed. Your text and attachments have been kept.',
} as const

/** 中文反馈文案。 */
export const feedbackZh: Record<keyof typeof feedbackEn, string> = {
  'nav.issueFeedback': '问题反馈',
  'feedback.description': '问题描述',
  'feedback.location': '当前页面位置',
  'feedback.placeholder': '请描述遇到的问题及复现步骤',
  'feedback.attachments': '截图、视频或日志',
  'feedback.fileHint': '可添加图片、视频或日志文件，或在此粘贴截图。每个文件不超过 50 MB，最多 10 个',
  'feedback.close': '关闭反馈',
  'feedback.preview': '图片预览',
  'feedback.closePreview': '关闭图片预览',
  'feedback.remove': '移除',
  'feedback.submit': '提交反馈',
  'feedback.sending': '提交中…',
  'feedback.success': '反馈已提交',
  'feedback.required': '请填写问题描述',
  'feedback.invalidFile': '请选择不超过 50 MB 的图片、视频或日志文件',
  'feedback.tooMany': '最多添加 10 个附件',
  'feedback.failed': '提交失败，填写的内容和附件已保留。',
}

/** 独立反馈翻译函数；不依赖工作台的文案空间。 */
export type FeedbackT = (key: keyof typeof feedbackZh) => string

/** 默认中文反馈文案。 */
export const feedbackText: FeedbackT = key => feedbackZh[key]
