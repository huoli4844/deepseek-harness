/** 元枢市场主面板：分类页签卡片网格、本机安装标注、安装来源与导入包。 */
import { createElement, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent, ReactNode } from 'react'
import { Button, IconAgentsOutlineRegular, IconCordisPluginOutlineRegular, IconDownloadOutlineRegular,
  IconLayersOutlineRegular, IconSearchOutlineRegular, IconUploadOutlineRegular, Input, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  downloadAgentPackage, downloadPackage, fetchMarketCards, importPackage, installFromSource, requestErrorKind,
  saveBlob, searchMarketCards, uploadLocalAgent, uploadLocalSkill, type MarketCard, type MarketDependencies,
  type MarketItemKind, type MarketSection, type MarketTab, type PluginsLoader, type SkillsErrorKind,
} from './skills-store.ts'
import { listWorkbenchPlugins } from './plugin-source.ts'
import { versionComparison } from './version-mismatch.ts'
import { VersionMismatchNotice } from './VersionMismatchNotice.tsx'
import css from './skills.module.css'
import { LocalPluginUploadDialog } from './LocalPluginUploadDialog.tsx'
import { PluginManagementContainer } from './PluginManagementContainer.tsx'
import { CatalogAdminDialog } from './CatalogAdminDialog.tsx'
import { MarketHoverDetail, useMarketHoverDetail } from './MarketHoverDetail.tsx'
import type { CatalogAdminMode, CatalogAdminTarget } from './catalog-admin-model.ts'

const SECTIONS: readonly MarketTab[] = ['skills', 'agents', 'plugins', 'localSkills', 'localAgents', 'localPlugins']
const CARD_SECTIONS: readonly MarketSection[] = SECTIONS.filter((item): item is MarketSection => item !== 'plugins')

/** 各类型卡片的角标图标。 */
const KIND_ICONS: Record<MarketItemKind, (props: { readonly size: number }) => ReactNode> = {
  skill: ({ size }) => createElement(IconLayersOutlineRegular, { size }),
  agent: ({ size }) => createElement(IconAgentsOutlineRegular, { size }),
  plugin: ({ size }) => createElement(IconCordisPluginOutlineRegular, { size }),
}

/** 市场概览分类图标：区分在线技能、智能体、插件与两类本机条目。 */
const SECTION_ICONS: Record<MarketTab, (props: { readonly size: number }) => ReactNode> = {
  skills: KIND_ICONS.skill,
  agents: KIND_ICONS.agent,
  plugins: KIND_ICONS.plugin,
  localSkills: ({ size }) => createElement(IconUploadOutlineRegular, { size }),
  localAgents: KIND_ICONS.agent,
  localPlugins: ({ size }) => createElement(IconUploadOutlineRegular, { size }),
}

/** 请求超时：列表读取与写操作使用同一预算。 */
const REQUEST_TIMEOUT_MS = 60_000

/** 市场面板组合属性：文案注入与插件、本机智能体预设读取器。 */
export interface SkillsMarketProps extends PropsLocale<'yuanshu.skills'> {
  /** 已安装插件页签数据源：客户端入口经宿主插件管理器注入。 */
  loadPlugins: PluginsLoader
}

/** 单张市场卡片：安装标注、下载或上传按钮，以及后台条目的编辑删除操作。 */
function MarketCardView({ card, t, onOpen, onUpload, onDownload, onEdit, onDelete }: {
  readonly card: MarketCard
  readonly t: SkillsMarketProps['t']
  readonly onOpen: (card: MarketCard) => void
  readonly onUpload: (card: MarketCard) => Promise<void>
  readonly onDownload: (card: MarketCard) => Promise<void>
  readonly onEdit: (card: MarketCard) => void
  readonly onDelete: (card: MarketCard) => void
}) {
  const Icon = KIND_ICONS[card.kind]
  // 技能总有导出包；智能体需要确定版本；插件没有下载端点。
  const downloadable = card.kind === 'skill' || (card.kind === 'agent' && card.version !== '')
  const manageable = !card.local && (card.kind === 'skill' || card.kind === 'agent')
  const open = useCallback(() => { onOpen(card) }, [onOpen, card])
  const upload = useCallback(() => { void onUpload(card) }, [onUpload, card])
  const download = useCallback(() => { void onDownload(card) }, [onDownload, card])
  const edit = useCallback(() => { onEdit(card) }, [onEdit, card])
  const remove = useCallback(() => { onDelete(card) }, [onDelete, card])
  const mismatch = versionComparison(card.localVersion, card.remoteVersion).mismatch
  const hover = useMarketHoverDetail()
  const displayName = card.name === '' ? card.id : card.name
  const kindLabel = t(`skills.kind.${card.kind}`)
  const detailFields = [
    { label: t('skills.detail.kind'), value: kindLabel },
    { label: t('skills.detail.source'), value: card.local ? t('skills.detail.sourceLocal') : t('skills.detail.sourceMarket') },
    { label: t('skills.detail.version'), value: card.version === '' ? '— — —' : card.version },
    { label: t('skills.detail.updatedAt'), value: card.updatedAt === '' ? '— — —' : card.updatedAt },
    { label: t('skills.detail.status'), value: card.status === '' ? '— — —' : card.status },
    { label: t('skills.detail.id'), value: card.id },
    { label: t('skills.detail.installState'), value: card.installed ? t('skills.installed') : t('skills.detail.notInstalled') },
    ...(card.enabled === undefined ? [] : [{ label: t('skills.detail.enabledState'), value: card.enabled ? t('skills.enabled') : t('skills.disabled') }]),
    ...(card.localVersion === '' ? [] : [{ label: t('skills.versionLocalLabel'), value: card.localVersion }]),
    ...(card.remoteVersion === '' ? [] : [{ label: t('skills.versionRemoteLabel'), value: card.remoteVersion }]),
    ...(card.tags.length === 0 ? [] : [{ label: t('skills.detail.tags'), value: card.tags.join(' · ') }]),
  ]
  return <article ref={hover.cardRef} className={css.card} onMouseEnter={hover.show} onMouseLeave={hover.hide}
    onFocus={hover.show} onBlur={hover.hide}>
    <span className={css.cardTop}>
      <button type="button" className={css.cardMain} onClick={open}>
        <span className={`${css.tile} ${css[card.kind]}`} aria-hidden="true">
          {Icon({ size: 22 })}
        </span>
        <span className={css.nameWrap}>
          <span className={css.cardName}>{card.name === '' ? card.id : card.name}</span>
          {card.installed && <span className={`${css.badge} ${css.badgeInstalled}`}>{t('skills.installed')}</span>}
          {card.enabled !== undefined && <span className={css.badge}>
            {t(card.enabled ? 'skills.enabled' : 'skills.disabled')}
          </span>}
        </span>
      </button>
      {card.local
        ? <button type="button" className={css.iconBtn} title={t('skills.upload')}
          aria-label={t('skills.upload')} onClick={upload}>
          {createElement(IconUploadOutlineRegular, { size: 16 })}
        </button>
        : downloadable && <button type="button" className={css.iconBtn} title={t('skills.download')}
          aria-label={t('skills.download')} onClick={download}>
          {createElement(IconDownloadOutlineRegular, { size: 16 })}
        </button>}
    </span>
    {card.description === '' ? null : <span className={css.description}>{card.description}</span>}
    {card.tags.length > 0 && <span className={css.chips}>
      {card.tags.map(tag => <span key={tag} className={css.chip}>{tag}</span>)}
    </span>}
    <span className={css.foot}>
      {card.version !== '' ? card.version : card.updatedAt !== '' ? card.updatedAt : null}
    </span>
    {manageable && <div className={css.cardActions}>
      <Button size="sm" variant="outline" onClick={edit}>编辑</Button>
      <Button size="sm" variant="outline" onClick={remove}>删除</Button>
    </div>}
    {mismatch && <VersionMismatchNotice
      title={t('skills.versionMismatchTitle')}
      localLabel={t('skills.versionLocalLabel')}
      localVersion={card.localVersion}
      remoteLabel={t('skills.versionRemoteLabel')}
      remoteVersion={card.remoteVersion}
      actionLabel={card.local ? t('skills.uploadNewVersion') : t('skills.downloadNewVersion')}
      onAction={card.local ? upload : download}
    />}
    <MarketHoverDetail open={hover.open} position={hover.position} tooltipRef={hover.tooltipRef}
      title={displayName} kindLabel={kindLabel} description={card.description} fields={detailFields}
      hint={t('skills.detail.hint')} />
  </article>
}

/** 渲染元枢市场：浏览技能、智能体与插件市场，并查看本机安装的技能、智能体与插件。
 * @param props - 文案注入与插件清单读取器。
 * @returns 元枢市场主面板。
 */
export function SkillsMarket(props: SkillsMarketProps & MarketDependencies) {
  const { t, loadPlugins, loadAgentPresets } = props
  const [section, setSection] = useState<MarketTab>('skills')
  const [pluginCount, setPluginCount] = useState<number>()
  const [cardsBySection, setCardsBySection] = useState<Partial<Record<MarketSection, readonly MarketCard[]>>>({})
  const [errorsBySection, setErrorsBySection] = useState<Partial<Record<MarketSection, SkillsErrorKind>>>({})
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState<string | undefined>(undefined)
  const [dialog, setDialog] = useState<'install' | 'import' | undefined>(undefined)
  const [detail, setDetail] = useState<MarketCard | undefined>(undefined)
  const [pluginUploadCard, setPluginUploadCard] = useState<MarketCard>()
  const [pluginAdmin, setPluginAdmin] = useState(false)
  const [pluginRefreshSignal, setPluginRefreshSignal] = useState(0)
  const [pluginCreateSignal, setPluginCreateSignal] = useState(0)
  const [adminTarget, setAdminTarget] = useState<CatalogAdminTarget>()
  const [busy, setBusy] = useState(false)
  const [source, setSource] = useState('')
  const [ref, setRef] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const generation = useRef(0)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const flash = useCallback((message: string) => {
    setNotice(message)
    if (noticeTimer.current !== undefined) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => { setNotice(undefined) }, 2_600)
  }, [])

  const loadAll = useCallback(async () => {
    const current = ++generation.current
    setLoading(true)
    const results = await Promise.all(CARD_SECTIONS.map(async (target) => {
      try {
        const rows = await fetchMarketCards(target, { loadPlugins, loadAgentPresets },
          AbortSignal.timeout(REQUEST_TIMEOUT_MS))
        return [target, { cards: rows }] as const
      } catch (cause) {
        return [target, { error: requestErrorKind(cause) }] as const
      }
    }))
    if (generation.current !== current) return
    const nextCards: Partial<Record<MarketSection, readonly MarketCard[]>> = {}
    const nextErrors: Partial<Record<MarketSection, SkillsErrorKind>> = {}
    for (const [target, result] of results) {
      if ('cards' in result) nextCards[target] = result.cards
      else nextErrors[target] = result.error
    }
    setCardsBySection(previous => ({ ...previous, ...nextCards }))
    setErrorsBySection(nextErrors)
    setLoading(false)
  }, [loadPlugins, loadAgentPresets])

  useEffect(() => {
    void loadAll()
    return () => { generation.current += 1 }
  }, [loadAll])
  useEffect(() => {
    const controller = new AbortController()
    void listWorkbenchPlugins({ keyword: '', page: 1 }, AbortSignal.any([
      controller.signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    ])).then((result) => {
      if (!controller.signal.aborted) setPluginCount(result.total)
    }).catch((error: unknown) => {
      // 插件计数加载失败时不阻塞其他市场页签，进入插件市场后再展示错误。
      void error
    })
    return () => { controller.abort() }
  }, [])
  useEffect(() => () => {
    if (noticeTimer.current !== undefined) clearTimeout(noticeTimer.current)
  }, [])

  const run = useCallback(async (operation: () => Promise<void>, success: string) => {
    setBusy(true)
    try {
      await operation()
      setDialog(undefined)
      flash(success)
      await loadAll()
    } catch (cause) {
      flash(t(requestErrorKind(cause) === 'login' ? 'skills.login' : 'skills.failed'))
    } finally {
      setBusy(false)
    }
  }, [flash, loadAll, t])

  const download = useCallback(async (card: MarketCard) => {
    try {
      if (card.kind === 'agent') {
        await downloadAgentPackage(card.id, card.version, AbortSignal.timeout(REQUEST_TIMEOUT_MS))
        return
      }
      const { blob, name } = await downloadPackage(card.id, AbortSignal.timeout(REQUEST_TIMEOUT_MS))
      saveBlob(blob, name)
    } catch (cause) {
      flash(t(requestErrorKind(cause) === 'login' ? 'skills.login' : 'skills.failed'))
    }
  }, [flash, t])

  const upload = useCallback(async (card: MarketCard) => {
    if (card.kind === 'plugin') { setPluginUploadCard(card); return }
    try {
      if (card.kind === 'agent') {
        await uploadLocalAgent(card.id, AbortSignal.timeout(REQUEST_TIMEOUT_MS))
      } else {
        await uploadLocalSkill(card.id, AbortSignal.timeout(REQUEST_TIMEOUT_MS))
      }
      flash(t('skills.uploadDone'))
      await loadAll()
    } catch (cause) {
      flash(t(requestErrorKind(cause) === 'login' ? 'skills.login' : 'skills.failed'))
    }
  }, [flash, loadAll, t])

  const submitInstall = useCallback(() => {
    const address = source.trim()
    if (address === '') return
    void run(() => installFromSource(address, ref.trim(), AbortSignal.timeout(REQUEST_TIMEOUT_MS)), t('skills.installDone'))
  }, [ref, run, source, t])

  const submitImport = useCallback((file: File | undefined) => {
    if (file === undefined) return
    void run(() => importPackage(file, AbortSignal.timeout(REQUEST_TIMEOUT_MS)), t('skills.importDone'))
  }, [run, t])

  const refresh = useCallback(() => {
    if (section === 'plugins') setPluginRefreshSignal(value => value + 1)
    else void loadAll()
  }, [loadAll, section])
  const openPluginCreate = useCallback(() => { setPluginCreateSignal(value => value + 1) }, [])
  const changeQuery = useCallback((event: ChangeEvent<HTMLInputElement>) => { setQuery(event.target.value) }, [])
  const openInstall = useCallback(() => {
    setSource(''); setRef(''); setDialog('install')
  }, [])
  const openImport = useCallback(() => { setDialog('import') }, [])
  const cancelDialog = useCallback(() => { setDialog(undefined) }, [])
  const closeDialog = useCallback(() => {
    if (!busy) setDialog(undefined)
  }, [busy])
  const pickFile = useCallback(() => { fileInput.current?.click() }, [])
  const closeDetail = useCallback(() => { setDetail(undefined) }, [])
  const openDetail = useCallback((card: MarketCard) => { setDetail(card) }, [])
  const openAdmin = useCallback((card: MarketCard, mode: CatalogAdminMode) => {
    if (card.kind === 'plugin') return
    setAdminTarget({
      kind: card.kind, mode, id: card.id, name: card.name === '' ? card.id : card.name,
      description: card.description, tags: card.tags,
    })
  }, [])
  const openEdit = useCallback((card: MarketCard) => { openAdmin(card, 'edit') }, [openAdmin])
  const openDelete = useCallback((card: MarketCard) => { openAdmin(card, 'delete') }, [openAdmin])
  const closeAdmin = useCallback((message?: string) => {
    setAdminTarget(undefined)
    if (message !== undefined) {
      flash(message)
      void loadAll()
    }
  }, [flash, loadAll])
  const closePluginUpload = useCallback(() => { setPluginUploadCard(undefined) }, [])
  const changeSource = useCallback((event: ChangeEvent<HTMLInputElement>) => { setSource(event.target.value) }, [])
  const changeRef = useCallback((event: ChangeEvent<HTMLInputElement>) => { setRef(event.target.value) }, [])
  const changeFile = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    submitImport(event.target.files?.[0])
    event.target.value = ''
  }, [submitImport])
  const selectSection = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const next = SECTIONS.find(item => item === event.currentTarget.dataset.section)
    if (next !== undefined) setSection(next)
  }, [])
  const downloadDetail = useCallback(() => {
    if (detail !== undefined) void download(detail)
  }, [detail, download])
  const trimmedQuery = query.trim()
  const visibleBySection = useMemo(() => {
    const next: Partial<Record<MarketSection, readonly MarketCard[]>> = {}
    for (const target of CARD_SECTIONS) {
      next[target] = searchMarketCards(cardsBySection[target] ?? [], trimmedQuery)
    }
    return next
  }, [cardsBySection, trimmedQuery])
  const cards = section === 'plugins' ? [] : (visibleBySection[section] ?? [])
  const error = section === 'plugins' ? undefined : errorsBySection[section]
  const countOf = (target: MarketTab): number | undefined => target === 'plugins'
    ? pluginCount : (visibleBySection[target] ?? []).length
  const statOf = (target: MarketTab): string => {
    if (target === 'plugins') return String(pluginCount)
    if (cardsBySection[target] === undefined) {
      return loading || errorsBySection[target] !== undefined ? '— — —' : '0'
    }
    return String(countOf(target))
  }

  return <div className={css.shell}>
    <header className={css.head} data-window-drag>
      <div>
        <h1 className={css.title}>{t('skills.title')}</h1>
      </div>
      <div className={css.actions}>
        <Input className={css.search as string} type="search" icon={<IconSearchOutlineRegular size={14} />}
          value={query} onChange={changeQuery} aria-label={t('skills.search.label')}
          placeholder={t('skills.search.placeholder')} />
        <Button onClick={refresh} disabled={section !== 'plugins' && loading}>{t('skills.refresh')}</Button>
        {section === 'skills' && <>
          <Button onClick={openInstall}>{t('skills.install')}</Button>
          <Button onClick={openImport}>{t('skills.import')}</Button>
        </>}
        {section === 'plugins' && pluginAdmin &&
          <Button onClick={openPluginCreate}>{t('skills.createPlugin')}</Button>}
      </div>
    </header>

    <section className={css.overview} aria-label={t('skills.title')}>
      {SECTIONS.map(target => <article key={target} className={css.stat}
        data-section={target} data-active={target === section ? 'true' : undefined}>
        <span className={css.statIcon} aria-hidden="true">{SECTION_ICONS[target]({ size: 18 })}</span>
        <div className={css.statBody}>
          <span className={css.statLabel}>{t(`skills.tab.${target}`)}</span>
          <strong className={css.statValue}>{statOf(target)}</strong>
        </div>
      </article>)}
    </section>

    <nav className={css.tabs} aria-label={t('skills.title')}>
      {SECTIONS.map(item => <button key={item} type="button" data-section={item}
        className={item === section ? css.tabActive : css.tab}
        aria-current={item === section ? 'page' : undefined}
        onClick={selectSection}>
        {t(`skills.tab.${item}`)}
        {countOf(item) !== undefined && <span className={css.tabCount}>{countOf(item)}</span>}
      </button>)}
      {section === 'plugins'
        ? pluginCount !== undefined && <span className={css.count}>{t('skills.count', { count: pluginCount })}</span>
        : <span className={css.count}>{t('skills.count', { count: cards.length })}</span>}
    </nav>

    <section className={css.body}>
      {section === 'plugins'
        ? <PluginManagementContainer keyword={trimmedQuery} onCountChange={setPluginCount}
          onAdminChange={setPluginAdmin} refreshSignal={pluginRefreshSignal} createSignal={pluginCreateSignal}
          loadPlugins={loadPlugins} emptyText={t('skills.empty')} searchEmptyText={t('skills.searchEmpty')} />
        : <>
          {loading && <p className={css.state}>{t('skills.loading')}</p>}
          {!loading && error !== undefined && <p className={css.state}>
            {t(error === 'login' ? 'skills.login' : 'skills.failed')}
            <button type="button" className={css.link} onClick={refresh}>{t('skills.retry')}</button>
          </p>}
          {!loading && error === undefined && cards.length === 0 && <p className={css.state}>
            {trimmedQuery === '' ? t('skills.empty') : t('skills.searchEmpty')}
          </p>}
          {!loading && error === undefined && cards.length > 0 && <div className={css.grid}>
            {cards.map(card => <MarketCardView key={`${card.kind}:${card.id}`} card={card} t={t}
              onOpen={openDetail} onUpload={upload} onDownload={download}
              onEdit={openEdit} onDelete={openDelete} />)}
          </div>}
        </>}
    </section>

    <input ref={fileInput} type="file" hidden aria-hidden="true" onChange={changeFile} />

    {dialog === 'install' && <Modal open closeLabel={t('skills.close')} title={t('skills.install')}
      onClose={closeDialog}
      footer={<>
        <Button onClick={cancelDialog} disabled={busy}>{t('skills.cancel')}</Button>
        <Button onClick={submitInstall} disabled={busy || source.trim() === ''}>
          {busy ? t('skills.installing') : t('skills.submit')}
        </Button>
      </>}>
      <label className={css.field}>
        <span>{t('skills.source.url')}</span>
        <Input value={source} onChange={changeSource} disabled={busy} />
      </label>
      <label className={css.field}>
        <span>{t('skills.source.ref')}</span>
        <Input value={ref} onChange={changeRef} disabled={busy} />
      </label>
    </Modal>}

    {dialog === 'import' && <Modal open closeLabel={t('skills.close')} title={t('skills.import')}
      onClose={closeDialog}
      footer={<>
        <Button onClick={cancelDialog} disabled={busy}>{t('skills.cancel')}</Button>
        <Button onClick={pickFile} disabled={busy}>
          {busy ? t('skills.importing') : t('skills.importPick')}
        </Button>
      </>}>
      <p className={css.fieldText}>{t('skills.file')}</p>
    </Modal>}

    {pluginUploadCard !== undefined && <LocalPluginUploadDialog key={pluginUploadCard.id} card={pluginUploadCard}
      t={t} onClose={closePluginUpload} />}

    {adminTarget !== undefined && <CatalogAdminDialog
      key={`${adminTarget.kind}:${adminTarget.id}:${adminTarget.mode}`}
      target={adminTarget} onClose={closeAdmin} />}

    {detail !== undefined && <Modal open closeLabel={t('skills.close')}
      title={detail.name === '' ? detail.id : detail.name}
      onClose={closeDetail}
      maxWidth={720}
      footer={<Button onClick={closeDetail}>{t('skills.close')}</Button>}>
      <p className={css.fieldText}>{t('skills.raw')}</p>
      <pre className={css.raw}>{JSON.stringify(detail.raw, null, 2)}</pre>
      {(detail.kind === 'skill' || (detail.kind === 'agent' && detail.version !== '')) &&
        <Button onClick={downloadDetail}>{t('skills.download')}</Button>}
    </Modal>}

    {notice !== undefined && <div className={css.toast} role="status">{notice}</div>}
  </div>
}
