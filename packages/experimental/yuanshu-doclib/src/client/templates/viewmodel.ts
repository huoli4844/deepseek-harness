/** 体系文件知识库识别和生成提示语；纯计算，不请求网络或调用模型。 */
import type { DoclibCollection, DoclibDocument } from '../model.ts'
import type { TemplateProject } from './model.ts'

/** 优先按正式知识库名称识别体系文件，不绑定固定集合 ID。 */
export function preferredTemplateCollection(collections: readonly DoclibCollection[]): string {
  return collections.find(item => /体系文件/u.test(item.name))?.id
    ?? collections.find(item => /体系|制度文件|受控文件/u.test(item.name))?.id ?? ''
}

/** 原文件名用于附件和预览，不用项目名称覆盖原文件名。 */
export function templateFileName(document: DoclibDocument): string {
  return document.originalName || document.title || document.id
}

/** 保留项目身份和模板来源，提示语供员工编辑后主动发送。 */
export function projectTemplatePrompt(project: TemplateProject, document: DoclibDocument, collectionName: string): string {
  const title = templateFileName(document).replace(/\.[a-zA-Z0-9]{1,10}$/u, '')
  return `根据本文件为模板文件，基于本项目实际情况、执行情况和阶段成果为依据，重新编写本项目《${title}》文件。\n\n`
    + `项目：${project.name}（${project.code}）\n当前阶段：${project.stage}\n`
    + `模板来源：${collectionName}${document.directoryPath ? ` / ${document.directoryPath}` : ''}\n`
    + '请先核实本项目的实际资料，保留模板的结构和必要栏目；缺少依据的内容先向我核实，不编造执行记录或成果。'
    + '需要确认内容、选择输出路径或上传文件时，通过 A2UI 界面由我确认。'
}

/** 一个目录及直属文件。空路径对应知识库根目录。 */
export interface TemplateFolder {
  readonly folders: Map<string, TemplateFolder>
  readonly files: DoclibDocument[]
}

/** 按后台目录路径构建完整层级，保留没有目录的根级文件。 */
export function templateTree(documents: readonly DoclibDocument[]): TemplateFolder {
  const root: TemplateFolder = { folders: new Map(), files: [] }
  for (const file of documents) {
    let folder = root
    for (const name of file.directoryPath.split('/').filter(Boolean)) {
      const child = folder.folders.get(name) ?? { folders: new Map(), files: [] }
      folder.folders.set(name, child)
      folder = child
    }
    folder.files.push(file)
  }
  return root
}
