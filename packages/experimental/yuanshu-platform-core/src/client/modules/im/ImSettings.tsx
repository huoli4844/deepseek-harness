/** 聊天设置弹窗：配置聊天文件夹（桌面端下载的聊天文件静默落盘到这里，本地库只登记路径），纯组件。 */
import { useCallback, useEffect, useState } from 'react'
import type { ChangeEvent } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import css from './chat.module.css'

interface Props {
  readonly open: boolean
  readonly folder: string
  readonly onFolder: (value: string) => void
  readonly onClose: () => void
}

/**
 * 渲染聊天设置弹窗；文件夹为空时回落到系统下载目录。
 * @param props - 当前配置与回调。
 * @returns 弹窗节点。
 */
export function ImSettings(props: Props) {
  const [draft, setDraft] = useState(props.folder)
  useEffect(() => {
    if (props.open) setDraft(props.folder)
  }, [props.open, props.folder])
  const apply = useCallback((value: string) => {
    const trimmed = value.trim()
    setDraft(trimmed)
    props.onFolder(trimmed)
  }, [props.onFolder])
  const reset = useCallback(() => { apply('') }, [apply])
  const change = useCallback((event: ChangeEvent<HTMLInputElement>) => { apply(event.target.value) }, [apply])
  return <Modal open={props.open} onClose={props.onClose} title="聊天设置" closeLabel="关闭" maxWidth={520}
    footer={<>
      <Button variant="outline" onClick={reset}>恢复默认</Button>
      <Button variant="primary" onClick={props.onClose}>完成</Button>
    </>}>
    <div className={css.settingsBody}>
      <label className={css.settingsField}>聊天文件夹
        <input type="text" placeholder="例如：/Users/jason/Documents/聊天文件" aria-label="聊天文件夹路径"
          value={draft} onChange={change} />
      </label>
      <p className={css.settingsHint}>桌面端下载的聊天文件会自动保存到该文件夹（留空则存入系统下载目录），保存后立即生效。</p>
      <p className={css.settingsHint}>本地数据库只记录文件的保存路径，不保存文件内容；网页端仍走浏览器下载，不登记路径。</p>
    </div>
  </Modal>
}
