/** 节点分析纯投影；消费既有快照，不调用模型、不执行业务动作。 */
(function () {
  'use strict';
  function report(data, model, id) {
    var node = model.nodes.find(function (item) { return item.key === id; });
    if (!node) return null;
    var work = data.workOrders.find(function (item) { return item.id === id; });
    var order = data.orders.find(function (item) { return item.id === (work ? work.orderId : id); });
    var works = work ? [work] : order ? data.workOrders.filter(function (item) { return item.orderId === order.id; }) : [];
    var blocked = works.filter(function (item) { return /受阻|等待|待前序|缺料/.test(item.status); });
    var facts = window.HangyuNeuralModel.facts(data, model, id);
    var summary = blocked.length ? blocked.map(function (item) { return item.name + '：' + item.status; }).join('；') + '。前序与资源条件未闭环，存在交期传导风险。'
      : order ? order.name + '完成' + order.progress + '%，交期' + order.due + '；仍需核对未交批次和签收。'
      : node.label + '当前为“' + node.caption + '”；应结合上下游条件和回执判断，不以单个节点替代履约结论。';
    if (!order && id.startsWith('YD-026')) {
      var current = facts.find(function (row) { return row[0] === '预计毛利'; });
      summary = node.label + '当前为“' + node.caption + '”；' + (current ? '预计毛利' + current[1] + '；' : '') + '按六安热处理、合肥精加工、物流签收与结算分阶段核验。';
    }
    var action = blocked.length ? '计划负责人联合设备、质量及两厂交接岗位确认恢复、放行和接收窗口；比较替代排程，未经确认不改派。'
      : /物流|配送|交接|运输/.test(node.label) ? '收发双方核对批号、数量、质量放行单与到达窗口，取得签收回执后衔接下一工序。'
      : /设备|检修|参数/.test(node.label) ? '设备负责人核对采集趋势、维保与工艺适配，复产前完成点检和质量确认。'
      : /工艺|校核|判断/.test(node.label) ? '工艺与质量岗位复核版本、参数及资源约束，保留校核依据；条件不满足时不下发执行。'
      : '责任岗位核对上下游依赖、岗位资质和执行结果，明确下一动作、负责人及承诺时间，完成后回传验收记录。';
    function card(angle,fact,meaning,guidance) { return {angle:angle,fact:fact,meaning:meaning,action:guidance}; }
    return { title: node.label, scope: '合肥 / 六安 · ' + id, asOf: data.asOf + '（北京时间）', summary: summary, guidance: action,
      risk: node.severity === 'critical' || blocked.length ? 'warning' : node.severity, charts: [],
      reads: ['订单交期、工单与交付记录','设备、岗位、工艺和跨厂交接约束','质量验收、回执与成本依据'],
      cards: [card('履约与运行',node.caption,summary,action),card('资源与协同',facts.slice(0,3).map(function (row) { return row.join('：'); }).join('；'),'排程可执行性取决于物料、设备、岗位、工艺与质量共同约束。',action),
        card('经营与闭环',order ? '合同' + order.amount + '万元；已交' + order.delivered + '/' + order.quantity + '件。' : '依据节点快照和关联记录。','加工进度、交付、收入和回款口径不同；缺逐单成本时不能判断实际利润。','经营与财务核对材料、工时、设备、外协、物流、质量及间接费用，交付后跟进结算收款。')],
      evidence: facts.map(function (row) { return row.join('：'); }), limitations: '基于当前场景快照，未取得执行回执的事项不视作完成，建议由责任岗位复核。' };
  }
  window.HangyuNeuralAnalysis = { report: report };
})();
