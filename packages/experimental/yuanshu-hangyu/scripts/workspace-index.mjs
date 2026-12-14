/** 为已导出资料生成业务路由、逐文件说明与记录定位；不修改业务基线或用户输入，不依赖模型。 */
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'

const descriptions = {
  annual: '年度产值目标、完成额与预测；金额万元，不等于经营收入',
  factories: '四厂产值、负荷与部门产线层级',
  orders: '四笔重点订单：客户、金额万元、数量、交期、完成度与关联工单',
  workOrders: '工单执行、成果与订单／设备／人员／工厂关联',
  equipment: '八台关键设备摘要；与设备矩阵重叠，数量不能累加',
  people: '具名人员的岗位、工作任务、成果、验收及关联订单',
  cases: '异常案例、影响、责任人与处置阶段',
  'executive-plants': '四厂收入、毛利、成本、回款、交付、往年趋势；金额万元',
  'executive-metadata': '经营统计截止日、结账月份、目标与成本数组标签',
  'executive-decisions': '经营决策事项、影响、责任人和截止时间',
  'factory-profiles': '各厂当班人员、齐套、巡检、安全、质量及计划任务',
  'cross-factory-transfers': '跨厂交接内容、阻塞、截止时间、责任人与订单关联',
  'equipment-machines': '24台设备矩阵：状态、机时、产出、历史工作曲线和历史产出',
  'equipment-tasks': '49条设备排期：起止窗口、关联工单、任务状态和确认标志',
  'equipment-maintenance': '24条设备检修／维护窗口、条件和责任人',
  'agent-agents': '六智能体名称、角色与画布位置',
  'agent-asOf': '智能体场景业务基准时间',
  'agent-clockAt': '智能体场景基准时间戳',
  'agent-cadence': '各智能体异步消息刷新周期；毫秒，非业务绩效',
  'agent-interval': '消息流播放间隔；毫秒，非业务时间',
  'agent-flows': '按案例组织的智能体归集、路由和处置阶段',
  'agent-history': '消息归集历史：发生时间、类型、案例、标题与详情',
  'agent-reviews': '待人工审核事项、处理人、请求时间与放行条件',
  'agent-resources': '各智能体负载采样与 token 消耗档案',
  'agent-signals': '案例信息流的发送方、接收方和传输内容',
  'agent-systems': '设备采集、ERP、MES、QMS接入类型及数量',
  'business-personal-events': '经营关注／与我相关事件：预计签约、维护、到货、责任与期限',
  'synchronization': '各来源覆盖范围与上次同步快照时间',
  'order-cost-templates': '新订单预演参考：产品、客户、工艺、十一成本项、费率及产能假设',
  'legacy-spatial-scenario': '早期空间布局、订单与事件；独立场景，不计入四厂',
  'dispatch-conns': '智能调度画布节点、部门和监控说明',
  'dispatch-sim_events': '智能调度九阶段播放事件；ORD订单独立于HY订单',
  'dispatch-ambient': '智能调度背景播放文案，不作为新增业务事实',
  'dispatch-ai_seed': '智能调度旧问答样例，不是实际查询结果',
  'legacy-cost-region': '旧成本场景的区域名称、时点与币种',
  'legacy-cost-plants': '旧成本双厂档案、产能与人员；XC／HF不自动映射四厂',
  'legacy-cost-customers': '旧成本客户、城市、运距和交付模式',
  'legacy-cost-products': '旧成本产品、材料、净重kg与工厂参数',
  'legacy-cost-materials': '旧成本材料价格、废料回收价格；元/kg',
  'legacy-cost-stages': '全生命周期九阶段定义',
  'legacy-cost-items': '十一成本类别定义',
  'legacy-cost-steps': '按产品组织的工序人工小时、设备小时及用电kWh',
  'legacy-cost-global': '成本全局参数：损耗、模具、试制、质保、物流、资金与管理费',
  'legacy-cost-regional': '旧成本区域材料、能源与人工参数',
  'legacy-cost-plant_specific': '旧成本工厂设备费率、模具费用与包装系数',
  'legacy-cost-regions': '旧成本区域代码及所属工厂',
  'legacy-cost-params': '成本参数字段、单位、适用范围与约束说明',
  'legacy-cost-orders': '旧成本14笔SO订单：客户、产品、数量、工厂和交期',
  'legacy-cost-scenarios': '成本敏感性情景及覆盖参数',
}

const entry = `# 检索入口

先按下面的问题路由读取目标文件，不需要每次通读 README、manifest 和数据字典。具体编号／名称先在 indexes/records.jsonl 做精确文本检索，再读取命中记录所在的文件与行；复杂问题再按关联编号逐步扩展。不要遍历 sources 或整包读取。

| 问题／关键词 | 首读文件（均相对本目录） | 需要关联时再读 |
|---|---|---|
| 订单状态、交期、客户、完成度、HY编号 | data/orders.json | data/workOrders.json、data/cases.json |
| 新订单排期、空档、甘特、设备占用 | data/equipment-tasks.json、data/equipment-maintenance.json | data/equipment-machines.json、data/factory-profiles.json、inputs/ |
| 设备状态、机时、产出、历史曲线 | data/equipment-machines.json | data/equipment-tasks.json、data/equipment-maintenance.json |
| 跨厂协同、交接阻塞、延期原因 | data/cross-factory-transfers.json、data/cases.json | data/workOrders.json、data/agent-reviews.json |
| 人员工作、成果、验收、责任人 | data/people.json | data/workOrders.json、data/factory-profiles.json |
| 工厂当班、齐套、质量、安全、保障 | data/factory-profiles.json | data/factories.json、data/equipment-machines.json |
| 年度产值目标、差距、完成预测 | data/annual.json、data/factories.json | data/orders.json |
| 收入、毛利、成本、回款、往年同比 | data/executive-plants.json、data/executive-metadata.json | data/executive-decisions.json |
| 项目成本、新订单收益预演 | data/order-cost-templates.json、成本归集与核算口径.md | inputs/项目成本归集模板.csv；算法才查 sources/brain-order-preview-model.js |
| 汽车热气胀管、SO订单、XC／HF成本 | data/legacy-cost-orders.json | data/legacy-cost-products.json、data/legacy-cost-steps.json；算法查 sources/cost-engine.js |
| 智能体名称、角色、负载、token | data/agent-agents.json、data/agent-resources.json | data/agent-systems.json |
| 消息、人工审核、等谁处理 | data/agent-history.json、data/agent-reviews.json | data/cases.json、data/agent-flows.json |
| 预计合同、日常检修提醒、个人事项 | data/business-personal-events.json | 无完整已签合同台账，预计签约不等于已签 |
| 数据截止／上次同步时间 | data/synchronization.json | data/executive-metadata.json |

文件目录.md 逐一解释全部数据文件、字段、数量与场景；indexes/records.jsonl 只定位，不替代正文。indexes/files.json 记录生成时正文的SHA-256，修改／重排数据后需重新生成索引，行号失效时按编号查正文。manifest.json 用于来源追溯和校验，不必在每次查询中读取。

四厂HY、旧成本SO、智能调度ORD、早期空间是独立场景，不能拼接计算。金额／时点／单位有疑问时才读 数据字典与关联.md；成本问题须读成本归集口径。缺字段和null不能按零。资料仍为原型快照；新增输入优先检查 inputs/，不能把空模板当作真实订单。
`

const identityFields = ['id', 'key', 'code', 'name', 'title', 'label', 'orderId', 'workOrderId',
  'equipmentId', 'personId', 'factoryId', 'caseId', 'customerId', 'productId', 'plantId', 'owner', 'assignees']

function collect(value, pointer, line, file, scenario, rows) {
  if (!value || typeof value !== 'object') return
  if (!Array.isArray(value)) {
    const labels = Object.fromEntries(identityFields.filter(key => value[key] !== undefined).map(key => [key, value[key]]))
    if (Object.keys(labels).length) rows.push({ file, line, pointer, scenario, ...labels })
  }
  for (const [key, child] of Object.entries(value)) {
    const escaped = key.replaceAll('~', '~0').replaceAll('/', '~1')
    collect(child, `${pointer}/${escaped}`, line, file, scenario, rows)
  }
}

/** 根据当前正文建立可重建的派生索引，不覆盖 data、manifest、inputs 或 results。 */
export async function buildWorkspaceIndex(directory) {
  const manifest = JSON.parse(await readFile(join(directory, 'manifest.json'), 'utf8'))
  const files = []
  const rows = []
  for (const file of manifest.files) {
    if (!/^data\/[\w-]+\.json$/.test(file.path)) throw new Error(`非法数据路径：${file.path}`)
    const body = await readFile(join(directory, file.path), 'utf8')
    const data = JSON.parse(body)
    const name = file.path.slice(5, -5)
    if (!descriptions[name]) throw new Error(`数据文件缺少说明：${name}`)
    const fields = [...new Set(data.records.flatMap(row => row && typeof row === 'object' ? Object.keys(row) : []))]
    const lines = body.split('\n')
    const lineRecords = lines.slice(1, -2)
    const lineFormat = lineRecords.length === data.records.length && lineRecords.every((text, index) => {
      try { return JSON.stringify(JSON.parse(text.replace(/,$/, ''))) === JSON.stringify(data.records[index]) }
      catch { return false }
    })
    data.records.forEach((record, index) => collect(record, `/records/${index}`, lineFormat ? index + 2 : null,
      file.path, data.metadata.scenario, rows))
    files.push({ path: file.path, description: descriptions[name], scenario: data.metadata.scenario,
      records: data.records.length, bytes: Buffer.byteLength(body), fields,
      sha256: createHash('sha256').update(body).digest('hex') })
  }
  const catalog = ['# 数据文件目录', '', `共 ${files.length} 个数据文件。records 是顶层记录数；字典型记录内部可能包含多个对象。字段保持原名，单位与场景冲突见数据字典。`, '',
    '| 文件 | 内容 | 记录数 | 场景 | 顶层字段 |', '|---|---|---:|---|---|',
    ...files.map(file => `| ${file.path} | ${file.description} | ${file.records} | ${file.scenario} | ${file.fields.join('、') || '标量／数组'} |`),
    '', 'sources/ 仅供数据或算法追溯，不作为常规业务查询首读；inputs/ 为用户补充，results/ 为候选方案，不是基线事实。', '']
  await mkdir(join(directory, 'indexes'), { recursive: true })
  await writeFile(join(directory, '检索入口.md'), entry)
  await writeFile(join(directory, '文件目录.md'), catalog.join('\n'))
  await writeFile(join(directory, 'indexes/files.json'), JSON.stringify({ version: 1, asOf: manifest.asOf, files }, null, 2) + '\n')
  await writeFile(join(directory, 'indexes/records.jsonl'), rows.map(row => JSON.stringify(row)).join('\n') + '\n')
  return { files: files.length, locators: rows.length }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('请提供资料包目录')
  console.log(await buildWorkspaceIndex(resolve(process.argv[2])))
}
