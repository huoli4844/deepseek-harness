/** YuanShu OEM branding, fetched through the same-origin workbench proxy. */
import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import type { WorkbenchT } from './page-api.ts'
import css from './OemBrand.module.css'
import platformLogo from '../assets/yuanshu-logo.svg'

/** 订阅当前界面语言所需的 locale 服务接口。 */
export interface OemBrandLocale {
  /** 当前语言快照。 */
  getSnapshot(): { readonly active: string }
  /** 订阅语言变化。 */
  subscribe(listener: () => void): () => void
}

/** 后台系统名称（去空白）到英文界面显示名的映射。 */
const OEM_NAME_EN = new Map<string, string>([
  ['元枢·AI智慧领域大脑', 'TokenPivot Partner (TPPR)'],
])

/** 后台返回其他中文系统名称时英文界面的显示名。 */
const OEM_NAME_EN_FALLBACK = 'TokenPivot Partner (TPPR)'

/**
 * 将后台系统名称按当前界面语言显示：中文界面保留原文，英文界面将后台中文名称映射为英文显示名。
 * @param name - 后台返回的系统名称。
 * @param active - 当前活动语言标识。
 * @returns 当前语言下展示的系统名称。
 */
export function localizeOemSystemName(name: string, active: string): string {
  if (!active.toLowerCase().startsWith('en')) return name
  const trimmed = name.trim()
  const mapped = OEM_NAME_EN.get(trimmed.replace(/\s+/gu, ''))
  if (mapped !== undefined) return mapped
  return /[\u4e00-\u9fff]/u.test(trimmed) ? OEM_NAME_EN_FALLBACK : trimmed
}

/** Resolved OEM brand identity. */
export interface OemBrand {
  /** Backend system name (first brand line). */
  systemName: string
  /** Same-origin proxy URL for the platform icon. */
  iconUrl: string
}

/** Same-origin proxy routes exposed by the yuanshu-workbench host plugin. */
const OEM_CONFIG_PATH = '/yuanshu-workbench/oem-configs'
const OEM_ICON_PATH = '/yuanshu-workbench/oem-configs/icon'

/** Document-title override event consumed by ui-layout's DocumentTitle. */
export const PRODUCT_TITLE_EVENT = 'dsh-product-title'

let cached: Promise<OemBrand | null> | undefined

/**
 * Fetch (and memoize) the OEM brand identity; resolves null when the proxy or
 * the backend is unavailable, so the shell keeps its built-in branding.
 */
export function loadOemBrand(): Promise<OemBrand | null> {
  cached ??= fetch(OEM_CONFIG_PATH, { headers: { accept: 'application/json' } })
    .then(async (response) => {
      if (!response.ok) return null
      const body: unknown = await response.json()
      if (typeof body !== 'object' || body === null) return null
      const systemName = (body as Record<string, unknown>)['system_name']
      return typeof systemName === 'string' && systemName !== ''
        ? { systemName, iconUrl: OEM_ICON_PATH }
        : null
    })
    .catch(() => null)
  return cached
}

/**
 * 侧栏和对话首页复用平台图标；云端图标不可用时使用随包平台图标。
 */
export function OemBrandMark({ size }: { size: number; fallback?: ReactNode }) {
  const [failed, setFailed] = useState(false)
  return (
    <img
      src={failed ? platformLogo : OEM_ICON_PATH}
      width={size}
      height={size}
      alt=""
      draggable={false}
      style={{ borderRadius: '25%', display: 'block' }}
      onError={() => { setFailed(true) }}
    />
  )
}

/**
 * Sidebar brand-name occupant: the backend system name on the first line and
 * the workbench label beneath it; falls back to the localized shell title
 * while unavailable.
 */
export function OemBrandName({ t, locale }: { readonly t: WorkbenchT; readonly locale: OemBrandLocale }) {
  const [brand, setBrand] = useState<OemBrand | null>(null)
  const active = useSyncExternalStore(
    listener => locale.subscribe(listener),
    () => locale.getSnapshot().active,
  )
  useEffect(() => {
    let live = true
    void loadOemBrand().then((resolved) => {
      if (live) setBrand(resolved)
    })
    return () => { live = false }
  }, [])
  if (brand === null) {
    return <span className={css.brandName}>{t('brand.fallback')}</span>
  }
  const name = localizeOemSystemName(brand.systemName, active)
  return (
    <span className={css.brandName} title={t('brand.title', { name })}>
      <span className={css.systemName}>{name}</span>
      <span className={css.workbenchLabel}>
        {t('brand.workbench')}
      </span>
    </span>
  )
}
