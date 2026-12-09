/** 两大业务智能体能力目录；只描述需求和演示节点，不注册执行器或下发生产指令。 */
(function () {
  'use strict';
  var agents = [
    { id: 'dispatch', name: '生产调度', role: '订单驱动任务、设备、物流协同与异常重排', ontology: '调度业务本体',
      input: '订单品类、数量、交期、工艺要求、优先级和资源状态',
      output: '生产排程、设备物流计划、执行回执与复盘建议',
      steps: [
        { id: 'order', name: '订单接入与解析', role: 'input', detail: '提取订单品类、数量、交期、工艺要求与优先级，校验完整性和变更版本。' },
        { id: 'plan', name: '任务拆解与排程', role: 'activity', detail: '按工序依赖、节拍、产能日历和交期分解工单，形成可行排程。' },
        { id: 'equipment', name: '设备资源调度', role: 'activity', detail: '结合设备能力、实时状态、负载和维保窗口形成加工、待机、启停或改派候选指令。' },
        { id: 'logistics', name: '物料物流调度', role: 'activity', detail: '按需求时间、规格数量安排原料配送、半成品转运和成品入库，缺料关联采购回执。' },
        { id: 'adapt', name: '异常感知与重排', role: 'decision', detail: '感知订单变更、故障、缺料和工序延误，评估重排影响与确认条件。' },
        { id: 'execute', name: '执行跟踪与回执', role: 'output', detail: '关联MES、设备及物流执行回执，未取得回执不标记执行成功。' },
        { id: 'review', name: '调度复盘与优化', role: 'activity', detail: '追溯调度依据、版本、执行差异和异常处置结果，提出优化建议。' }
      ] },
    { id: 'process', name: '工艺自动化', role: '贯通开发、校核、转换、版本下发和反馈优化', ontology: '工艺知识本体',
      input: '图纸、产品参数、订单要求、历史工艺、设备条件和质量规范',
      output: '开发工艺、校核报告、生产工艺文件、版本与终端签收记录',
      steps: [
        { id: 'develop', name: '智能工艺开发', role: 'activity', detail: '依据图纸、产品参数、订单要求和成熟案例生成方案、工序、路径与参数草案。' },
        { id: 'verify', name: '工艺智能校核', role: 'decision', detail: '检查参数、工序冲突、质量规范、设备适配和可制造性，修订后重新校核。' },
        { id: 'convert', name: '生产工艺转换', role: 'activity', detail: '将校核通过的工艺适配设备、产线工况及工位规范，输出标准生产工艺文件。' },
        { id: 'release', name: '工艺版本与下发', role: 'output', detail: '核验校核、审批、版本和目标终端，留存归档更新记录，未回执不标记生效。' },
        { id: 'feedback', name: '工艺反馈与优化', role: 'activity', detail: '关联生产、质量和设备反馈，提出参数和规则优化建议并重新校核。' }
      ] }
  ];
  function stages() {
    return [
      { source: 'TASK', target: 'brain', label: '订单数量、交期与工艺要求', title: '接收订单上下文', zone: 'tasks' },
      { source: 'brain', target: 'dispatch', label: '订单驱动调度任务', title: '启动生产调度能力链', zone: 'agents' },
      { source: 'dispatch-order', target: 'process-develop', label: '产品参数与订单工艺要求', title: '订单需求驱动工艺开发', zone: 'agents' },
      { source: 'process-develop', target: 'process-verify', label: '工序、路径和参数草案', title: '工艺与可制造性校核', zone: 'systems' },
      { source: 'process-verify', target: 'dispatch-plan', label: '工艺标准与设备适配约束', title: '工艺标准反向约束排程', zone: 'tasks' },
      { source: 'dispatch-equipment', target: 'dispatch-logistics', label: '设备窗口与工序物料需求', title: '设备与物流协同排布', zone: 'people' },
      { source: 'dispatch-adapt', target: 'brain', label: '异常影响与重排候选', title: '归集异常处置条件', zone: 'inbox' },
      { source: 'brain', target: 'process-release', label: '校核、版本及下发条件', title: '核验工艺发布与签收条件', zone: 'systems' },
      { source: 'dispatch-execute', target: 'process-feedback', label: '生产、质量与设备反馈', title: '执行反馈驱动工艺迭代', zone: 'logs' },
      { source: 'process-feedback', target: 'brain', label: '优化建议与待核验条件', title: '汇总复盘与优化建议', zone: 'logs' }
    ];
  }
  window.HangyuNeuralCatalog = { agents: agents, stages: stages };
})();
