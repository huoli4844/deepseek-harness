/** 组织架构树搜索过滤：保留匹配节点、其祖先路径，并在部门匹配时展示完整子树。 */
import type { OrganizationTreeNodeModel } from './organization-viewmodel.ts'

/**
 * 按关键词过滤组织树节点。
 * @param nodes - 完整组织树根节点。
 * @param keyword - 搜索关键词；为空时原样返回。
 * @returns 过滤后的组织树根节点。
 */
export function filterOrganizationTree(
  nodes: readonly OrganizationTreeNodeModel[],
  keyword: string,
): readonly OrganizationTreeNodeModel[] {
  const term = keyword.trim().toLocaleLowerCase()
  if (term === '') return nodes
  const filterNode = (node: OrganizationTreeNodeModel): OrganizationTreeNodeModel | undefined => {
    const matched = node.searchText.includes(term)
    if (node.kind !== 'member' && matched) return node
    if (node.kind === 'member') return matched ? node : undefined
    const children = node.children.flatMap((child) => {
      const hit = filterNode(child)
      return hit === undefined ? [] : [hit]
    })
    if (children.length === 0) return undefined
    return { ...node, children }
  }
  return nodes.flatMap((node) => {
    const hit = filterNode(node)
    return hit === undefined ? [] : [hit]
  })
}
