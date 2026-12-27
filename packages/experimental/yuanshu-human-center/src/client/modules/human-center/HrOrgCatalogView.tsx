/** 岗位办理视图：展示标准岗位目录，支持关键字筛选、新建与编辑，并单独提示读取状态。 */
import { useCallback, useMemo, useState } from 'react'
import { ListPagination, pageWindow } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { HrOrgPositionCards } from './HrOrgPositionCards.tsx'
import { HrOrgPositionFormModal } from './HrOrgPositionFormModal.tsx'
import { catalogSummary, orgPartStatus } from './hr-org-viewmodel.ts'
import type { HrOrgPosition, HrOrgPositionDraft, HrOrgSnapshot } from './hr-org-model.ts'
import derivedCss from './hr-derived-views.module.css'
import orgCss from './hr-org.module.css'

/**
 * 渲染标准岗位目录；展示总数与说明完整情况，支持新建、编辑并跳转薪酬带宽台账。
 * @param props - 组织岗位快照、加载/失败状态、重试、保存回调与台账跳转回调。
 * @returns 标准岗位办理视图。
 */
export function HrOrgCatalogView({ snapshot, loading, failed, reload, onOpenLedger,
  onCreatePosition, onUpdatePosition }: {
  readonly snapshot: Pick<HrOrgSnapshot, 'positions'> | undefined
  readonly loading: boolean
  readonly failed: boolean
  readonly reload: () => void
  readonly onOpenLedger: () => void
  readonly onCreatePosition: (draft: HrOrgPositionDraft) => Promise<void>
  readonly onUpdatePosition: (id: string, draft: HrOrgPositionDraft) => Promise<void>
}) {
  const positionsPart = snapshot?.positions
  const positionState = orgPartStatus(loading, failed, positionsPart)
  const positions = positionsPart?.state === 'ready' ? positionsPart.data : undefined
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [form, setForm] = useState<
    { readonly mode: 'create' } | { readonly mode: 'edit'; readonly position: HrOrgPosition }
  >()
  const [notice, setNotice] = useState('')
  const keyword = query.trim().toLowerCase()
  const visiblePositions = useMemo(() => positions === undefined ? undefined : (keyword === '' ? positions
    : positions.filter(item => [item.name, item.code, item.description, item.sequence]
      .join(' ').toLowerCase().includes(keyword))), [positions, keyword])
  const range = pageWindow(visiblePositions?.length ?? 0, page)
  const pagePositions = visiblePositions?.slice(range.start, range.end)
  const changePage = useCallback((next: number) => { setPage(next) }, [])
  const positionSummary = positions === undefined ? undefined : catalogSummary(positions)
  const openForm = useCallback((next: { readonly mode: 'create' } | { readonly mode: 'edit'; readonly position: HrOrgPosition }): void => {
    setNotice('')
    setForm(next)
  }, [])
  const openEdit = useCallback((position: HrOrgPosition): void => { openForm({ mode: 'edit', position }) }, [openForm])
  const closeForm = useCallback(() => { setForm(undefined) }, [])
  const submitPosition = useCallback(async (draft: HrOrgPositionDraft): Promise<void> => {
    if (form === undefined) return
    if (form.mode === 'create') await onCreatePosition(draft)
    else await onUpdatePosition(form.position.id, draft)
    const name = draft.name.trim()
    setNotice(form.mode === 'create' ? `已新建岗位「${name}」。` : `已保存岗位「${name}」。`)
    reload()
  }, [form, onCreatePosition, onUpdatePosition, reload])
  return <section className={derivedCss.view} aria-label="岗位与职级">
    <header className={derivedCss.header}>
      <div>
        <h2>岗位与职级</h2>
        <p>标准岗位来自现有目录接口；薪酬带宽记录在岗位薪酬带宽台账，本视图不推算薪酬区间。</p>
      </div>
      <div className={orgCss.headerActions}>
        <input className={orgCss.treeSearch} type="search" aria-label="搜索岗位与职级"
          placeholder="按名称、编码或说明搜索" value={query}
          onChange={(event) => { setQuery(event.target.value); setPage(1) }} />
        <button type="button" className={derivedCss.actionButton} onClick={onOpenLedger}>查看岗位薪酬带宽台账</button>
        <button type="button" className={derivedCss.actionButton} disabled={loading} onClick={reload}>刷新</button>
      </div>
    </header>

    <section className={derivedCss.panel} aria-label="标准岗位目录">
      <header className={derivedCss.header}>
        <div>
          <h2>标准岗位</h2>
          <p>{positionSummary === undefined
            ? '读取岗位目录后按接口字段展示。'
            : `共 ${String(positionSummary.total)} 个 · 有职责说明 ${String(positionSummary.described)} 个`}</p>
        </div>
        <div className={orgCss.headerActions}>
          <button type="button" className={derivedCss.actionButton} disabled={positionState !== 'ready'}
            onClick={() => { openForm({ mode: 'create' }) }}>新建岗位</button>
        </div>
      </header>
      {positionState === 'loading' && <p className={derivedCss.message} role="status">正在读取岗位目录…</p>}
      {positionState === 'denied' && <p className={derivedCss.alert} role="alert">当前账号没有读取岗位目录的权限。</p>}
      {positionState === 'failure' && <p className={derivedCss.alert} role="alert">岗位目录读取失败。
        <button type="button" className={derivedCss.actionButton} onClick={reload}>重试</button></p>}
      {positionState === 'ready' && (positions === undefined || positions.length === 0
        ? <p className={derivedCss.message}>暂无岗位目录数据。</p>
        : visiblePositions !== undefined && visiblePositions.length === 0
          ? <p className={derivedCss.hint}>没有匹配的岗位。</p>
          : <><p className={derivedCss.hint}>共 {visiblePositions?.length ?? 0} / {positions.length} 个</p>
            <HrOrgPositionCards positions={pagePositions ?? []} onEdit={openEdit} />
            <ListPagination page={range.page} pageCount={range.pageCount} onPage={changePage} ariaLabel="标准岗位分页" /></>)}
      {notice !== '' && <p className={orgCss.notice} role="status">{notice}</p>}
    </section>

    {form !== undefined && <HrOrgPositionFormModal mode={form.mode}
      position={form.mode === 'edit' ? form.position : undefined}
      onClose={closeForm} onSubmit={submitPosition} />}
  </section>
}
