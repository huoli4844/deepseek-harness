/** 资料库容器：左侧分类栏 + 右侧内容区的状态编排、右键菜单与文件动作。 */
import { useCallback, useMemo, useRef, useState } from 'react'
import type { FileActions } from '@deepseek-ai/dsh-client-ui-file-actions/types'
import type { FileDragActions } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DoclibDocument, DoclibTab, DoclibT, DocumentSortField } from './model.ts'
import type { MutationOutcome } from './use-doclib.ts'
import type { SessionsService, WorkspaceFilesRemote, WorkspacesService } from './workspace-source.ts'
import { useKnowledgeTab } from './use-doclib.ts'
import { useStorageSettings } from './use-storage.ts'
import { createDoclibHandlers, failureKey } from './doclib-handlers.ts'
import { downloadDocument, downloadWorkspaceEntry } from './file-actions.ts'
import { fetchDocumentDetail, fetchPreviewBlob } from './source.ts'
import { attachFilesToConversation, type AttachOutcome } from './attach-to-conversation.ts'
import type { DraggableFile } from './use-file-row-drag.ts'
import { previewExtension, previewMode } from './preview-viewmodel.ts'
import { remoteMenuItems, type RemoteMenuAction } from './doclib-menus.ts'
import { mimeKind, toggleSort, type DoclibMimeKind } from './viewmodel.ts'
import { DoclibRail } from './components/DoclibRail.tsx'
import { DoclibTopBar } from './components/DoclibToolbar.tsx'
import { DocumentTable } from './components/DocumentTable.tsx'
import { DocumentDetailDialog } from './components/DocumentDetailDialog.tsx'
import { PreviewDialogMount, type PreviewTarget } from './components/PreviewDialogMount.tsx'
import { FileContextMenu, type ContextMenuItem, type ContextMenuState } from './components/FileContextMenu.tsx'
import { StorageSettingsDialog } from './components/StorageSettingsDialog.tsx'
import { ConfirmDialog } from './components/ConfirmDialog.tsx'
import { OntologyWorkbench } from './ontology/index.ts'
import { setOntologyLocale } from './ontology/ontology-i18n.ts'
import { DrivePanel } from './drive/DrivePanel.tsx'
import { downloadDrive, type DriveArea, type DriveEntry } from './drive/source.ts'
import { useDriveSyncStatus } from './drive/use-output-sync.ts'
import css from './doclib.module.css'

/** 左侧分类栏宽度：默认值、可拖范围与持久化键。 */
const RAIL_WIDTH_KEY = 'yuanshu-doclib-rail-width'
const RAIL_DEFAULT_WIDTH = 216
const RAIL_MIN_WIDTH = 180
const RAIL_MAX_WIDTH = 420
/** 右侧内容区保留的最小宽度，避免拖拽把表格挤没。 */
const CONTENT_MIN_WIDTH = 360

/** 读取上次拖动后的左栏宽度，数据异常时回到默认值。 */
function initialRailWidth(): number {
  try {
    const stored = Number(localStorage.getItem(RAIL_WIDTH_KEY))
    if (Number.isFinite(stored) && stored >= RAIL_MIN_WIDTH) return Math.min(RAIL_MAX_WIDTH, stored)
  } catch {
    // 隐私模式等场景下 localStorage 不可用，直接使用默认宽度。
  }
  return RAIL_DEFAULT_WIDTH
}

/** NAS 设置弹窗挂载点：打开时才读取配置与健康状态。 */
function StorageDialogMount({ t, onClose }: {
  readonly t: DoclibT
  readonly onClose: () => void
}) {
  const settings = useStorageSettings()
  return <StorageSettingsDialog settings={settings} t={t} onClose={onClose} />
}

/** 资料库面板属性：工作台嵌入时由宿主注入文案、会话与文件动作。 */
export interface DoclibPanelProps {
  readonly t: DoclibT
  readonly sessions: SessionsService
  readonly remote: WorkspaceFilesRemote & { readonly desktopFiles: { readonly open: (request: { path: string; action?: 'reveal' }, signal?: AbortSignal) => Promise<{ ok: boolean }> } }
  readonly fileActions?: FileActions | undefined
  /** 原生工作区列表；缺失时只显示当前工作区，无法切换。 */
  readonly workspaces?: WorkspacesService | undefined
  /** 宿主文件拖拽服务；提供时文件行可拖到右侧对话输入框。 */
  readonly fileDrag?: FileDragActions | undefined
  /** 当前活动语言标识；缺省按中文处理。 */
  readonly getLocale?: (() => string) | undefined
}

/**
 * 资料库主面板：浏览个人与公共网盘、知识库文档和本体数据。
 * @param props - 文案坐席、宿主会话/Remote 服务与桌面文件动作。
 */
export function DoclibWorkbench(props: DoclibPanelProps) {
  const { t, fileActions, fileDrag } = props
  const locale = props.getLocale?.() ?? 'zh'
  setOntologyLocale(locale)
  const [tab, setTab] = useState<DoclibTab>('drive-personal')
  const [treeHost, setTreeHost] = useState<HTMLDivElement | null>(null)
  const [storageOpen, setStorageOpen] = useState(false)
  const [dialog, setDialog] = useState<{ readonly ids: readonly string[]; readonly names: readonly string[] } | undefined>(undefined)
  const [menu, setMenu] = useState<ContextMenuState | undefined>(undefined)
  const [notice, setNotice] = useState<string | undefined>(undefined)
  // 预览弹窗打开时只保存请求与动作；字节在挂载点内加载，关闭即卸载并释放本地地址。
  const [preview, setPreview] = useState<PreviewTarget | undefined>(undefined)
  // 记录被收起的目录路径；默认全部展开，新增目录节点也保持展开。
  const [collapsedDirectories, setCollapsedDirectories] = useState<ReadonlySet<string>>(() => new Set())
  // 左侧栏宽度与拖动状态：默认 216px，拖动后持久化到本地。
  const [railWidth, setRailWidth] = useState(initialRailWidth)
  const railWidthRef = useRef(railWidth)
  const railDrag = useRef<{ startX: number; startWidth: number } | undefined>(undefined)
  const shellRef = useRef<HTMLDivElement>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const remoteInput = useRef<HTMLInputElement>(null)
  const projects = useKnowledgeTab(tab === 'projects')
  const policies = useKnowledgeTab(tab === 'policies')
  const outputSync = useDriveSyncStatus()
  const kb = tab === 'projects' ? projects : tab === 'policies' ? policies : undefined
  const collectionName = kb?.currentCollection?.name ?? ''
  const scope = kb === undefined ? undefined : [collectionName, kb.directory].filter(part => part !== '').join(' / ')
  const driveArea = tab === 'drive-personal' ? 'personal' : tab === 'drive-public' ? 'public' : undefined
  const subtitle = driveArea !== undefined ? t(`doclib.tab.${tab}`)
    + (driveArea === 'personal' ? ` · ${t(`doclib.drive.sync.${outputSync}`)}` : '') : kb === undefined
    ? ''
    : `${scope || '—'} · ${t('doclib.total', { total: kb.total ?? 0 })}`
  // 类型统计基于当前页已加载文档，避免为统计额外拉取全量数据。
  const kindCounts = useMemo(() => {
    const counts = new Map<DoclibMimeKind, number>()
    for (const document of kb?.documents ?? []) {
      const kind = mimeKind(document.mimeType)
      counts.set(kind, (counts.get(kind) ?? 0) + 1)
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1])
  }, [kb?.documents])

  const flash = useCallback((text: string) => {
    setNotice(text)
    if (noticeTimer.current !== undefined) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => { setNotice(undefined) }, 2_400)
  }, [])
  const applyRailWidth = (next: number) => {
    const available = shellRef.current?.clientWidth ?? 0
    const max = available > CONTENT_MIN_WIDTH
      ? Math.min(RAIL_MAX_WIDTH, available - CONTENT_MIN_WIDTH)
      : RAIL_MAX_WIDTH
    const width = Math.round(Math.min(max, Math.max(RAIL_MIN_WIDTH, next)))
    railWidthRef.current = width
    setRailWidth(width)
  }
  const persistRailWidth = () => {
    try {
      localStorage.setItem(RAIL_WIDTH_KEY, String(railWidthRef.current))
    } catch {
      // 存储不可用不影响本次拖拽结果。
    }
  }
  const openAt = useCallback((event: React.MouseEvent, items: readonly ContextMenuItem[]) => {
    setMenu({ x: event.clientX, y: event.clientY, items })
  }, [])
  // 知识库列表不带 file_id，预览字节前先取详情拿到文件 ID；详情入口复用原字段详情弹窗。
  const openRemotePreview = useCallback((document: DoclibDocument) => {
    const name = document.title || document.originalName || document.id
    const fileName = document.originalName || document.title || document.id
    setPreview({
      request: {
        name,
        mimeType: document.mimeType,
        mode: previewMode(document.originalName || name, document.mimeType),
        updatedAt: document.updatedAt,
        extension: previewExtension(document.originalName || name),
        load: async (signal) => {
          const detail = document.fileId === '' ? await fetchDocumentDetail(document.id, signal) : document
          if (detail.fileId === '') throw new Error('missing preview file id')
          return fetchPreviewBlob(detail.fileId, signal)
        },
      },
      download: () => downloadDocument(fileActions, document.id, fileName),
      details: kb === undefined ? undefined : () => { kb.openDetail(document.id) },
      // 列表响应常缺 file_id：独立窗口在点击时再补取详情，避免打开弹窗前多一次请求。
      fileId: document.fileId === '' ? undefined : document.fileId,
      resolveFileId: async () => {
        const detail = await fetchDocumentDetail(document.id, new AbortController().signal)
        return detail.fileId === '' ? undefined : detail.fileId
      },
    })
  }, [fileActions, kb])
  const openDrivePreview = useCallback((item: DriveEntry, area: DriveArea) => {
    setPreview({
      request: {
        name: item.name,
        mimeType: '',
        mode: previewMode(item.name, ''),
        size: item.size,
        updatedAt: item.updatedAt,
        load: signal => downloadDrive(area, item.id, signal),
      },
      download: () => downloadWorkspaceEntry(fileActions, item.name,
        signal => downloadDrive(area, item.id, signal)),
    })
  }, [fileActions])
  const fileHandlers = useMemo(() => createDoclibHandlers({ t, kb, fileActions, flash }), [t, kb, fileActions, flash])
  // 列表响应常缺 file_id：取字节前先补详情。
  const loadRemoteBytes = useCallback(async (document: DoclibDocument, signal: AbortSignal): Promise<Blob> => {
    const detail = document.fileId === '' ? await fetchDocumentDetail(document.id, signal) : document
    if (detail.fileId === '') throw new Error('missing preview file id')
    return fetchPreviewBlob(detail.fileId, signal)
  }, [])
  // 拖到右侧对话输入框：字节在按下时预取，dragstart 交给宿主文件拖拽服务。
  const remoteDragFile = useCallback((document: DoclibDocument): DraggableFile | undefined => {
    if (fileDrag === undefined) return undefined
    return {
      name: document.originalName || document.title || document.id,
      mimeType: document.mimeType,
      load: signal => loadRemoteBytes(document, signal),
    }
  }, [fileDrag, loadRemoteBytes])
  const flashAttach = useCallback((outcome: AttachOutcome) => {
    flash(t(outcome === 'attached' ? 'doclib.menu.attached' : 'doclib.menu.attachFailed'))
  }, [flash, t])
  // 右键「添加至对话」：取到字节后交给对话输入框，与拖拽共用同一附件链路。
  const attachRemote = useCallback((document: DoclibDocument) => {
    void (async () => {
      try {
        const blob = await loadRemoteBytes(document, new AbortController().signal)
        const name = document.originalName || document.title || document.id
        flashAttach(attachFilesToConversation([new File([blob], name, { type: document.mimeType || blob.type })]))
      } catch {
        flash(t('doclib.menu.attachFailed'))
      }
    })()
  }, [loadRemoteBytes, flashAttach, flash, t])
  const finish = useCallback((outcome: MutationOutcome, success: string) => {
    flash(outcome === 'ok' ? success : t(failureKey(outcome)))
    return outcome === 'ok'
  }, [flash, t])
  const selectCollection = useCallback((id: string) => { kb?.selectCollection(id) }, [kb])
  const selectDirectory = useCallback((path: string) => { kb?.setDirectory(path) }, [kb])
  const toggleDirectory = useCallback((path: string) => {
    setCollapsedDirectories((previous) => {
      const next = new Set(previous)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }, [])
  const openStorage = useCallback(() => { setStorageOpen(true) }, [])
  const closeStorage = useCallback(() => { setStorageOpen(false) }, [])
  const closePreview = useCallback(() => { setPreview(undefined) }, [])
  const closeMenu = useCallback(() => { setMenu(undefined) }, [])
  const closeDialog = useCallback(() => { setDialog(undefined) }, [])
  const uploadRemote = useCallback(() => { remoteInput.current?.click() }, [])
  const downloadSelected = useCallback(() => {
    if (kb !== undefined) fileHandlers.downloadRemoteMany(kb.selectedDocuments)
  }, [kb, fileHandlers])
  const deleteSelected = useCallback(() => {
    if (kb !== undefined) setDialog({ ids: [...kb.selected], names: [] })
  }, [kb])
  const sortRemote = useCallback((field: DocumentSortField | undefined) => {
    kb?.setSort(field === undefined ? undefined : toggleSort(kb.sort, field))
  }, [kb])
  const downloadDetail = useCallback(() => {
    if (kb?.detail !== undefined) fileHandlers.downloadRemote(kb.detail)
  }, [kb, fileHandlers])
  const confirmDelete = useCallback(async () => {
    if (kb === undefined || dialog === undefined) return false
    return finish(await kb.remove(dialog.ids), t('doclib.files.deleted'))
  }, [kb, dialog, finish, t])
  const openRemoteMenu = useCallback((event: React.MouseEvent, document: DoclibDocument) => {
    if (kb === undefined) return
    const handlers: Partial<Record<RemoteMenuAction, () => void>> = {
      attach: () => { attachRemote(document) },
      download: () => { fileHandlers.downloadRemote(document) },
      preview: () => { openRemotePreview(document) },
      properties: () => { kb.openDetail(document.id) },
      delete: () => {
        setDialog({
          ids: [document.id],
          names: [document.title || document.originalName],
        })
      },
      copyName: () => { fileHandlers.copy(document.title || document.originalName) },
      copyDirectory: () => { fileHandlers.copy(document.directoryPath) },
    }
    openAt(event, remoteMenuItems(t, handlers))
  }, [kb, attachRemote, fileHandlers, openRemotePreview, openAt, t])
  return <div className={css.shell} ref={shellRef}
    style={{ '--doclib-rail-width': `${railWidth}px` } as React.CSSProperties}>
    <div className={css.windowDrag} data-window-drag aria-hidden="true" />
    <DoclibRail active={tab} treeRef={setTreeHost} t={t}
      collections={kb?.collections ?? []} collectionId={kb?.collectionId ?? ''}
      collectionsLoading={kb !== undefined && kb.collections.length === 0 && kb.loading}
      collectionsError={kb?.error === 'failed' && kb.collections.length === 0}
      directories={kb?.directories ?? []} directory={kb?.directory ?? ''}
      collapsedDirectories={collapsedDirectories}
      indexLoading={kb?.indexLoading ?? false}
      onSelectTab={setTab} onSelectCollection={selectCollection}
      onSelectDirectory={selectDirectory}
      onToggleDirectory={toggleDirectory}
      onOpenStorage={openStorage} />
    <div className={css.railSplitter} role="separator" aria-orientation="vertical"
      aria-label={t('doclib.rail.resize')} aria-valuenow={railWidth}
      aria-valuemin={RAIL_MIN_WIDTH} aria-valuemax={RAIL_MAX_WIDTH}
      tabIndex={0} title={t('doclib.rail.resize')}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        railDrag.current = { startX: event.clientX, startWidth: railWidthRef.current }
        event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const drag = railDrag.current
        if (drag === undefined) return
        applyRailWidth(drag.startWidth + event.clientX - drag.startX)
      }}
      onPointerUp={(event) => {
        if (railDrag.current === undefined) return
        railDrag.current = undefined
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId)
        }
        persistRailWidth()
      }}
      onPointerCancel={() => {
        railDrag.current = undefined
        persistRailWidth()
      }}
      onDoubleClick={() => {
        applyRailWidth(RAIL_DEFAULT_WIDTH)
        persistRailWidth()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        applyRailWidth(railWidthRef.current + (event.key === 'ArrowLeft' ? -16 : 16))
        persistRailWidth()
      }} />
    <section className={css.main}>
      {tab === 'ontology' ? <OntologyWorkbench t={t} treeHost={treeHost} locale={locale} /> :
        <header className={css.mainHead}>
          <h1 className={css.mainTitle}>{t(`doclib.tab.${tab}`)}</h1>
          <p className={css.mainSubtitle} title={subtitle}>{subtitle}</p>
        </header>}
      {driveArea !== undefined ? <DrivePanel key={driveArea} area={driveArea} t={t} treeHost={treeHost} fileActions={fileActions}
        onPreview={openDrivePreview} /> : kb !== undefined && <>
        <div className={css.stats} aria-label={t('doclib.stat.label')}>
          <div className={css.statCard}>
            <span className={css.statLabel}>{t('doclib.stat.total')}</span>
            <strong className={css.statValue}>{kb.total ?? 0}</strong>
          </div>
          {kindCounts.map(([kind, count]) => (
            <div key={kind} className={css.statCard}>
              <span className={css.statLabel}>{t(`doclib.stat.kind.${kind}`)}</span>
              <strong className={css.statValue}>{count}</strong>
            </div>
          ))}
          <span className={css.statHint}>{t('doclib.stat.hint')}</span>
        </div>
        <DoclibTopBar draft={kb.draft} typeFilter={kb.typeFilter}
          shown={kb.visibleDocuments.length} pageTotal={kb.documents.length} t={t}
          sort={kb.sort} selectedCount={kb.selected.size} busy={kb.busy}
          onInput={kb.inputDraft} onSubmit={kb.submitSearch} onClear={kb.clearSearch}
          onTypeFilter={kb.setTypeFilter}
          onSort={sortRemote}
          onToggleDirection={kb.toggleSortDirection}
          onUpload={uploadRemote}
          onRefresh={kb.retry}
          onDownloadSelected={downloadSelected}
          onDeleteSelected={deleteSelected}
          onClearSelection={kb.clearSelection} />
        <DocumentTable documents={kb.visibleDocuments} page={kb.page} pageCount={kb.pageCount}
          total={kb.total} loading={kb.loading} error={kb.error} t={t}
          selected={kb.selected} sort={kb.sort}
          fileDrag={fileDrag} dragFile={remoteDragFile}
          onPage={kb.goToPage} onOpen={openRemotePreview}
          onToggle={kb.toggleSelected} onToggleAll={kb.toggleAll}
          onSort={sortRemote}
          onMenu={openRemoteMenu}
          onRetry={kb.retry} />
      </>}
      {preview !== undefined && <PreviewDialogMount target={preview} t={t} flash={flash}
        onClose={closePreview} />}
      {kb?.detail !== undefined && <DocumentDetailDialog document={kb.detail}
        previewPending={kb.previewPending} previewError={kb.previewError} t={t}
        onPreview={kb.preview}
        onDownload={downloadDetail}
        onClose={kb.closeDetail} />}
    </section>
    <input ref={remoteInput} type="file" multiple hidden aria-hidden="true"
      onChange={(event) => { fileHandlers.uploadRemote(event.target.files); event.target.value = '' }} />
    {dialog !== undefined && <ConfirmDialog title={t('doclib.files.confirmDeleteTitle')}
      message={t('doclib.files.confirmDeleteBody', { count: dialog.ids.length })}
      {...(dialog.names.length === 0 ? {} : { detail: dialog.names.join('、') })}
      confirmLabel={t('doclib.files.confirmDelete')} t={t}
      onClose={closeDialog}
      onConfirm={confirmDelete} />}
    {menu !== undefined && <FileContextMenu menu={menu} onClose={closeMenu} />}
    {notice !== undefined && <div className={css.toast} role="status">{notice}</div>}
    {storageOpen && <StorageDialogMount t={t} onClose={closeStorage} />}
  </div>
}
