/**
 * 个人中心页面容器：负责身份、岗位与权限快照的加载状态机。
 *
 * 唯一持有状态与副作用的客户端模块；展示组件只接收视图模型。
 */
import { useEffect, useMemo, useState } from 'react'
import type { ProfileSnapshot, ProfileSource } from './profile-model.ts'
import { buildProfileViewModel } from './profile-viewmodel.ts'
import { createLiveProfileSource } from './profile-source.ts'
import { ProfileView } from './components/ProfileView.tsx'
import { publicCenterCss as css } from '@deepseek-ai/dsh-yuanshu-platform-core/client'

/** 个人中心页面容器属性。 */
export interface ProfilePanelProps {
  readonly source?: ProfileSource | undefined
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'ready'; readonly snapshot: ProfileSnapshot }
  | { readonly kind: 'failure' }

/**
 * 渲染个人中心页面容器。
 * @param props - 可替换的数据源。
 * @returns 个人中心页面元素。
 */
export function ProfilePanel({ source }: ProfilePanelProps) {
  const [reloadToken, setReloadToken] = useState(0)
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    const runner = source ?? createLiveProfileSource()
    setLoad({ kind: 'loading' })
    void runner.load(controller.signal).then((snapshot) => {
      if (!controller.signal.aborted) setLoad({ kind: 'ready', snapshot })
    }, (error: unknown) => {
      if (controller.signal.aborted) return
      console.error('[yuanshu] public center profile load failed', error instanceof Error ? error.name : 'unknown error')
      setLoad({ kind: 'failure' })
    })
    return () => { controller.abort() }
  }, [source, reloadToken])

  const model = useMemo(
    () => load.kind === 'ready' ? buildProfileViewModel(load.snapshot) : undefined,
    [load],
  )

  return (
    <div className={css.root}>
      <div className={css.content}>
        {load.kind === 'loading' && <p className={css.placeholderState}>正在读取个人资料、岗位与权限……</p>}
        {load.kind === 'failure' && (
          <div className={css.failureState}>
            <p>个人中心数据读取失败，请重试或检查登录状态。</p>
            <button
              type="button"
              className={css.actionButton}
              onClick={() => { setReloadToken(value => value + 1) }}
            >
              重试
            </button>
          </div>
        )}
        {load.kind === 'ready' && model !== undefined && <ProfileView model={model} />}
      </div>
    </div>
  )
}
