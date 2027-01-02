/**
 * 组织架构树展示组件：渲染部门、人员与未匹配到部门根节点，支持逐级展开与选中。
 *
 * 纯展示组件，只消费视图模型和注入选择回调；不请求数据、不持有业务规则。
 */
import { useState } from 'react'
import { IconChevronRightOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  OrganizationSelection,
  OrganizationTreeNodeModel,
  OrganizationViewModel,
} from '../organization-viewmodel.ts'
import { InfoField, publicCenterCss as css, SectionCard, SectionNotice } from '@deepseek-ai/dsh-yuanshu-platform-core/client'
import { OrgAvatar } from './OrgAvatar.tsx'

/** 组织架构树展示属性。 */
export interface OrganizationTreeProps {
  readonly model: OrganizationViewModel
  readonly keyword: string
  readonly onKeywordChange: (value: string) => void
  readonly onSelect: (selection: OrganizationSelection) => void
}

/**
 * 渲染组织架构树区块，支持关键词快速搜索、逐级展开与节点选择。
 * @param props - 组织架构视图模型、搜索关键词与选择回调。
 * @returns 组织架构树区块元素。
 */
export function OrganizationTree({ model, keyword, onKeywordChange, onSelect }: OrganizationTreeProps) {
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(() => new Set())
  const tree = model.tree
  const searching = keyword.trim() !== ''
  const toggle = (key: string): void => {
    setExpandedKeys((previous) => {
      const next = new Set(previous)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }
  /** 双击父节点时展开：已展开则保持，不因双击收起，避免双击切换造成一闪即逝。 */
  const expand = (key: string): void => {
    setExpandedKeys((previous) => {
      if (previous.has(key)) return previous
      const next = new Set(previous)
      next.add(key)
      return next
    })
  }
  const renderNode = (node: OrganizationTreeNodeModel) => {
    const hasChildren = node.hasChildren && node.children.length > 0
    const expanded = searching || expandedKeys.has(node.key)
    return (
      <li key={node.key} className={css.treeItem}>
        <div className={css.treeRow}>
          {hasChildren && !searching
            ? (
              <button
                type="button"
                className={css.treeToggle}
                aria-label={`${expanded ? '收起' : '展开'} ${node.name}`}
                aria-expanded={expanded}
                onClick={() => { toggle(node.key) }}
              >
                <IconChevronRightOutlineRegular size={14} aria-hidden />
              </button>
            )
            : <span className={css.treeToggleSpacer} aria-hidden />}
          <button
            type="button"
            className={css.treeButton}
            data-kind={node.kind}
            aria-pressed={tree.selectedKey === node.key}
            onClick={() => { onSelect(node.selection) }}
            onDoubleClick={() => {
              if (hasChildren) expand(node.key)
            }}
          >
            {node.kind === 'member' && <OrgAvatar name={node.name} src={node.avatar} />}
            <span className={css.treeName}>{node.name}</span>
            {node.meta !== undefined && <span className={css.treeCount}>{node.meta}</span>}
          </button>
        </div>
        {hasChildren && expanded && (
          <ul className={css.treeChildren} role="group" aria-label={`${node.name} 下级节点`}>
            {node.children.map(renderNode)}
          </ul>
        )}
      </li>
    )
  }
  return (
    <SectionCard
      title="组织架构"
      note="展示部门、人员与未匹配到部门的根节点；部门人数包含全部下级部门，人员节点可查看属性。"
      className={css.orgTreePanel}
    >
      <div className={css.orgSearch}>
        <input
          className={css.searchInput}
          type="search"
          value={keyword}
          placeholder="搜索部门、人员或账号"
          aria-label="搜索组织架构"
          disabled={tree.state !== 'ready'}
          onChange={(event) => { onKeywordChange(event.target.value) }}
        />
        {keyword !== '' && (
          <button type="button" className={css.actionButton} onClick={() => { onKeywordChange('') }}>清空</button>
        )}
      </div>
      {tree.state !== 'ready'
        ? <SectionNotice state={tree.state} what="组织架构" />
        : (
          <div className={`${css.stackTight} ${css.orgTreeContent}`}>
            {tree.directoryState !== 'ready' && (
              <SectionNotice state={tree.directoryState} what="组织成员" />
            )}
            {tree.nodes.length === 0
              ? (
                searching
                  ? <p className={css.hint}>未找到匹配的部门或人员</p>
                  : (
                    <dl className={css.fieldList}>
                      <InfoField label="组织架构" field={tree.placeholder} />
                    </dl>
                  )
              )
              : <ul className={css.treeList} aria-label="组织架构树">{tree.nodes.map(renderNode)}</ul>}
          </div>
        )}
    </SectionCard>
  )
}
