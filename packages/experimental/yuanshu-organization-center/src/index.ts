/** 组织架构宿主入口；页面数据复用元枢工作台既有授权代理，不新增写路由。 */
export const name = 'yuanshu-organization-center'

/** 宿主侧不注册额外服务或路由，页面仅在客户端读取同源只读代理。 */
export function apply(): void {}
