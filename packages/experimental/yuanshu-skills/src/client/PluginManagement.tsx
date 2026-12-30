/** 插件后台管理列表与对话框的无状态展示。 */
import type { ChangeEvent, MouseEventHandler } from 'react'
import { Button, IconCordisPluginOutlineRegular, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { PLUGIN_PAGE_SIZE } from './plugin-model.ts'
import type { PluginDetail, PluginDraft, PluginEditor, PluginList, PluginVersionMismatch, WorkbenchPlugin } from './plugin-model.ts'
import { VersionMismatchNotice } from './VersionMismatchNotice.tsx'
import type { TenantOptionsState } from './use-tenant-options.ts'
import type { RoleOptionsState } from './use-role-options.ts'
import { PluginForm } from './PluginForm.tsx'
import { MarketHoverDetail, useMarketHoverDetail } from './MarketHoverDetail.tsx'
import skillsCss from './skills.module.css'
import css from './plugins.module.css'

/** 插件市场卡片：展示插件标识与悬停详情，保留版本管理与配置操作。 */
function PluginMarketCard({ plugin, ownerLabel, admin, canEdit, mismatch, busy, onAction }: {
  readonly plugin: WorkbenchPlugin
  readonly ownerLabel: string
  readonly admin: boolean
  readonly canEdit: boolean
  readonly mismatch: PluginVersionMismatch | undefined
  readonly busy: boolean
  readonly onAction: MouseEventHandler<HTMLButtonElement>
}) {
  const hover = useMarketHoverDetail()
  const detailFields = [
    { label: '类型', value: '插件' },
    { label: '来源', value: '元枢市场' },
    { label: '标识', value: plugin.id },
    { label: '插件标识', value: plugin.pluginKey },
    { label: '发布范围', value: plugin.scope === 'global' ? '平台全局' : '指定租户' },
    { label: '关联租户', value: ownerLabel },
    { label: '分类', value: plugin.category === '' ? '— — —' : plugin.category },
    { label: '发布状态', value: plugin.published ? '已发布' : '未发布' },
    { label: '版本范围', value: plugin.allowedVersionRange === '' ? '不限' : plugin.allowedVersionRange },
    { label: '必须启用', value: plugin.mandatory ? '是' : '否' },
    { label: '平台共享', value: plugin.platformShared ? '是' : '否' },
    ...(plugin.tenantEnabled === undefined ? [] : [{ label: '租户启用', value: plugin.tenantEnabled ? '已启用' : '未启用' }]),
    ...(mismatch === undefined ? [] : [
      { label: '本地版本', value: mismatch.localVersion },
      { label: '后台版本', value: mismatch.remoteVersion },
    ]),
  ]
  return <article ref={hover.cardRef} className={skillsCss.card} onMouseEnter={hover.show} onMouseLeave={hover.hide}
    onFocus={hover.show} onBlur={hover.hide}>
    <span className={skillsCss.cardTop}>
      <span className={`${skillsCss.tile} ${skillsCss.plugin}`} aria-hidden="true">
        <IconCordisPluginOutlineRegular size={22} />
      </span>
      <span className={skillsCss.nameWrap}>
        <span className={skillsCss.cardName}>{plugin.name}</span>
        <span className={skillsCss.badge}>{plugin.scope === 'global' ? '平台全局' : '指定租户'}</span>
        <span className={skillsCss.badge}>{plugin.published ? '已发布' : '未发布'}</span>
        {plugin.scope === 'tenant' && plugin.tenantEnabled !== undefined &&
          <span className={skillsCss.badge}>{plugin.tenantEnabled ? '租户已启用' : '租户未启用'}</span>}
        {plugin.mandatory && <span className={skillsCss.badge}>必须启用</span>}
        {plugin.platformShared && <span className={skillsCss.badge}>平台共享</span>}
      </span>
    </span>
    <span className={skillsCss.description}>{plugin.description || '— — —'}</span>
    <span className={skillsCss.chips}>
      <span className={skillsCss.chip}>关联租户 {ownerLabel}</span>
      <span className={skillsCss.chip}>{plugin.pluginKey}</span>
      <span className={skillsCss.chip}>分类 {plugin.category || '— — —'}</span>
      {plugin.allowedVersionRange !== '' &&
        <span className={skillsCss.chip}>版本范围 {plugin.allowedVersionRange}</span>}
    </span>
    {mismatch !== undefined && <VersionMismatchNotice
      title="版本不一致"
      localLabel="本地"
      localVersion={mismatch.localVersion}
      remoteLabel="后台"
      remoteVersion={mismatch.remoteVersion}
      actionLabel="下载新版本"
      actionData={{ action: 'download', id: plugin.id }}
      onAction={onAction}
      disabled={busy}
    />}
    <div className={css.cardActions}>
      <Button size="sm" variant="outline" data-action="details" data-id={plugin.id} onClick={onAction} disabled={busy}>版本管理</Button>
      {plugin.scope === 'tenant' && plugin.tenantEnabled !== undefined &&
        <Button size="sm" variant="outline" data-action="tenant" data-id={plugin.id} onClick={onAction} disabled={busy}>租户配置</Button>}
      {admin && <Button size="sm" variant="outline" data-action="upload" data-id={plugin.id} onClick={onAction} disabled={busy}>上传版本</Button>}
      {canEdit && <Button size="sm" variant="outline" data-action="edit" data-id={plugin.id} onClick={onAction} disabled={busy}>编辑</Button>}
      {admin && <Button size="sm" variant="outline" data-action="delete" data-id={plugin.id} onClick={onAction} disabled={busy}>删除</Button>}
    </div>
    <MarketHoverDetail open={hover.open} position={hover.position} tooltipRef={hover.tooltipRef}
      title={plugin.name} kindLabel="插件" description={plugin.description} fields={detailFields}
      hint="悬停查看插件详情；点击“版本管理”查看版本列表。" />
  </article>
}

/** 插件管理容器注入的状态与操作。 */
export interface PluginManagementProps {
  readonly result: PluginList | undefined
  readonly loading: boolean
  readonly notice: string | undefined
  readonly error: string | undefined
  readonly editor: PluginEditor | undefined
  readonly draft: PluginDraft
  readonly tenantOptions: TenantOptionsState
  readonly roleOptions: RoleOptionsState
  readonly activeTenantId: string
  readonly busy: boolean
  readonly detail: PluginDetail | undefined
  readonly versionMismatches?: Readonly<Record<string, PluginVersionMismatch>> | undefined
  readonly page: number
  readonly showBack?: boolean | undefined
  readonly emptyMessage?: string | undefined
  readonly onAction: MouseEventHandler<HTMLButtonElement>
  readonly onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => void
  readonly onClose: () => void
  readonly onCloseDetail: () => void
}

function editorTitle(editor: PluginEditor): string {
  switch (editor.kind) {
    case 'create': return '登记并上传插件'
    case 'edit': return '编辑插件信息'
    case 'upload': return '上传插件版本'
    case 'version': return '编辑版本 ' + editor.version.version
    case 'tenant': return '租户启用配置'
    case 'delete': return '删除插件'
    case 'deleteVersion': return '删除插件版本'
  }
}

/**
 * 渲染管理清单、详情、发布配置和上传表单。
 * @param props - 管理状态与统一事件处理器。
 * @returns 插件管理视图。
 */
export function PluginManagement(props: PluginManagementProps) {
  const { result, loading, notice, error, editor, draft, tenantOptions, roleOptions, activeTenantId, busy, detail,
    versionMismatches = {}, page, showBack, emptyMessage, onAction, onChange, onClose, onCloseDetail } = props
  const admin = result?.platformAdmin === true
  const deleting = editor?.kind === 'delete' || editor?.kind === 'deleteVersion'
  const deleteName = editor?.kind === 'delete' ? editor.plugin.name : editor?.kind === 'deleteVersion' ? editor.version.version : ''
  return <section className={css.manager} aria-label="后台插件管理">
    {showBack === true && <div className={css.toolbar}>
      <Button data-action="back" onClick={onAction} disabled={busy}>返回本机插件</Button>
      {admin && <div className={css.actions}>
        <Button data-action="create" onClick={onAction} disabled={busy}>登记并上传插件</Button>
      </div>}
    </div>}
    {editor === undefined && error !== undefined && <p role="alert">{error}</p>}
    {notice !== undefined && <p role="status">{notice}</p>}
    {loading && <div className={skillsCss.grid} role="status" aria-label="正在读取后台插件">
      <span className={css.skeletonCard} /><span className={css.skeletonCard} /><span className={css.skeletonCard} />
    </div>}
    {!loading && error === undefined && result?.list.length === 0 &&
      <p className={skillsCss.state}>{emptyMessage ?? '暂无记录。'}</p>}
    {!loading && error === undefined && (result?.list.length ?? 0) > 0 && <div className={skillsCss.grid}>
      {result?.list.map((plugin) => {
        const owner = plugin.ownerTenantId === undefined
          ? undefined
          : tenantOptions.tenants.find(option => option.id === plugin.ownerTenantId)
        const ownerLabel = plugin.scope === 'global'
          ? '平台全局'
          : owner === undefined
            ? (plugin.ownerTenantId === undefined ? '— — —' : `租户 #${plugin.ownerTenantId}`)
            : `${owner.name}${owner.code === '' ? '' : `（${owner.code}）`}`
        const canEdit = admin || (plugin.scope === 'tenant' && activeTenantId !== ''
          && plugin.ownerTenantId === activeTenantId)
        const mismatch = versionMismatches[plugin.id]
        return <PluginMarketCard key={plugin.id} plugin={plugin} ownerLabel={ownerLabel} admin={admin}
          canEdit={canEdit} mismatch={mismatch} busy={busy} onAction={onAction} />
      })}
    </div>}
    {result !== undefined && result.total > PLUGIN_PAGE_SIZE && <div className={css.pager}>
      <span className={css.hint}>共 {result.total} 个插件 · 第 {page} 页</span>
      <div className={css.actions}>
        <Button size="sm" variant="outline" data-action="previous" onClick={onAction}
          disabled={loading || busy || page <= 1}>上一页</Button>
        <Button size="sm" variant="outline" data-action="next" onClick={onAction}
          disabled={loading || busy || page * PLUGIN_PAGE_SIZE >= result.total}>下一页</Button>
      </div>
    </div>}
    {detail !== undefined && editor === undefined && <Modal open closeLabel="关闭" title={detail.plugin.name + ' · 版本管理'}
      onClose={onCloseDetail} maxWidth={720}>
      {error !== undefined && <p role="alert">{error}</p>}
      <div className={css.rows}>
        {detail.versions.length === 0 && <p className={css.hint}>暂无已上传版本</p>}
        {detail.versions.map(version => <article className={css.row} key={version.id}>
          <div className={css.info}><span className={css.name}>{version.version}</span><span>{version.filename}</span>
            <span>{version.published ? '已上架' : '未上架'} · {version.recommended ? '推荐版本' : '普通版本'}</span>
            <span>工作台兼容范围 {version.workbenchVersionRange || '不限'}</span><span>{version.releaseNotes || '— — —'}</span></div>
          {admin && <div className={css.actions}>
            <Button data-action="version" data-id={version.id} onClick={onAction} disabled={busy}>编辑发布状态</Button>
            <Button data-action="deleteVersion" data-id={version.id} onClick={onAction} disabled={busy}>删除版本</Button>
          </div>}
        </article>)}
      </div>
    </Modal>}
    {editor !== undefined && <Modal open closeLabel="关闭" title={editorTitle(editor)} onClose={onClose} maxWidth={640}
      footer={<><Button onClick={onClose} disabled={busy}>取消</Button>
        <Button data-action="submit" onClick={onAction} disabled={busy}>{busy ? '正在提交…' : deleting ? '确认删除' : '提交'}</Button></>}>
      {error !== undefined && <p role="alert">{error}</p>}
      {deleting ? <p>确认删除“{deleteName}”？删除后将停止分发。</p>
        : <PluginForm editor={editor} draft={draft} busy={busy} platformAdmin={admin} tenantOptions={tenantOptions}
          roleOptions={roleOptions} onChange={onChange} />}
    </Modal>}
  </section>
}
