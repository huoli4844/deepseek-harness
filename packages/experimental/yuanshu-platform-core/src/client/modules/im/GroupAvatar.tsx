/** 群聊聚合头像：微信式成员头像九宫格拼图，成员列表懒加载并按会话缓存。 */
import { useEffect, useState } from 'react'
import type { Person, Room } from './model.ts'
import { avatarUrl } from './Avatar.tsx'
import css from './chat.module.css'

/** 已拉取过的群成员缓存；键带 revision，群成员变动后自然失效。 */
const memberCache = new Map<string, readonly Person[]>()

/** 无头像成员的瓷砖底色，按名字散列取色保证同一人颜色稳定。 */
const TILE_COLORS = ['#7f9ad6', '#8fbf8f', '#d6a97f', '#c98fc9', '#7fbcc9', '#d68f9a', '#a9b47f', '#9a8fd6']

/** 成员瓷砖底色：名字字符码求和散列到调色板。 */
function tileColor(name: string) {
  let sum = 0
  for (const ch of name) sum += ch.codePointAt(0) ?? 0
  return TILE_COLORS[sum % TILE_COLORS.length]
}

interface Props {
  readonly room: Room
  /** 拉取群成员列表；实现方应自行处理取消与失败。 */
  readonly load: (room: Room) => Promise<readonly Person[]>
}

/** 格位坐标：gridColumn 定位串（支持 span）；undefined 表示按网格自动流式排布。 */
type Cell = string | undefined

/** 聚合头像布局：成员最多取 9 块；1 人单块、2/4 人两列、3 人三角形（上1居中下2）、其余三列。 */
export function groupLayout(members: readonly Person[])
  : { tiles: readonly Person[]; cols: number; cells: readonly Cell[] } {
  const tiles = members.slice(0, 9)
  const count = tiles.length
  if (count === 3) return { tiles, cols: 4, cells: ['2 / 4', '1 / 3', '3 / 5'] }
  const cols = count <= 1 ? 1 : count === 2 || count === 4 ? 2 : 3
  return { tiles, cols, cells: tiles.map(() => undefined) }
}

/**
 * 渲染群聊聚合头像：成员头像最多九宫格，无头像成员回退首字瓷砖，加载中回退群名首字。
 * @param props - 会话与成员加载回调。
 * @returns 聚合头像节点。
 */
export function GroupAvatar(props: Props) {
  const key = `${props.room.id}:${props.room.revision}`
  const [members, setMembers] = useState<readonly Person[]>(() => memberCache.get(key) ?? [])
  useEffect(() => {
    let alive = true
    setMembers(memberCache.get(key) ?? [])
    const cached = memberCache.get(key)
    if (cached !== undefined) return
    props.load(props.room).then((rows) => {
      memberCache.set(key, rows)
      if (alive) setMembers(rows)
    }, () => {})
    return () => { alive = false }
  }, [key, props.room, props.load])
  const { tiles, cols, cells } = groupLayout(members)
  if (tiles.length === 0) return <span className={css.avatar} aria-hidden>{props.room.name.trim().slice(0, 1) || '？'}</span>
  return <span className={css.groupAvatar} role="img"
    aria-label={`群聊 ${props.room.name} 成员头像`}
    style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridAutoRows: '1fr' }}>
    {tiles.map((member, at) => {
      const place = cells[at] === undefined ? undefined : { gridColumn: cells[at], gridRow: at === 0 ? 1 : 2 }
      const url = avatarUrl(member.avatar)
      return <span key={member.id} className={css.groupTile}
        style={{ ...(url === '' ? { background: tileColor(member.name) } : {}), ...place }}>
        {url === ''
          ? member.name.trim().slice(0, 1) || '？'
          : <img className={css.groupTileImg} src={url} alt="" onError={(e) => { e.currentTarget.style.display = 'none' }} />}
      </span>
    })}
  </span>
}

/** 清空聚合头像成员缓存，供测试隔离使用。 */
export function clearGroupAvatarCache() {
  memberCache.clear()
}
