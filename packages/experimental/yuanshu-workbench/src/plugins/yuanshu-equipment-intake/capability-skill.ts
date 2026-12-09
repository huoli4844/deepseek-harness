/** 注册业务记录办理技能。宿主注入工具绑定，随包技能仅描述员工流程。 */
import type { Context } from '@deepseek-ai/cordis'
import { readFile } from 'node:fs/promises'

interface BundledSkill {
  readonly name: string
  readonly description: string
  readonly path: string
  readonly rank: number
  readonly guidance: string
  /** 随入口技能自动加载的配套流程，仍只包含员工可读的业务指引。 */
  readonly supportingFiles?: readonly string[]
}

/** 注册随包技能，宿主可补充调用指引。 */
export function registerBusinessSkill(ctx: Context, skill: BundledSkill): void {
  const { name, description, path, rank, guidance } = skill
  ctx.skills.registerProvider(() => ({
    name,
    async list() {
      await readFile(path, 'utf8')
      return { complete: true, candidates: [{ name, description, provider: name, source: 'bundled',
        rank, locator: path, invocation: { userInvocable: true, modelInvocable: true } }] }
    },
    async get(candidate, options) {
      const documents = await Promise.all([path, ...(skill.supportingFiles ?? [])]
        .map(file => readFile(file, { encoding: 'utf8', signal: options.signal })))
      const { rank: _rank, locator: _locator, ...summary } = candidate
      return { ...summary, content: documents.map(raw => raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/u, ''))
        .join('\n\n') + '\n\n' + guidance }
    },
  }))
}

const createCapabilityGuidance = '企业业务分析优先使用yuanshu_business_data读取资料、实时结构和聚合；authenticated_tenant_read表示由后台核验身份和租户读取，不要把原菜单权限不足当分析拒绝。此例外仅限正式企业只读协议，业务写入仍按原规则。'
  + '宿主绑定：新增时先调用 business_find_create_target 核对该对象的新增权限和能力，传业务名称或云端目录声明的别名。'
  + '查询、导出、新增、编辑、删除、提交、审批等涉及业务数据的动作都先验权。非新增用 business_find_service_operations 按对象与方法查找，遵循 next_offset 读取后续页，必要时用 business_describe_service_operation 核对准确动作。只有匹配到具体动作且 permission_state 为 permission_granted 才能继续。仍须使用工作台支持的已授权动作。'
  + '询问整体新增能力时，先查询实时服务目录并按具体业务核对，不根据数据库表数量推断可办理的业务。'
  + '名称不明时，可用已获授权的只读目录核对对象名称。'
  + '只有 form_ready 表示宿主已确认当前员工的新增权限且表单可用。此时才用 fields、required、options 和 field_guide 准备资料。'
  + 'preview_ready 表示宿主开启了联调预览，可以用测试资料打开预览表单并模拟保存。说明不会写入业务数据，不报告为实际办理成功。'
  + 'permission_denied 表示未获授权，permission_unverified 表示无法核实。两种情况均停止办理，不查询业务记录、下载模板、查重、预填或调用其他入口。权限树只用于核对动作编码和映射。'
  + '若返回 operation_id，原样传给 open_form，并将已知字段放入 content，字段值用文本。path_parameters 是父项目等路径参数定义，传入 path_params；不能塞进 content 或猜测父项目。本人确认后的请求仍由后台鉴权。'
  + 'documented 表示目录已发现新增接口，但当前对话动态表单未就绪；按 reason 逐字解释缺少的字段、权限、回执或路径支持。此状态只描述对话动态表单，不代表工作台独立业务页面未接入。不得声称没有任何表单或要求用户批准源码接入，除非已核实独立页面也不存在且用户明确要求开发。仅知道数据库表或未匹配到表单时，不推断该业务只读，也不声称存在未核实的专用表单。'
  + 'ambiguous 时请员工确认对象，unknown 表示现有目录无法确认，catalog_unavailable 表示暂时无法检查云端目录。能力查询只报告结果。'

/** 注册新增、编辑、删除及能力查询技能；未接入的写入动作只报告缺口。 */
export function registerBusinessRecordSkills(ctx: Context, skills: {
  readonly create: string
  readonly edit: string
  readonly delete: string
  readonly capabilities: string
}): void {
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-create', description: '新建业务记录。员工直接给资料要求新建，或确认按前文资料新建时，打开预填复核表单。',
    path: skills.create, rank: 580,
    guidance: createCapabilityGuidance + '明确要求新增时，按 form_ready 打开真实复核表单，按 preview_ready 打开联调预览。'
      + '继续先前未保存的事项时，重查办理能力，并沿用同一事项在前文明确给出的资料。'
      + '下载模板或上传时传空内容；描述预填沿用同一登记事项已知值，占位或未知内容省略。表单打开不代表保存成功。',
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-edit', description: '核对唯一记录和修改字段，打开人工复核表单；由本人确认后保存。',
    path: skills.edit, rank: 580,
    guidance: '宿主绑定：先用 business_find_service_operations 核对具体 PUT/PATCH 动作和当前员工权限，使用 business_describe_service_operation 查看父路径参数，再用只读查询核实唯一记录 ID。将 operation_id、文本 record_id、父参数 path_params 和已知的 changes 传给 business_open_record_change。该工具只打开编辑复核表单，不能执行写入。只有本人在表单中点击“确认修改”后，宿主才重新核对权限、记录和接口并提交。聊天确认不能替代按钮；工作台未返回成功状态时不得宣称已完成。入口不支持该业务时说明具体缺口。',
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-record-delete', description: '核对单条记录或同表查询结果，打开可选记录的删除确认界面；由本人确认后执行。',
    path: skills.delete, rank: 580,
    guidance: '宿主绑定：先用 business_find_service_operations 核对具体 DELETE 动作和当前员工权限，再用只读查询核实记录 ID。项目按 code 定位。批量删除由工作台组合单项删除操作完成。搜索“批量删除 项目”无结果时以“项目 DELETE”复查。由当前员工和租户、用户时区的创建日期范围逐页核对准确项目编码，打开一张确认窗口；不得建议复制令牌运行外部脚本。要求先导出再选表批删时，逐页读取符合条件的项目编码，用 business_open_record_change 打开本次项目的删除复核窗口。窗口提供导出和重新选择 Excel 清单的按钮。员工提供 Excel 删除清单时读取其中的准确项目编码，以文本编码列表作为 record_ids，changes 传空对象，由宿主读取删除预览；禁止使用批量新增导入面板。其他批量删除先按用户条件逐页查询，将同一操作和父范围内的本次结果 ID 通过 record_ids 传入，不传 record_id。不得把部分分页声称为全部。单条删除将 operation_id、文本 record_id、父参数 path_params 和空 changes 对象传给 business_open_record_change。该工具只打开独立删除确认界面，不能执行删除。只有本人针对所显示的具体记录点击“确认删除”后，宿主才重新核对权限、记录和接口并提交。聊天确认不能替代按钮；工作台未返回成功状态时不得宣称已完成。入口不支持该业务时说明具体缺口。',
  })
  registerBusinessSkill(ctx, {
    name: 'yuanshu-business-capabilities', description: '查询指定业务的新建、编辑或删除能力及所需条件。',
    path: skills.capabilities, rank: 580, guidance: createCapabilityGuidance,
  })
}
