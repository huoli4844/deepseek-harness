/** 登录页 OEM 公开配置：品牌名、登录页标题与轮播文案，全部来自后台公开接口。 */

/** 轮播一页：对应后台 carousels 的 slide_index / tag / title / description。 */
export interface OemCarouselSlide {
  readonly slide_index: number
  readonly tag: string
  readonly title: string
  readonly description: string
}

/** 后台公开配置（/api/v1/oem-configs/public）。 */
export interface OemPublicConfig {
  readonly system_name?: string
  readonly system_icon?: string
  readonly login_tag?: string
  readonly login_title?: string
  readonly copyright_text?: string
  readonly carousels?: readonly OemCarouselSlide[]
}

/** 登录页轮播在后台无配置时的兜底，避免接口不可用时左侧空白。 */
export const FALLBACK_SLIDES: readonly OemCarouselSlide[] = [
  { slide_index: 1, tag: '元枢 · 工作台', title: '让业务角色带着证据完成工作', description: '项目、采购与客户关系共用一套工作台，每一次结论都能追溯到知识来源。' },
]

/** 公开配置读取函数签名（与 axios instance.get 兼容）。 */
export type OemConfigFetcher = (
  url: string,
  config?: { readonly params?: { readonly tenant_code: string } },
) => Promise<{ readonly data: OemPublicConfig | undefined }>

/** 拉取公开配置；带租户时为该租户的配置，否则为默认配置。 */
export async function fetchOemPublicConfig(fetcher: OemConfigFetcher, tenantCode: string): Promise<OemPublicConfig> {
  const code = tenantCode.trim()
  const { data } = await fetcher('/oem-configs/public', code === '' ? undefined : { params: { tenant_code: code } })
  return data ?? {}
}

/** 规范轮播顺序并过滤空项；后台无轮播或接口失败时回落本地文案。 */
export function normalizeSlides(carousels: readonly OemCarouselSlide[] | undefined): readonly OemCarouselSlide[] {
  const list = [...(carousels ?? [])].filter(item => Number.isFinite(item.slide_index))
  if (list.length === 0) return FALLBACK_SLIDES
  return list.sort((a, b) => a.slide_index - b.slide_index)
}

/** 系统图标地址：file: 引用、相对地址或与后台同源的地址走公开图标接口，否则视为可直接访问的图片地址。 */
export function resolveSystemIcon(systemIcon: string | undefined, tenantCode: string, apiOrigin: string): string {
  const value = (systemIcon ?? '').trim()
  if (value === '') return ''
  const query = tenantCode.trim() === '' ? '' : `?tenant_code=${encodeURIComponent(tenantCode.trim())}`
  const iconUrl = `${apiOrigin}/api/v1/oem-configs/public/icon${query}`
  const direct = value.startsWith('http://') || value.startsWith('https://') || value.startsWith('data:')
  return direct && !value.startsWith(apiOrigin) ? value : iconUrl
}
