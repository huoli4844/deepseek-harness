/** 项目阶段到 SOP 完成节点的映射：只标识已确认走过的环节。 */
import { expect, it } from 'vitest'
import type { ProjectCardData } from '../src/client/modules/platform-home/ProjectCardList.tsx'
import { completedProjectSopStages } from '../src/client/modules/project-sop/project-sop-progress.ts'

function card(stage: string, status = 'active'): ProjectCardData {
  return { code: 'P', name: '项目', stage, status }
}

it('没有选中项目或项目仍为草稿时不标记完成', () => {
  expect([...completedProjectSopStages(undefined)]).toEqual([])
  expect([...completedProjectSopStages(card('design', 'draft'))]).toEqual([])
})

it('执行阶段只确认需求、立项和设计已完成', () => {
  expect([...completedProjectSopStages(card('execution'))]).toEqual(['requirements', 'initiation', 'design'])
})

it('验收和结项阶段按已进入的阶段标记，复盘不自动完成', () => {
  expect([...completedProjectSopStages(card('acceptance'))]).toEqual([
    'requirements', 'initiation', 'design', 'procurement', 'production', 'delivery',
  ])
  expect([...completedProjectSopStages(card('closure', 'closed'))]).toEqual([
    'requirements', 'initiation', 'design', 'procurement', 'production', 'delivery', 'acceptance', 'closure',
  ])
})

it('未知阶段不推断完成状态', () => {
  expect([...completedProjectSopStages(card('unknown'))]).toEqual([])
})
