/** 航宇待办面板的只读客户端模型；不依赖网络或界面。 */

/** 一条由航宇插件 Host 提供的待办。 */
export interface HangyuTodoItem {
  readonly priority?: 'P0' | 'P1' | 'P2' | 'P3' | '高' | '中' | '低' | null
  readonly id: string
  readonly title: string
  readonly dueAt: string | null
  readonly note: string | null
  readonly done: boolean
  readonly remindedAt: string | null
  readonly createdAt: string
  readonly updatedAt: string
}

/** 面板可提交的待办修改。 */
export interface HangyuTodoPatch {
  readonly priority?: Exclude<HangyuTodoItem['priority'], undefined>
  readonly title?: string
  readonly note?: string | null
  readonly dueAt?: string | null
  readonly done?: boolean
  readonly reminded?: boolean
}

/** 客户端筛选与排序，仅作用于当前员工的完整清单。 */
export interface Selection {
  readonly status?: string
  readonly kind?: string
  readonly sort?: 'title' | 'kind' | 'status' | 'dueAt' | 'updatedAt' | 'priority'
  readonly descending?: boolean
}
