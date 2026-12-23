/** 元枢后台插件管理容器：加载分页、版本详情并编排人工确认的写操作。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ChangeEvent, MouseEvent } from 'react'
import { getWorkbenchPlugin, listWorkbenchPlugins } from './plugin-source.ts'
import type { PluginDetail, PluginDraft, PluginEditor, PluginList } from './plugin-model.ts'
import { PluginManagement } from './PluginManagement.tsx'
import { draftForEditor, EMPTY_PLUGIN_DRAFT, validatePluginDraft } from './plugin-viewmodel.ts'
import { executePluginOperation } from './plugin-operation.ts'

function messageOf(error: unknown): string {
  if (error instanceof Error && error.message.startsWith('后台插件')) return error.message
  if (typeof error === 'object' && error !== null) {
    const status: unknown = Reflect.get(error, 'status')
    if (status === 401) return '元枢登录已失效，请重新登录'
    if (status === 403) return '当前账号没有插件管理权限'
    if (status === 409) return '插件标识或版本已存在，请刷新清单核对'
    if (status === 413) return '插件包超过后台上传限制'
    if (status === 400) return '请检查插件字段、语义版本号、兼容范围和 ZIP 包内容'
  }
  return '请求失败，结果尚未确认。请刷新插件及版本清单核对后再操作'
}

/**
 * 插件管理面板，异步任务随面板卸载取消，后台成功后刷新清单。
 * @param props - 返回市场入口。
 * @returns 插件管理面板。
 */
export function PluginManagementContainer({ onBack }: { readonly onBack: () => void }) {
  const [result, setResult] = useState<PluginList>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string>()
  const [notice, setNotice] = useState<string>()
  const [editor, setEditor] = useState<PluginEditor>()
  const [draft, setDraft] = useState<PluginDraft>(EMPTY_PLUGIN_DRAFT)
  const [detail, setDetail] = useState<PluginDetail>()
  const [busy, setBusy] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [query, setQuery] = useState({ keyword: '', page: 1 })
  const lifetime = useRef<AbortController | undefined>(undefined)
  const generation = useRef(0)
  const operation = useRef(false)
  const tenant = useRef<string | null>(null)

  const signal = useCallback((timeout = 60_000) => {
    if (lifetime.current === undefined) throw new Error('插件管理面板未加载')
    return AbortSignal.any([lifetime.current.signal, AbortSignal.timeout(timeout)])
  }, [])
  const active = useCallback(() => lifetime.current?.signal.aborted === false, [])

  const refresh = useCallback(async () => {
    const current = ++generation.current
    setLoading(true)
    setError(undefined)
    try {
      const next = await listWorkbenchPlugins(query, signal())
      if (active() && generation.current === current) setResult(next)
    } catch (cause) {
      if (active() && generation.current === current) setError(messageOf(cause))
    } finally {
      if (active() && generation.current === current) setLoading(false)
    }
  }, [active, query, signal])

  useEffect(() => {
    lifetime.current = new AbortController()
    tenant.current = localStorage.getItem('yuanshu-active-tenant')
    return () => { lifetime.current?.abort(); generation.current += 1 }
  }, [])
  useEffect(() => { void refresh() }, [refresh])

  const openEditor = useCallback((next: PluginEditor) => {
    setEditor(next)
    setDraft(draftForEditor(next))
    setError(undefined)
    setNotice(undefined)
  }, [])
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
      if (active()) setError(messageOf(cause))
    } finally {
      operation.current = false
      if (active()) setBusy(false)
    }
  }, [active, created, draft, editor, refresh, signal])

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
      if (active()) setError(messageOf(cause))
    } finally {
      operation.current = false
      if (active()) setBusy(false)
    }
  }, [active, openEditor, signal])

  const onAction = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    if (operation.current) return
    if (tenant.current !== localStorage.getItem('yuanshu-active-tenant')) {
      lifetime.current?.abort()
      setResult(undefined); setDetail(undefined); setEditor(undefined)
      setError('租户已切换，请返回市场后重新打开插件管理')
      return
    }
    const { action, id } = event.currentTarget.dataset
    if (action === 'back') { onBack(); return }
    if (action === 'submit') { void submit(); return }
    if (action === 'refresh') { void refresh(); return }
    if (action === 'search') { setQuery({ keyword, page: 1 }); return }
    if (action === 'previous' || action === 'next') {
      setQuery(current => ({ ...current, page: current.page + (action === 'next' ? 1 : -1) })); return
    }
    if (action === 'create' && result?.platformAdmin === true) { openEditor({ kind: 'create' }); return }
    if ((action === 'version' || action === 'deleteVersion') && result?.platformAdmin === true && detail !== undefined) {
      const version = detail.versions.find(item => item.id === id)
      if (version !== undefined) openEditor({ kind: action, plugin: detail.plugin, version })
      return
    }
    if (id !== undefined && action !== undefined && (action === 'details' || action === 'tenant' || result?.platformAdmin === true)) {
      void openPlugin(action, id)
    }
  }, [detail, keyword, onBack, openEditor, openPlugin, refresh, result, submit])

  const onChange = useCallback((event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const target = event.currentTarget
    if (target.name === 'keyword') { setKeyword(target.value); return }
    if (target instanceof HTMLInputElement && target.name === 'file') {
      const file = target.files?.[0]
      setDraft(current => ({ ...current, file })); return
    }
    if (target instanceof HTMLInputElement && target.type === 'checkbox') {
      const { name, checked } = target
      setDraft(current => ({ ...current, [name]: checked })); return
    }
    const { name, value } = target
    setDraft(current => ({ ...current, [name]: value }))
  }, [])

  return <PluginManagement result={result} loading={loading} error={error} notice={notice} editor={editor}
    draft={draft} busy={busy} detail={detail} keyword={keyword} page={query.page} onAction={onAction}
    onChange={onChange} onClose={close} onCloseDetail={closeDetail} />
}
