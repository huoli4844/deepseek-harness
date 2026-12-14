/** 订单演进纯投影；计算阶段、财务口径和物流拓扑，不持有计时器或修改全局台账。 */
(function () {
  'use strict';
  function create() { return { index: -1, running: false, elapsed: 0, run: 1 }; }
  function command(state, action, length) {
    if (action === 'reset') return { index: -1, running: false, elapsed: 0, run: state.run + 1 };
    var next = Object.assign({}, state);
    if (action === 'toggle') {
      if (next.index >= length - 1) return next;
      next.running = !next.running;
      if (next.index < 0) next.index = 0;
    }
    if (action === 'next' && next.index < length - 1) { next.index++; next.elapsed = 0; }
    if (next.index >= length - 1) next.running = false;
    return next;
  }
  function advance(state, delta, length) {
    if (!state.running) return state;
    var next = Object.assign({}, state, { elapsed: state.elapsed + delta });
    if (next.elapsed >= 6500) { next = command(next, 'next', length); next.elapsed = 0; }
    return next;
  }
  function snapshot(state, data) {
    var stage = data.stages[state.index], cost = data.order.costs.reduce(function (sum, row) { return sum + row[1]; }, 0);
    return { order: data.order, stages: data.stages, stage: stage, index: state.index, running: state.running,
      completed: state.index === data.stages.length - 1, progress: stage ? Math.round((state.index + 1) / data.stages.length * 100) : 0,
      cost: cost, profit: data.order.amount - cost, margin: ((data.order.amount - cost) / data.order.amount * 100).toFixed(1),
      heat: stage ? stage.heat : 0, machining: stage ? stage.machining : 0, delivered: stage ? stage.delivered : 0, cash: stage ? stage.cash : 0 };
  }
  function extend(model, data) {
    function add(key, label, role, category, index, detail) {
      var angle = index * 2.39996, r = 0.6 + (index % 5) * 0.12;
      model.nodes.push({ key: key, orderIds: [data.order.id], label: label, caption: '待启动', role: role, category: category,
        x: Math.cos(angle) * r, y: Math.sin(angle) * r * 0.8, z: Math.sin(index * 1.4) * 0.7,
        selected: false, active: false, waiting: false, severity: 'normal', detail: detail,
        facts: [['所属订单', data.order.id + ' · ' + data.order.name], ['业务内容', detail], ['当前状态', '待启动']] });
    }
    function edge(a, b, label) { model.edges.push({ source: a, target: b, label: label, active: false }); }
    add(data.order.id, data.order.id + ' · ' + data.order.name, 'input', 'task', 1, '600件；合同240万元；六安热处理→合肥精加工→客户交付');
    data.stages.forEach(function (stage, index) {
      add(stage.id, stage.name, stage.role, index === 10 || index === 11 || index === 14 ? 'logistics' : stage.role, index + 2, stage.action);
      edge(index ? data.stages[index - 1].id : data.order.id, stage.id, stage.input);
      edge(stage.agent, stage.id, stage.output);
    });
    [['LA','六安热处理','EQ-LA-02'],['HF','合肥精加工','EQ-HF-01']].forEach(function (work, index) {
      var key = 'YD-026-' + work[0];
      add(key, key + ' · ' + work[1], 'activity', 'workorder', index + 19, '计划600件；设备候选 ' + work[2] + '；与正式工单独立');
      edge(data.order.id, key, '订单分解'); edge(key, index ? 'order-flow-12' : 'order-flow-8', '生产工序执行');
    });
    [['来料配送','仓储→六安炉前'],['炉区转运','炉前→检验区'],['跨厂运输','六安→合肥'],['合肥线边配送','收料区→MC-017'],['成品入库','终检→成品仓'],['客户发运','合肥→客户']].forEach(function (row, index) {
      var key = 'logistics-' + index;
      add(key, row[0], 'activity', 'logistics', index + 25, row[1] + '；按物料需求、质量放行与交接回执调度');
      edge('dispatch-logistics-agent', key, '物流任务编排');
      edge(key, ['order-flow-5','order-flow-9','order-flow-10','order-flow-12','order-flow-13','order-flow-14'][index], row[1]);
    });
  }
  function project(model, vm) {
    model.nodes.forEach(function (node) {
      var index = vm.stages.findIndex(function (stage) { return stage.id === node.key; });
      if (index >= 0) {
        var stage = vm.stages[index]; node.caption = index < vm.index ? '已完成' : index === vm.index ? vm.completed ? '已完成' : '处理中' : '待执行';
        node.detail = stage.action; node.facts = [['责任部门', stage.owner], ['输入依据', stage.input], ['输出成果', stage.output], ['业务日期', '2026-' + stage.date], ['当前状态', node.caption]];
      }
      if (node.key === 'YD-026-LA' || node.key === 'YD-026-HF') {
        var quantity = node.key === 'YD-026-LA' ? vm.heat : vm.machining;
        node.caption = quantity === vm.order.quantity ? '已完成' : quantity ? '执行中' : vm.index < 3 ? '待排单' : '已排单';
        node.facts = [['所属订单', vm.order.id], ['加工进度', quantity + ' / ' + vm.order.quantity + '件'], ['当前状态', node.caption], ['交付日期', vm.order.due]];
      }
      if (node.key.startsWith('logistics-')) {
        var checkpoint = [5,9,10,12,13,14][Number(node.key.split('-')[1])];
        node.caption = vm.index < checkpoint ? '待调度' : vm.index === checkpoint ? '执行中' : '已回执';
        node.facts = [['所属订单', vm.order.id], ['物流环节', node.label], ['当前状态', node.caption], ['调度依据', node.detail]];
      }
      if (node.key === vm.order.id) { node.caption = vm.stage ? vm.stage.name : '待启动'; node.facts = [['订单数量', vm.order.quantity + '件'],
        ['预计收入 / 成本', vm.order.amount + ' / ' + vm.cost + '万元'], ['预计毛利', vm.profit + '万元 · ' + vm.margin + '%'],
        ['热处理 / 精加工', vm.heat + ' / ' + vm.machining + '件'], ['交付 / 收款', vm.delivered + '件 / ' + vm.cash + '万元'], ['交付日期', vm.order.due]]; }
    });
  }
  window.HangyuNeuralOrderModel = { create: create, command: command, advance: advance, snapshot: snapshot, extend: extend, project: project };
})();
