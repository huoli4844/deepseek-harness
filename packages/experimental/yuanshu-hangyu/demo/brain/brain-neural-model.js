/** 调度神经网络视图模型；从既有运营快照构建节点和任务，不请求接口、不修改生产记录。 */
(function () {
  'use strict';
  var roles = ['input', 'activity', 'decision', 'output'];
  function node(key, label, caption, role, x, y, z, detail) {
    return { key: key, label: label, caption: caption, role: role, x: x, y: y, z: z,
      severity: /故障|异常|受阻/.test(caption) ? 'critical' : /风险|缺料|等待|待确认|待前序|待验收/.test(caption) ? 'warning' : 'normal', detail: detail || caption, selected: false, active: false, waiting: false };
  }
  function workResources(operating, nodes, connect) {
    (operating.workOrders || []).forEach(function (work, index) {
      var angle = index * 2.39996;
      nodes.push(node(work.id, work.id + ' ' + work.name, work.status, 'activity', Math.cos(angle) * 0.98,
        Math.sin(angle) * 0.88, 0.45, work.result + '；当前完成 ' + work.progress + '%'));
      connect(work.orderId, work.id, '工单分解与执行进度');
      var machine = operating.equipmentDesk.machines.findIndex(function (item) { return item.id === work.equipmentId; });
      if (machine >= 0) connect(work.id, 'machine-' + machine, '工单设备占用');
    });
    (operating.people || []).forEach(function (person, index) {
      var angle = index * 2.39996 + 0.5;
      nodes.push(node(person.id, person.name + ' · ' + person.role, person.status, 'output', Math.cos(angle) * 1.25,
        Math.sin(angle) * 0.8, -0.5, person.task + '；' + person.result + '；' + person.acceptance));
      if (person.workOrderId) connect(person.workOrderId, person.id, '人员任务与工作成果');
      else connect('dispatch', person.id, '人员支援能力');
    });
  }
  function build(schedule, operating) {
    var nodes = [node('brain', '元枢-AI 领域智慧大脑', '理解任务 · 统筹推理 · 分派执行', 'brain', 0, 0, 0)], edges = [];
    var connect = function (a, b, label) { if (edges.some(function (edge) { return edge.source === a && edge.target === b; })) return; edges.push({ source: a, target: b, label: label, active: false }); };
    schedule.units.forEach(function (unit, index) {
      var angle = index / schedule.units.length * Math.PI * 2 - Math.PI / 2;
      var x = Math.cos(angle) * 0.7, y = Math.sin(angle) * 0.72;
      nodes.push(node(unit.id, unit.name + (unit.name.includes('智能体') ? '' : '智能体'), unit.role, 'agent', x, y, 0.1,
        '职责：' + unit.role + '。依托' + unit.ontology + '。输入：' + unit.input + '。输出：' + unit.output + '。'));
      connect('brain', unit.id, '任务分派');
      unit.steps.forEach(function (step, j) {
        var a = angle + (j - 2.5) * 0.22, r = 0.96 + (j % 2) * 0.26;
        var id = unit.id + '-' + step.id, child = id + '-agent';
        var childAngle = a - 0.055;
        nodes.push(node(child, step.name + '子智能体', step.role, 'agent', Math.cos(childAngle) * (r - 0.12),
          Math.sin(childAngle) * (r - 0.12) * 0.8, Math.sin(j * 2.1 + index) * 0.55, step.detail));
        nodes.push(node(id, step.name, unit.name + '智能体 · ' + unit.ontology, step.role, Math.cos(a) * r,
          Math.sin(a) * r * 0.8, Math.sin(j * 2.1 + index) * 0.55, step.detail));
        connect(unit.id, child, '专业子智能体分工：' + step.name);
        connect(child, id, '执行能力：' + step.name);
        if (j) connect(unit.id + '-' + unit.steps[j - 1].id, id, step.name);
        connect(id, 'brain', '处理意见归集');
      });
    });
    connect('dispatch-order', 'process-develop', '订单需求驱动工艺开发');
    connect('process-verify', 'dispatch-plan', '工艺标准约束排程');
    connect('dispatch-equipment', 'dispatch-logistics', '工序物料需求');
    connect('dispatch-execute', 'process-feedback', '执行反馈优化工艺');
    connect('brain', 'process-release', '版本与下发条件核验');
    window.HangyuNeuralCatalog.stages().forEach(function (stage) {
      if (stage.source !== 'TASK' && !edges.some(function (edge) { return edge.source === stage.source && edge.target === stage.target; })) connect(stage.source, stage.target, stage.label);
    });
    [{ id: 'ontology-dispatch', name: '调度业务本体', detail: '订单、任务、设备、物流、节拍、工序、关联关系和资源约束', target: 'dispatch' },
      { id: 'ontology-process', name: '工艺知识本体', detail: '产品、图纸、工艺路径、参数、质量标准、合规规则和工艺版本', target: 'process' }].forEach(function (item, index) {
      nodes.push(node(item.id, item.name, '知识与规则支撑', 'input', index ? 1.1 : -1.1, 0.1, -0.3, item.detail));
      connect(item.id, item.target, '知识与规则约束');
    });
    (operating.orders || []).forEach(function (order, index) {
      var a = index * 0.37 + 0.35;
      nodes.push(node(order.id, order.id + ' ' + order.name, order.status, 'input', Math.cos(a) * 1.45,
        Math.sin(a) * 0.9, -0.4, '当前完成 ' + order.progress + '%；交付窗口：' + order.due));
      connect(order.id, 'brain', '订单进度与交付约束');
    });
    (operating.equipmentDesk.machines || []).forEach(function (machine, index) {
      var a = index * 2.39996, z = 1 - 2 * (index + 0.5) / operating.equipmentDesk.machines.length;
      var r = Math.sqrt(1 - z * z) * 1.18;
      var id = 'machine-' + index;
      nodes.push(node(id, machine.name || machine.id, machine.status || machine.state || '设备状态输入', 'input', r * Math.cos(a), r * Math.sin(a) * 0.84, z,
        '设备：' + (machine.name || machine.id) + '；状态：' + (machine.status || machine.state || '已纳入设备监控')));
      connect(id, 'dispatch-equipment', '运行参数采集');
    });
    workResources(operating, nodes, connect);
    [{ key: 'systems', label: '异构系统接入', caption: '设备采集 · ERP · MES · QMS', role: 'input', x: -1.15, y: 0.3 },
      { key: 'departments', label: '部门协同', caption: '生产 · 质量 · 采购', role: 'output', x: 1.12, y: -0.3 }].forEach(function (item) {
      nodes.push(node(item.key, item.label, item.caption, item.role, item.x, item.y, 0.4));
      connect(item.role === 'input' ? item.key : 'brain', item.role === 'input' ? 'brain' : item.key, item.caption);
    });
    var departments = Array.from(new Set((operating.people || []).map(function (person) { return person.department; }).filter(Boolean)));
    departments.forEach(function (name, index) {
      var key = 'department-' + index, angle = index * 2.39996;
      nodes.push(node(key, name, '部门协同', 'output', Math.cos(angle) * 1.1, Math.sin(angle) * 0.9, -0.65,
        (operating.people || []).filter(function (person) { return person.department === name; }).map(function (person) { return person.name + '：' + person.task; }).join('；')));
      connect('departments', key, '部门任务协同');
      (operating.people || []).filter(function (person) { return person.department === name; }).forEach(function (person) { connect(key, person.id, '部门在岗人员'); });
    });
    nodes.forEach(function (item) {
      item.category = item.key.startsWith('machine-') ? 'equipment'
        : (operating.people || []).some(function (person) { return person.id === item.key; }) ? 'personnel'
        : item.key === 'departments' || item.key.startsWith('department-') ? 'department'
        : (operating.workOrders || []).some(function (work) { return work.id === item.key; }) ? 'workorder'
        : (operating.orders || []).some(function (order) { return order.id === item.key; }) ? 'task' : item.role;
      if (!['equipment', 'personnel', 'task', 'workorder'].includes(item.category)) item.severity = 'normal';
    });
    if (window.HangyuNeuralFactory) window.HangyuNeuralFactory.extend(operating, nodes, connect, node);
    var result = { nodes: nodes, edges: edges };
    if (window.HangyuNeuralOrderModel) window.HangyuNeuralOrderModel.extend(result, window.HangyuNeuralOrderData);
    return result;
  }
  function related(model, data, taskKey) {
    var keys = new Set(['brain']), scenario = window.HangyuNeuralOrderData;
    var selectedWork = data.workOrders.find(function (item) { return item.id === taskKey; });
    var orderId = selectedWork ? selectedWork.orderId : taskKey;
    if (scenario && (taskKey === scenario.order.id || taskKey.startsWith(scenario.order.id + '-'))) orderId = scenario.order.id;
    var scene = scenario && orderId === scenario.order.id;
    var works = selectedWork ? [selectedWork] : data.workOrders.filter(function (item) { return item.orderId === orderId; });
    var people = data.people.filter(function (item) { return selectedWork ? item.workOrderId === selectedWork.id : item.orderId === orderId; });
    var equipmentIds = works.map(function (item) { return item.equipmentId; });
    if (scene) equipmentIds = taskKey.endsWith('-LA') ? ['EQ-LA-02'] : taskKey.endsWith('-HF') ? ['EQ-HF-01'] : ['EQ-LA-02', 'EQ-HF-01'];
    var machines = data.equipmentDesk.machines.filter(function (item) { return equipmentIds.includes(item.id); });
    var factoryIds = Array.from(new Set(works.map(function (item) { return item.factoryId; }).concat(machines.map(function (item) { return item.factoryId; }))));
    keys.add(orderId); keys.add(taskKey);
    model.nodes.forEach(function (item) {
      var common = item.role === 'agent' || /^(dispatch|process)-/.test(item.key) || item.key.startsWith('ontology-') || ['systems', 'departments'].includes(item.key);
      var work = works.some(function (row) { return item.key === row.id || item.key.startsWith('work-flow-' + row.id + '-'); });
      var person = people.some(function (row) { return item.key === row.id || item.key.startsWith('person-flow-' + row.id + '-'); });
      var machine = machines.some(function (row) { return item.key === 'machine-' + data.equipmentDesk.machines.indexOf(row) || item.key.startsWith('eq-flow-' + row.id + '-'); });
      var factory = factoryIds.some(function (id) { return item.key.startsWith('factory-' + id) && !item.key.includes('-post-'); });
      var transfer = (data.manufacturing.transfers || []).some(function (row) { return row.orderId === orderId && item.key.startsWith('transfer-' + row.id + '-'); });
      var sceneNode = scene && item.orderIds && item.orderIds.includes(orderId);
      if (sceneNode && taskKey !== orderId) {
        var phase = /^order-flow-(\d+)$/.exec(item.key), logistics = /^logistics-(\d+)$/.exec(item.key);
        var furnace = taskKey.endsWith('-LA');
        sceneNode = item.key === orderId || item.key === taskKey
          || (phase && (Number(phase[1]) < 8 || (furnace ? Number(phase[1]) <= 10 : Number(phase[1]) >= 10)))
          || (logistics && (furnace ? Number(logistics[1]) <= 2 : Number(logistics[1]) >= 2));
      }
      if (common || work || person || machine || factory || transfer || sceneNode) keys.add(item.key);
    });
    if (keys.size === 2) model.edges.forEach(function (edge) { if (edge.source === taskKey) keys.add(edge.target); if (edge.target === taskKey) keys.add(edge.source); });
    return keys;
  }
  var clusterOrder = ['task', 'workorder', 'agent', 'equipment', 'personnel', 'department', 'input', 'activity', 'decision', 'output', 'logistics'];
  var clusterNames = { task: '任务', workorder: '工单', agent: '智能体', equipment: '设备', personnel: '人员', department: '部门', input: '输入与知识', activity: '活动', decision: '决策', output: '输出', logistics: '物流' };
  /** 分类星云：任务在上、工单在下，其余类型分布在带纵深的球壳上，避免全部压在同一平面。 */
  function clustered(nodes) {
    var positions = {}, clusters = [];
    var categories = clusterOrder.filter(function (category) {
      return nodes.some(function (item) { return item.category === category; });
    });
    var total = categories.length;
    categories.forEach(function (category, index) {
      var members = nodes.filter(function (item) { return item.category === category; });
      var vertical;
      if (category === 'task') vertical = 0.96;
      else if (category === 'workorder') vertical = -0.96;
      else vertical = 0.62 - (index - 2) * 1.24 / Math.max(1, total - 3);
      var ring = Math.sqrt(Math.max(0, 1 - vertical * vertical));
      var angle = index * 2.39996 + 0.6;
      var center = { x: Math.cos(angle) * ring * 1.1, y: vertical * 0.95, z: Math.sin(angle) * ring * 0.9 };
      var radius = Math.min(0.2, 0.05 + Math.sqrt(members.length) * 0.024);
      members.forEach(function (item, order) {
        var phi = Math.acos(1 - 2 * (order + 0.5) / members.length);
        var theta = order * 2.39996 + index;
        var distance = radius * (0.55 + 0.45 * Math.cbrt((order + 0.5) / members.length));
        positions[item.key] = { x: center.x + Math.sin(phi) * Math.cos(theta) * distance,
          y: center.y + Math.cos(phi) * distance,
          z: center.z + Math.sin(phi) * Math.sin(theta) * distance };
      });
      clusters.push({ key: category, label: clusterNames[category], count: members.length, radius: radius, x: center.x, y: center.y, z: center.z });
    });
    return { positions: positions, clusters: clusters };
  }
  function graph(model, selected, route, hiddenCategories, focus) {
    var highlights = focus && focus.highlightedKeys;
    var cluster = focus && focus.cluster ? clustered(model.nodes) : null;
    var completedKeys = new Set(), exceptionKeys = new Set();
    model.nodes.forEach(function (item) {
      if (item.caption === '已完成' || item.caption === '已回执') completedKeys.add(item.key);
      if (item.severity === 'warning' || item.severity === 'critical') exceptionKeys.add(item.key);
    });
    if (focus && focus.walkedEdges) focus.walkedEdges.forEach(function (value) {
      var pair = JSON.parse(value); completedKeys.add(pair[0]); completedKeys.add(pair[1]);
    });
    function stateHidden(item) {
      if (item.role === 'brain' || item.role === 'agent') return false;
      return !!focus && ((focus.showCompleted === false && completedKeys.has(item.key))
        || (focus.showExceptions === false && exceptionKeys.has(item.key)));
    }
    return { kind: 'agent-network', layout: 'neural', autoRotate: !focus || focus.autoRotate !== false, showLabels: !focus || focus.showLabels !== false, title: '元枢-AI 领域智慧大脑调度神经网络', motion: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      nodes: model.nodes.map(function (item) { var position = cluster && cluster.positions[item.key];
        return Object.assign({}, item, position || {}, { highlighted: !!highlights && highlights.has(item.key), hidden: stateHidden(item) || !(highlights && highlights.has(item.key)) && ((!!hiddenCategories && hiddenCategories.has(item.category)) || (!!focus && !!focus.visibleKeys && !focus.visibleKeys.has(item.key))), labelVisible: highlights && highlights.has(item.key) ? true : focus && focus.labelKeys ? focus.labelKeys.has(item.key) : undefined, selected: item.key === selected, active: !!route && (item.key === route.source || item.key === route.target) }); }),
      clusters: cluster ? cluster.clusters : undefined,
      pulse: route ? route.pulse || 0 : 0,
      edges: model.edges.map(function (edge) { return Object.assign({}, edge, { hidden: !!focus && ((focus.showExceptions === false && (exceptionKeys.has(edge.source) || exceptionKeys.has(edge.target)))
          || (focus.showCompleted === false && ((focus.walkedEdges && focus.walkedEdges.has(JSON.stringify([edge.source, edge.target]))) || completedKeys.has(edge.source) || completedKeys.has(edge.target)))),
        active: !!route && edge.source === route.source && edge.target === route.target,
        completed: !!focus && !!focus.completedEdges && focus.completedEdges.has(JSON.stringify([edge.source, edge.target])), highlighted: edge.source === selected || edge.target === selected, label: route && edge.source === route.source && edge.target === route.target ? route.label : edge.label }); }) };
  }
  function facts(data, model, id) {
    var chosen = model.nodes.find(function (item) { return item.key === id; });
    var rows = chosen && chosen.facts ? chosen.facts.slice() : [], item, machineIndex = /^machine-(\d+)$/.exec(id);
    var plant = function (key) { var found = (data.referenceFactories || data.factories).find(function (row) { return row.id === key; }); return found ? found.name : key; };
    var personName = function (key) { var found = data.people.find(function (row) { return row.id === key; }); return found ? found.name : '未分配'; };
    if (machineIndex) {
      item = data.equipmentDesk.machines[Number(machineIndex[1])];
      rows.push(['设备编号 / 区域', item.code + ' · ' + plant(item.factoryId) + ' / ' + item.zone],
        ['工况与产出', item.status + ' · 运行 ' + item.hours + 'h / 计划 ' + item.plannedHours + 'h · 产出 ' + item.output],
        ['执行工单 / 责任人', (item.workOrderId || '未分配') + ' · ' + personName(item.personId)], ['当前事项', item.reason]);
      if (item.metric) rows.push(['实时采集', item.metric.label + ' ' + item.metric.value + item.metric.unit + ' · ' + item.metric.note]);
      var maintenance = data.equipmentDesk.maintenance.find(function (row) { return row.equipmentId === item.id; });
      if (maintenance) rows.push(['检修计划', maintenance.title + ' · ' + maintenance.state + ' · ' + maintenance.owner], ['恢复条件', maintenance.condition]);
    }
    item = data.orders.find(function (row) { return row.id === id; });
    if (item) rows.push(['客户 / 合同金额', item.customer + ' · ' + item.amount + '万元'], ['交付进度', item.delivered + ' / ' + item.quantity + ' 件 · 完成 ' + item.progress + '%'],
      ['交付日期 / 状态', item.due + ' · ' + item.status], ['协同工厂', item.factories.map(plant).join('、')], ['执行工单', item.workOrders.join('、')]);
    item = data.workOrders.find(function (row) { return row.id === id; });
    if (item) rows.push(['所属订单 / 工厂', item.orderId + ' · ' + plant(item.factoryId)], ['执行状态', item.status + ' · 完成 ' + item.progress + '%'],
      ['设备 / 负责人', item.equipmentId + ' · ' + personName(item.personId)], ['产线', item.lineId], ['工作成果', item.result]);
    item = data.people.find(function (row) { return row.id === id; });
    if (item) rows.push(['组织 / 岗位', plant(item.factoryId) + ' · ' + item.department + ' · ' + item.role], ['当前任务', item.task],
      ['订单 / 工单', (item.orderId || '未分配') + ' · ' + (item.workOrderId || '未分配')], ['工作成果', item.result], ['验收 / 状态', item.acceptance + ' · ' + item.status]);
    var unit = window.HangyuNeuralCatalog.agents.find(function (row) { return id === row.id || id.startsWith(row.id + '-'); });
    if (unit) rows.push(['所属主智能体', unit.name + '智能体'], ['业务输入', unit.input], ['输出成果', unit.output], ['知识依据', unit.ontology]);
    if (id === 'brain') rows.push(['监控范围', data.orders.length + ' 笔订单 · ' + data.workOrders.length + ' 张工单 · ' + data.equipmentDesk.machines.length + ' 台设备 · ' + data.people.length + ' 名重点岗位人员'], ['调度边界', '订单交期、设备可用性、工艺适配、人工复核与执行回执']);
    var incoming = model.edges.filter(function (edge) { return edge.target === id; }), outgoing = model.edges.filter(function (edge) { return edge.source === id; });
    var names = function (edges, key) { return edges.slice(0, 4).map(function (edge) { var found = model.nodes.find(function (row) { return row.key === edge[key]; }); return found ? found.label : edge[key]; }).join('、'); };
    if (incoming.length) rows.push(['上游关联（' + incoming.length + '）', names(incoming, 'source')]);
    if (outgoing.length) rows.push(['下游关联（' + outgoing.length + '）', names(outgoing, 'target')]);
    rows.push(['数据时间', data.asOf]);
    return rows;
  }
  function taskList(operating) {

    return operating.orders.map(function (order) { return { id: order.id, name: order.name,
      progress: order.progress, state: order.status, due: order.due, agent: 'dispatch' }; });
  }
  function suggestion(text, tasks) {
    var order = tasks.find(function (task) { return text.includes(task.id); });
    var context = order ? order.id + ' 当前完成 ' + order.progress + '%，状态为“' + order.state + '”。' : '';
    return context + window.HangyuScheduleView.reply(text) + ' 此处为调度建议，实际改派需人工确认。';
  }
  window.HangyuNeuralModel = { related: related, facts: facts, build: build, graph: graph, taskList: taskList, suggestion: suggestion, roles: roles };
})();
