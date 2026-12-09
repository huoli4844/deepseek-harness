/** 公司体系文件树的递归展示；原生目录展开控件无需额外状态或网络请求。 */
import { FileBadge, FolderBadge } from '../components/FileBadge.tsx'
import { kindByName, mimeKind } from '../viewmodel.ts'
import type { DoclibDocument } from '../model.ts'
import { templateFileName, type TemplateFolder } from './viewmodel.ts'
import css from './templates.module.css'

/** 按目录显示直属文件，搜索时展开匹配文件的路径。 */
export function TemplateTree({ folder, expandAll, selectedId, busy, onSelect }: {
  readonly folder: TemplateFolder
  readonly expandAll: boolean
  readonly selectedId: string | undefined
  readonly busy: boolean
  readonly onSelect: (document: DoclibDocument) => void
}) {
  return <ul className={css.tree}>
    {[...folder.folders].sort(([a], [b]) => a.localeCompare(b, 'zh-CN')).map(([name, child]) =>
      <li key={name}>
        <details open={expandAll || undefined}>
          <summary title={name}><span className={css.folderLabel}>
            <FolderBadge /><span className={css.fileName}>{name}</span>
          </span></summary>
          <TemplateTree folder={child} expandAll={expandAll} selectedId={selectedId} busy={busy} onSelect={onSelect} />
        </details>
      </li>)}
    {folder.files.map(file => <li key={file.id}>
      <button type="button" className={css.file} title={templateFileName(file)}
        aria-pressed={selectedId === file.id} disabled={busy} onClick={() => { onSelect(file) }}>
        <FileBadge kind={kindByName(templateFileName(file)) === 'other' ? mimeKind(file.mimeType) : kindByName(templateFileName(file))} />
        <span className={css.fileName}>{templateFileName(file)}</span>
      </button>
    </li>)}
  </ul>
}
