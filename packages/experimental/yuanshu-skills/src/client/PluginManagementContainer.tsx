/** 元枢后台插件管理容器：加载分页、版本详情并编排人工确认的写操作。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent } from 'react'
import { downloadWorkbenchPluginVersion, findPluginVersionMismatches, getWorkbenchPlugin, listWorkbenchPlugins } from './plugin-source.ts'
import type { PluginDetail, PluginDraft, PluginEditor, PluginList, PluginVersionMismatch, WorkbenchPlugin } from './plugin-model.ts'
import { saveBlob, type PluginsLoader } from './skills-store.ts'
import { PluginManagement } from './PluginManagement.tsx'
import { draftForEditor, EMPTY_PLUGIN_DRAFT, pluginErrorMessage, validatePluginDraft } from './plugin-viewmodel.ts'
import { executePluginOperation } from './plugin-operation.ts'
import { useTenantOptions } from './use-tenant-options.ts'
import { useRoleOptions } from './use-role-options.ts'

/**
 * 插件管理面板，异步任务随面板卸载取消，后台成功后刷新清单。
 * @param props - 可选返回入口、搜索词与总数回调。
 * @returns 插件管理面板。
 */
export function PluginManagementContainer({ onBack, keyword, onCountChange, onAdminChange, refreshSignal,
  createSignal, loadPlugins, emptyText, searchEmptyText }: {
  readonly onBack?: (() => void) | undefined
  readonly keyword?: string | undefined
  readonly onCountChange?: ((total: number) => void) | undefined
  readonly onAdminChange?: ((platformAdmin: boolean) => void) | undefined
  readonly refreshSignal?: number | undefined
  readonly createSignal?: number | undefined
  readonly loadPlugins?: PluginsLoader | undefined
  readonly emptyText?: string | undefined
  readonly searchEmptyText?: string | undefined
}) {
  const [result, setResult] = useState<PluginList>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [editor, setEditor] = useState<PluginEditor>()
  const [draft, setDraft] = useState<PluginDraft>(EMPTY_PLUGIN_DRAFT)
  const [detail, setDetail] = useState<PluginDetail>()
  const [mismatches, setMismatches] = useState<Readonly<Record<string, PluginVersionMismatch>>>({})
  const [busy, setBusy] = useState(false)
  const activeKeyword = keyword?.trim() ?? ''
  const [query, setQuery] = useState({ keyword: activeKeyword, page: 1 })
  const lifetime = useRef<AbortController | undefined>(undefined)
  const generation = useRef(0)
  const operation = useRef(false)
  const tenant = useRef<string | null>(null)
  const refreshSeen = useRef(refreshSignal)
  const createSeen = useRef(createSignal)
  const needsTenantNames = result?.list.some(plugin => plugin.scope === 'tenant' && plugin.ownerTenantId !== undefined) === true
  const tenantOptions = useTenantOptions((editor?.kind === 'create' && draft.scope === 'tenant') || needsTenantNames)
  const roleTenantId = draft.scope === 'tenant' ? draft.ownerTenantId : tenant.current ?? ''
  const roleOptions = useRoleOptions(
    editor?.kind === 'create' && draft.accessMode === 'roles' && (draft.scope !== 'tenant' || draft.ownerTenantId !== ''),
    roleTenantId,
  )

  const signal = useCallback((timeout = 60_000) => {
    if (lifetime.current === undefined) throw new Error('插件管理面板未加载')
    return AbortSignal.any([lifetime.current.signal, AbortSignal.timeout(timeout)])
  }, [])
  const active = useCallback(() => lifetime.current?.signal.aborted === false, [])

  const refresh = useCallback(async () => {
    const current = ++generation.current
    setLoading(true)
    setError(undefined)
    setMismatches({})
    try {
      const next = await listWorkbenchPlugins(query, signal())
      if (!active() || generation.current !== current) return
      setResult(next)
      onCountChange?.(next.total)
      setLoading(false)
      if (loadPlugins === undefined) return
      const found = await findPluginVersionMismatches(next.list, loadPlugins, signal()).catch(() => ({}))
      if (active() && generation.current === current) setMismatches(found)
    } catch (cause) {
      if (active() && generation.current === current) {
        setMismatches({})
        setError(pluginErrorMessage(cause))
      }
    } finally {
      if (active() && generation.current === current) setLoading(false)
    }
  }, [active, loadPlugins, onCountChange, query, signal])

  useEffect(() => {
    lifetime.current = new AbortController()
    tenant.current = localStorage.getItem('yuanshu-active-tenant')
    return () => { lifetime.current?.abort(); generation.current += 1 }
  }, [])
  useEffect(() => {
    setQuery(current => current.keyword === activeKeyword ? current : { keyword: activeKeyword, page: 1 })
  }, [activeKeyword])
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => { onAdminChange?.(result?.platformAdmin === true) }, [onAdminChange, result?.platformAdmin])
  useEffect(() => {
    if (refreshSignal === undefined || refreshSignal === refreshSeen.current) return
    refreshSeen.current = refreshSignal
    void refresh()
  }, [refresh, refreshSignal])
  useEffect(() => {
    if (editor?.kind !== 'create' || draft.scope !== 'tenant' || tenantOptions.tenants.length === 0) return
    setDraft((current) => {
      if (tenantOptions.tenants.some(option => option.id === current.ownerTenantId)) return current
      const active = tenant.current ?? ''
      const fallback = tenantOptions.tenants.find(option => option.id === active) ?? tenantOptions.tenants[0]
      return fallback === undefined ? current : { ...current, ownerTenantId: fallback.id, roleIds: [] }
    })
  }, [draft.scope, editor?.kind, tenantOptions.tenants])

  const openEditor = useCallback((next: PluginEditor) => {
    setEditor(next)
    setDraft(draftForEditor(next))
    setError(undefined)
    setNotice(undefined)
  }, [])
  useEffect(() => {
    if (createSignal === undefined || createSignal === createSeen.current) return
    createSeen.current = createSignal
    if (result?.platformAdmin === true) openEditor({ kind: 'create' })
  }, [createSignal, openEditor, result?.platformAdmin])
  const close = useCallback(() => { if (!operation.current) { setEditor(undefined); setError(undefined) } }, [])
  const closeDetail = useCallback(() => { if (!operation.current) setDetail(undefined) }, [])
  const created = useCallback((id: string) => {
    if (active()) setEditor({ kind: 'create', createdId: id })
  }, [active])

  const submit = useCallback(async () => {
    if (operation.current || editor === undefined) return
    const invalid = validatePluginDraft(editor, draft)
    if (invalid !== undefined) { setError(invalid); return }
    operation.current = true
    setBusy(true)
    setError(undefined)
    try {
      await executePluginOperation(editor, draft, created, signal(10 * 60_000))
      if (!active()) return
      setEditor(undefined)
      setDetail(undefined)
      setNotice(editor.kind === 'create' || editor.kind === 'upload' ? '插件版本已上传，版本当前为未上架状态' : '后台已保存')
      await refresh()
    } catch (cause) {
      if (active()) setError(pluginErrorMessage(cause))
    } finally {
      operation.current = false
      if (active()) setBusy(false)
    }
  }, [active, created, draft, editor, refresh, signal])

  const downloadVersion = useCallback(async (plugin: WorkbenchPlugin, mismatch: PluginVersionMismatch) => {
    if (operation.current) return
    operation.current = true
    setBusy(true)
    setError(undefined)
    setNotice(undefined)
    try {
      const safeName = plugin.name.replace(/^@[^/]+\//u, '').replace(/[^a-zA-Z0-9._-]+/gu, '-') || plugin.id
      const { blob, name } = await downloadWorkbenchPluginVersion(plugin.id, mismatch.remoteVersionId,
        `${safeName}-${mismatch.remoteVersion}.zip`, signal())
      if (!active()) return
      saveBlob(blob, name)
      setNotice(`已下载 ${name}`)
    } catch (cause) {
      if (active()) setError(pluginErrorMessage(cause))
    } finally {
      operation.current = false
      if (active()) setBusy(false)
    }
  }, [active, signal])

  const openPlugin = useCallback(async (action: string, id: string) => {
    operation.current = true
    setBusy(true)
    setError(undefined)
    try {
      const next = await getWorkbenchPlugin(id, signal())
      if (!active()) return
      if (action === 'details') setDetail(next)
      else if (action === 'edit' || action === 'upload' || action === 'delete' || action === 'tenant') {
        openEditor({ kind: action, plugin: next.plugin })
      }
    } catch (cause) {
      if (active()) setError(pluginErrorMessage(cause))
    } finally {
      operation.current = false
      if (active()) setBusy(false)
    }
  }, [active, openEditor, signal])

  const onAction = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (operation.current) return
    if (tenant.current !== localStorage.getItem('yuanshu-active-tenant')) {
      lifetime.current?.abort()
      setResult(undefined); setDetail(undefined); setEditor(undefined); setMismatches({})
      setError('租户已切换，请重新进入插件市场后重试')
      return
    }
    const { action, id } = event.currentTarget.dataset
    if (action === 'back') { onBack?.(); return }
    if (action === 'submit') { void submit(); return }
    if (action === 'refresh') { void refresh(); return }
    if (action === 'download') {
      const target = result?.list.find(item => item.id === id)
      const mismatch = id === undefined ? undefined : mismatches[id]
      if (target !== undefined && mismatch !== undefined) void downloadVersion(target, mismatch)
      return
    }
    if (action === 'previous' || action === 'next') {
      setQuery(current => ({ ...current, page: current.page + (action === 'next' ? 1 : -1) })); return
    }
    if (action === 'create' && result?.platformAdmin === true) { openEditor({ kind: 'create' }); return }
    if ((action === 'version' || action === 'deleteVersion') && result?.platformAdmin === true && detail !== undefined) {
      const version = detail.versions.find(item => item.id === id)
      if (version !== undefined) openEditor({ kind: action, plugin: detail.plugin, version })
      return
    }
    const target = result?.list.find(item => item.id === id)
    const canEditTenant = action === 'edit' && target?.scope === 'tenant'
      && target.ownerTenantId !== undefined && target.ownerTenantId === tenant.current
    if (id !== undefined && action !== undefined
      && (action === 'details' || action === 'tenant' || result?.platformAdmin === true || canEditTenant)) {
      void openPlugin(action, id)
    }
  }, [detail, downloadVersion, mismatches, onBack, openEditor, openPlugin, refresh, result, submit])

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const target = event.currentTarget
    if (target instanceof HTMLInputElement && target.name === 'file') {
      const file = target.files?.[0]
      setDraft(current => ({ ...current, file })); return
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const { name, checked } = target
      if (name === 'roleIds') {
        const roleId = target.value
        setDraft((current) => {
          const roleIds = checked
            ? (current.roleIds.includes(roleId) ? current.roleIds : [...current.roleIds, roleId])
            : current.roleIds.filter(id => id !== roleId)
          return { ...current, roleIds }
        })
        return
      }
      setDraft(current => ({ ...current, [name]: checked })); return
    }
    const { name, value } = target
    setDraft((current) => {
      if (name === 'scope') {
        const scope = value === 'tenant' ? 'tenant' : 'global'
        return { ...current, scope, roleIds: [], ...(scope === 'tenant' ? { platformShared: false } : {}) }
      }
      if (name === 'ownerTenantId') return { ...current, ownerTenantId: value, roleIds: [] }
      return { ...current, [name]: value }
    })
  }, [])

  return <PluginManagement result={result} loading={loading} error={error} notice={notice} editor={editor}
    draft={draft} tenantOptions={tenantOptions} roleOptions={roleOptions} activeTenantId={tenant.current ?? ''}
    busy={busy} detail={detail} versionMismatches={mismatches} page={query.page} showBack={onBack !== undefined}
    emptyMessage={query.keyword === '' ? emptyText : searchEmptyText}
    onAction={onAction} onChange={onChange} onClose={close} onCloseDetail={closeDetail} />
}
