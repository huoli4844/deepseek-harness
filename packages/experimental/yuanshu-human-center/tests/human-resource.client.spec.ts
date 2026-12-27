/** 人力单据资源投影：校验 schema 解析、字典翻译与摘要卡片。 */
import { expect, it } from 'vitest'
import { HR_RESOURCE_GROUPS } from '../src/client/modules/human-center/hr-resource-model.ts'
import { hrResourceCards, parseHrSchemaMap } from '../src/client/modules/human-center/hr-resource-viewmodel.ts'

it('业务域分组按统一生命周期划分，岗位薪酬带宽归属组织与编制', () => {
  expect(HR_RESOURCE_GROUPS.map(group => group.tab))
    .toEqual(['organization', 'recruit', 'employee', 'performance', 'payroll', 'exit'])
  expect(HR_RESOURCE_GROUPS.map(group => group.label))
    .toEqual(['组织与编制', '招聘与配置', '员工全生命周期', '绩效与培养', '薪酬核算', '离职与交接'])
  const organization = HR_RESOURCE_GROUPS.find(group => group.tab === 'organization')
  expect(organization?.defaultResource).toBe('salary-bands')
  expect(organization?.resources.map(item => item.id)).toEqual(['salary-bands'])
  const recruit = HR_RESOURCE_GROUPS.find(group => group.tab === 'recruit')
  expect(recruit?.resources.map(item => item.id)).toEqual([
    'candidates', 'applications', 'interviews', 'offers', 'onboarding-requests', 'recruitment-stages',
    'candidate-categories', 'candidate-category-members', 'candidate-communications',
    'candidate-privacy-requests', 'candidate-exports',
  ])
  expect(recruit?.primary).toEqual(['onboarding-requests', 'candidates', 'applications', 'interviews', 'offers'])
  const employee = HR_RESOURCE_GROUPS.find(group => group.tab === 'employee')
  expect(employee?.defaultResource).toBe('members')
  expect(employee?.primary).toEqual(['members', 'contracts', 'probation-reviews', 'employee-changes'])
  expect(employee?.resources.map(item => item.id)).toEqual([
    'members', 'lifecycle', 'assignments', 'onboarding-tasks', 'onboarding-templates',
    'onboarding-verifications', 'onboarding-responsibilities', 'onboarding-goals', 'onboarding-handovers',
    'medical-checks', 'background-checks', 'background-report-access', 'contracts',
    'probation-reviews', 'probation-goal-scores', 'employee-changes',
  ])
  const performance = HR_RESOURCE_GROUPS.find(group => group.tab === 'performance')
  expect(performance?.resources.map(item => item.id)).toEqual([
    'performance-results', 'performance-appeals', 'performance-cycles', 'performance-goals',
    'performance-rubrics', 'performance-rubric-items',
    'performance-assignments', 'performance-scores', 'performance-score-dimensions',
    'improvement-plans', 'improvement-tasks', 'performance-recoveries',
    'training-courses', 'training-assignments', 'training-records', 'succession-plans',
    'annual-plans', 'annual-plan-items',
  ])
  expect(performance?.subgroups?.map(group => group.label)).toEqual(['目标与评分', '结果与申诉', '改进与补救', '培养与继任'])
  expect(new Set(performance?.subgroups?.flatMap(group => group.resources)).size)
    .toBe(performance?.resources.length)
  expect(performance?.subgroups?.flatMap(group => group.resources).sort())
    .toEqual(performance?.resources.map(item => item.id).sort())
})

it('从 schema 生成摘要卡片并翻译字典枚举与引用中文名', () => {
  const parsed = parseHrSchemaMap({
    contracts: {
      title: '劳动合同', description: '合同台账', status_field: 'status',
      states: ['ACTIVE', 'OVERDUE'],
      status_labels: [{ value: 'ACTIVE', label: '生效中' }, { value: 'OVERDUE', label: '已到期' }],
      field_defs: [
        { name: 'contract_no', title: '合同编号', type: 'string' },
        { name: 'employee_id', title: '员工', type: 'integer' },
        { name: 'contract_type', title: '合同类型', type: 'string', enum: [{ value: 'FIXED_TERM', label: '固定期限' }] },
        { name: 'status', title: '状态', type: 'string' },
      ],
    },
  })
  const contracts = parsed.contracts
  expect(contracts).toBeDefined()
  if (contracts === undefined) return
  expect(contracts.fields.find(field => field.name === 'contract_no')?.required).toBe(false)
  expect(contracts.fields.find(field => field.name === 'contract_type')?.options)
    .toEqual([{ value: 'FIXED_TERM', label: '固定期限' }])
  const model = hrResourceCards(contracts, [
    { id: 7, contract_no: 'HT-1', employee_id: 9, contract_type: 'FIXED_TERM', status: 'ACTIVE', _reference_labels: { employee_id: '张三' } },
  ])
  const card = model.cards[0]
  expect(card?.heading).toBe('HT-1')
  expect(card?.statusLabel).toBe('生效中')
  expect(card?.fields).toEqual([
    { label: '员工', value: '张三' },
    { label: '合同类型', value: '固定期限' },
  ])
  expect(card?.listFields).toEqual([{ label: '员工', value: '张三' }])
  expect(model.statusOptions).toEqual([
    { value: '', label: '全部状态' }, { value: 'ACTIVE', label: '生效中' }, { value: 'OVERDUE', label: '已到期' },
  ])
})

it('列表摘要只保留人员、部门与岗位，其他字段留在详情字段中', () => {
  const parsed = parseHrSchemaMap({
    'employee-changes': {
      title: '员工变动', description: '', status_field: 'approval_status', states: [],
      field_defs: [
        { name: 'change_no', title: '变动编号', type: 'string' },
        { name: 'employee_id', title: '员工', type: 'integer', reference: { domain: 'members' } },
        { name: 'change_type', title: '变动类型', type: 'string' },
        { name: 'target_department_id', title: '调入部门', type: 'integer', reference: { domain: 'departments' } },
        { name: 'target_position_id', title: '拟任岗位', type: 'integer', reference: { domain: 'sys_positions' } },
        { name: 'effective_date', title: '生效日期', type: 'string' },
      ],
    },
  })
  const schema = parsed['employee-changes']
  expect(schema).toBeDefined()
  if (schema === undefined) return
  const card = hrResourceCards(schema, [{
    id: 1, change_no: 'BD-1', employee_id: 8, change_type: 'TRANSFER', target_department_id: 2,
    target_position_id: 3, effective_date: '2026-12-01',
    _reference_labels: { employee_id: '张三', target_department_id: '质量部', target_position_id: '质量工程师' },
  }]).cards[0]
  expect(card?.heading).toBe('BD-1')
  expect(card?.listFields).toEqual([
    { label: '员工', value: '张三' },
    { label: '调入部门', value: '质量部' },
    { label: '拟任岗位', value: '质量工程师' },
  ])
  expect(card?.fields.map(field => field.label)).toContain('变动类型')
})

it('工序工价以工序编码作为标题，不以版本号 1 命名记录', () => {
  const parsed = parseHrSchemaMap({
    'payroll-rates': {
      title: '工序工价', description: '', status_field: 'status', states: [], field_defs: [
        { name: 'process_code', title: '工序编码', type: 'string' },
        { name: 'version_no', title: '版本号', type: 'integer' },
        { name: 'pricing_mode', title: '计价方式', type: 'string' },
        { name: 'effective_from', title: '生效日期', type: 'string' },
        { name: 'effective_to', title: '失效日期', type: 'string' },
        { name: 'unit_rate_cents', title: '工价（分）', type: 'integer' },
      ],
    },
  })
  const schema = parsed['payroll-rates']
  expect(schema).toBeDefined()
  if (schema === undefined) return
  const card = hrResourceCards(schema, [{
    id: 1, process_code: 'DEMO-PROC', version_no: 1, pricing_mode: 'TIERED',
    effective_from: '2026-10-30', effective_to: '2027-09-25', unit_rate_cents: 130,
  }]).cards[0]
  expect(card?.heading).toBe('DEMO-PROC')
  expect(card?.fields.find(field => field.label === '工价')?.value).toBe('1.30 元')
})

it('金额字段以元展示，工资批次列表摘要展示工资月份与批次类型', () => {
  const parsed = parseHrSchemaMap({
    'payroll-runs': {
      title: '工资批次', description: '', status_field: 'status', states: [],
      fields: ['period', 'run_no', 'run_type', 'status'],
      field_defs: [
        { name: 'period', title: '工资月份', type: 'string', widget: 'month' },
        { name: 'run_no', title: '工资批次编号', type: 'string', widget: 'input' },
        { name: 'run_type', title: '工资批次类型', type: 'string', widget: 'select',
          enum: [{ value: 'MONTHLY', label: '月度工资' }] },
        { name: 'status', title: '状态', type: 'string', widget: 'select' },
      ],
    },
  })
  const schema = parsed['payroll-runs']
  expect(schema).toBeDefined()
  if (schema === undefined) return
  const card = hrResourceCards(schema, [{
    id: 1, period: '2026-10', run_no: 'D-PAY-202610', run_type: 'MONTHLY', status: 'DRAFT',
  }]).cards[0]
  expect(card?.heading).toBe('D-PAY-202610')
  expect(card?.listFields).toEqual([
    { label: '工资月份', value: '2026-10' },
    { label: '工资批次类型', value: '月度工资' },
  ])
})

it('岗位薪酬带宽无人员与部门字段时，列表摘要退回展示岗位职级与生效日期', () => {
  const parsed = parseHrSchemaMap({
    'salary-bands': {
      title: '岗位薪酬带宽', description: '', status_field: 'status', states: [],
      field_defs: [
        { name: 'position_id', title: '岗位', type: 'integer', reference: { domain: 'sys_positions' } },
        { name: 'job_grade', title: '岗位职级', type: 'string', reference: { domain: 'sys_job_grades' } },
        { name: 'minimum_cents', title: '月薪下限（分）', type: 'integer', widget: 'number' },
        { name: 'effective_from', title: '生效日期', type: 'string', format: 'date' },
      ],
    },
  })
  const schema = parsed['salary-bands']
  expect(schema).toBeDefined()
  if (schema === undefined) return
  const cards = hrResourceCards(schema, [{
    id: 34, position_id: 105, job_grade: 'D-G3', minimum_cents: 1800000, effective_from: '2026-01-01',
    _reference_labels: { position_id: 'pos_quality_engineer · 质量工程师', job_grade: 'D-G3 · D-高级' },
  }]).cards
  expect(cards[0]?.heading).toBe('pos_quality_engineer · 质量工程师')
  expect(cards[0]?.listFields).toEqual([
    { label: '岗位职级', value: 'D-G3 · D-高级' },
    { label: '生效日期', value: '2026-01-01' },
  ])
  expect(cards[0]?.fields).toContainEqual({ label: '月薪下限', value: '18,000.00 元' })
})

it('schema 缺失时只展示记录键与值，不把空值显示为零', () => {
  const model = hrResourceCards(undefined, [{ id: 1, name: '测试', count: 0, empty: null }])
  expect(model.cards[0]?.heading).toBe('记录 #1')
  expect(model.cards[0]?.fields).toEqual([{ label: 'name', value: '测试' }, { label: 'count', value: '0' }])
  expect(model.statusOptions).toEqual([])
})

it('员工主档补充展示列表返回的姓名与当前部门只读字段', () => {
  const parsed = parseHrSchemaMap({
    members: {
      title: '员工主档', description: '', status_field: 'status',
      fields: ['employee_no', 'joined_on'],
      field_defs: [
        { name: 'employee_no', title: '工号', type: 'string' },
        { name: 'joined_on', title: '入职日期', type: 'string' },
      ],
    },
  })
  const schema = parsed.members
  expect(schema).toBeDefined()
  if (schema === undefined) return
  expect(schema.fields.find(field => field.name === 'nickname')?.writable).toBe(false)
  const card = hrResourceCards(schema, [{ id: 12, nickname: '少仕管理员用户', department_name: '管理中心', employee_no: null }]).cards[0]
  expect(card?.heading).toBe('少仕管理员用户')
  expect(card?.fields).toContainEqual({ label: '当前部门', value: '管理中心' })
  expect(card?.listFields).toEqual([{ label: '当前部门', value: '管理中心' }])
})
