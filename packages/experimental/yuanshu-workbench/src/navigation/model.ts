/** 工作台导航协议：只描述界面目标和回执，不承载业务写入或任意 URL。 */
import { z } from 'zod'

const key = z.string().regex(/^[a-z][a-z0-9-]{0,63}$/u)
/** 由当前可见界面发布的合法目标。 */
export const navigationTargetSchema = z.object({ id: key, title: z.string().min(1).max(120),
  tabs: z.array(z.object({ id: key, title: z.string().min(1).max(80) })).max(30).optional() }).strict()
/** 当前工作台可见导航快照，权限变化后由客户端重新发布。 */
export const navigationSnapshotSchema = z.object({ current: key,
  targets: z.array(navigationTargetSchema).max(100), blocked: z.boolean() }).strict()
/** 只接收已发布目标与正式项目编码，不接收地址或脚本。 */
export const navigationRequestSchema = z.object({ target: key, tab: key.optional(),
  projectCode: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u).optional() }).strict()
/** 客户端回执。 */
export const navigationReceiptSchema = z.object({ id: z.string().uuid(), state: z.enum(['completed', 'blocked', 'failed']),
  message: z.string().max(300) }).strict()
/** 导航目标。 */
export type NavigationTarget = z.infer<typeof navigationTargetSchema>
/** 工作台可见快照。 */
export type NavigationSnapshot = z.infer<typeof navigationSnapshotSchema>
/** 导航定位条件。 */
export type NavigationRequest = z.infer<typeof navigationRequestSchema>
/** 交给客户端执行的请求。 */
export interface NavigationCommand extends NavigationRequest { readonly id: string }
/** 导航结果只能由客户端确认后置为完成。 */
export interface NavigationReceipt { readonly id: string; readonly state: 'pending' | 'completed' | 'blocked' | 'failed'; readonly message: string }
