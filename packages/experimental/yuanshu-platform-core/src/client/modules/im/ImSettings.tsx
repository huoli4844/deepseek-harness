/** 聊天设置弹窗：配置聊天文件夹（桌面端下载的聊天文件静默落盘到这里，本地库只登记路径），纯组件。 */
import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { ClientRemote } from '@deepseek-ai/dsh-api-remotes/client'
import css from './chat.module.css'

interface Props {
  readonly open: boolean
  readonly folder: string
  readonly onFolder: (value: string) => void
  /** 宿主提供的原生目录选择；桌面端注入，Web 端缺省时隐藏选择按钮。 */
  readonly pickDirectory?: ClientRemote['directoryPicker'] | undefined
  readonly onClose: () => void
}

/**
 * 渲染聊天设置弹窗；文件夹为空时回落到系统下载目录。
 * @param props - 当前配置与回调。
 * @returns 弹窗节点。
 */
export function ImSettings(props: Props) {
  const [draft, setDraft] = useState(props.folder)
  const [picking, setPicking] = useState(false)
  // 仅在弹窗打开时同步已配置值，避免输入过程中被 props 回流打断。
  useEffect(() => {
    if (props.open) setDraft(props.folder)
  }, [props.open])
  const apply = useCallback((value: string) => {
    const trimmed = value.trim()
    setDraft(trimmed)
    props.onFolder(trimmed)
  }, [props.onFolder])
  const reset = useCallback(() => { apply('') }, [apply])
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => { apply(event.target.value) }, [apply])
  const browse = useCallback(() => {
    const picker = props.pickDirectory
    if (picker === undefined || picking) return
    setPicking(true)
    void picker.pick().then((result) => {
      setPicking(false)
      if (result.ok && result.value !== null) apply(result.value)
    }, () => {
      setPicking(false)
    })
  }, [props.pickDirectory, picking, apply])
  return <Modal open={props.open} onClose={props.onClose} title="聊天设置" closeLabel="关闭" maxWidth={520}
    footer={<>
      <Button variant="outline" onClick={reset}>恢复默认</Button>
      <Button variant="primary" onClick={props.onClose}>完成</Button>
    </>}>
    <div className={css.settingsBody}>
      <label className={css.settingsField}>聊天文件夹
        <span className={css.settingsRow}>
          <input type="text" placeholder="例如：/Users/jason/Documents/聊天文件" aria-label="聊天文件夹路径"
            value={draft} onChange={change} />
          {props.pickDirectory !== undefined && <Button variant="outline" disabled={picking}
            onClick={browse}>{picking ? '选择中…' : '选择文件夹'}</Button>}
        </span>
      </label>
      <p className={css.settingsHint}>桌面端下载的聊天文件会自动保存到该文件夹（留空则存入系统下载目录），保存后立即生效。</p>
      <p className={css.settingsHint}>本地数据库只记录文件的保存路径，不保存文件内容；网页端仍走浏览器下载，不登记路径。</p>
    </div>
  </Modal>
}
