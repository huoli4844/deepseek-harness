/** 插件管理写入编排，登记成功后立即记录标识，避免上传失败时重复建档。 */
import type { PluginDraft, PluginEditor } from './plugin-model.ts'
import { pluginFieldsFromDraft, pluginInputFromDraft, pluginRoleInputFromDraft, versionInputFromDraft } from './plugin-viewmodel.ts'
import { createWorkbenchPlugin, deleteWorkbenchPlugin, deleteWorkbenchPluginVersion, saveWorkbenchPluginRoles,
  updatePluginTenantSettings, updateWorkbenchPlugin, updateWorkbenchPluginVersion, uploadWorkbenchPluginVersion } from './plugin-source.ts'

/** 登记插件并记录可重试的后台标识。 */
async function createAndRecordPlugin(draft: PluginDraft, onCreated: (id: string) => void, signal: AbortSignal): Promise<string> {
  const id = await createWorkbenchPlugin(pluginInputFromDraft(draft), signal)
  onCreated(id)
  return id
}

/**
 * 执行当前确认的写入操作。
 * @param editor - 已确认的操作目标。
 * @param draft - 已校验的完整表单。
 * @param onCreated - 插件登记成功时记录 ID。
 * @param signal - 操作取消信号。
 * @returns 后台写入全部成功后完成。
 */
export async function executePluginOperation(editor: PluginEditor, draft: PluginDraft,
  onCreated: (id: string) => void, signal: AbortSignal): Promise<void> {
  switch (editor.kind) {
    case 'delete':
      await deleteWorkbenchPlugin(editor.plugin.id, signal)
      return
    case 'deleteVersion':
      await deleteWorkbenchPluginVersion(editor.plugin.id, editor.version.id, signal)
      return
    case 'edit':
      await updateWorkbenchPlugin(editor.plugin.id, pluginFieldsFromDraft(draft), signal)
      return
    case 'tenant':
      await updatePluginTenantSettings(editor.plugin.id, draft.tenantEnabled, draft.allowedVersionRange.trim(), signal)
      return
    case 'version':
      await updateWorkbenchPluginVersion(editor.plugin.id, editor.version.id, {
        version: editor.version.version, workbenchVersionRange: draft.workbenchVersionRange.trim(), releaseNotes: draft.releaseNotes.trim(),
        published: draft.versionPublished, recommended: draft.recommended,
      }, signal)
      return
    case 'create': {
      const input = versionInputFromDraft(draft)
      if (input === undefined) throw new Error('版本上传表单不完整')
      const id = editor.createdId ?? await createAndRecordPlugin(draft, onCreated, signal)
      if (editor.createdId !== undefined) {
        await updateWorkbenchPlugin(id, pluginFieldsFromDraft(draft), signal)
      }
      await saveWorkbenchPluginRoles(id, pluginRoleInputFromDraft(draft), signal)
      await uploadWorkbenchPluginVersion(id, input, signal)
      return
    }
    case 'upload': {
      const input = versionInputFromDraft(draft)
      if (input === undefined) throw new Error('版本上传表单不完整')
      const id = editor.plugin.id
      await uploadWorkbenchPluginVersion(id, input, signal)
      return
    }
  }
}
