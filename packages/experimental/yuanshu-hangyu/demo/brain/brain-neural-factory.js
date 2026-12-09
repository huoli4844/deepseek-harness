/** 两厂调度场景投影；从既有资源拆分业务输入、校验和回执，不创建真实资产、人员或生产指令。 */
(function () {
  'use strict';
  var factoryIds = ['hefei', 'luan'];
  function scope(data) {
    var belongs = function (item) { return factoryIds.includes(item.factoryId); };
    var orders = data.orders.filter(function (item) { return item.factories.some(function (id) { return factoryIds.includes(id); }); });
    var orderIds = orders.map(function (item) { return item.id; });
    var cases = data.cases.filter(function (item) { return orderIds.includes(item.orderId); });
    var caseIds = cases.map(function (item) { return item.id; });
    return Object.assign({}, data, { referenceFactories: data.factories, factories: data.factories.filter(function (item) { return factoryIds.includes(item.id); }),
      orders: orders, workOrders: data.workOrders.filter(belongs), people: data.people.filter(belongs), equipment: data.equipment.filter(belongs), cases: cases,
      equipmentDesk: Object.assign({}, data.equipmentDesk, { machines: data.equipmentDesk.machines.filter(belongs) }),
      agentDesk: Object.assign({}, data.agentDesk, { history: data.agentDesk.history.filter(function (item) { return caseIds.includes(item.caseId); }),
        reviews: data.agentDesk.reviews.filter(function (item) { return caseIds.includes(item.caseId); }) }) });
  }
  function extend(data, nodes, connect, node) {
    var added = [], ordinal = 0;
    function add(key, label, caption, role, category, detail, factoryId) {
      var item = node(key, label, caption || '待接入', role, 0, 0, 0, detail || caption);
      item.category = category || role; item.factoryId = factoryId;
      item.facts = [['业务对象', label], ['当前依据', detail || caption || '待接入'], ['处理边界', '只呈现状态与约束，执行结果以业务回执为准']];
      if (!/故障|受阻|风险|缺料|等待|待确认|待前序|待验收/.test(caption || '')) item.severity = 'normal';
      nodes.push(item); added.push(item); return key;
    }
    function chain(base, parent, entries, context, factoryId) {
      var previous = parent;
      entries.forEach(function (entry, index) {
        var key = base + '-' + index;
        add(key, entry[0], entry[1], entry[2], entry[3], context + '；' + entry[4], factoryId);
        connect(previous, key, entry[4]); previous = key;
      });
      return previous;
    }
    data.factories.filter(function (factory) { return factoryIds.includes(factory.id); }).forEach(function (factory) {
      var profile = data.manufacturing.profiles[factory.id], base = 'factory-' + factory.id;
      add(base, factory.name + '调度域', profile.focus, 'activity', 'activity', profile.focus, factory.id);
      connect('dispatch-plan', base, '厂内计划与跨厂约束');
      [['生产部','生产与交接'],['质量部','检验与放行'],['设备保障','点检与恢复'],['计划物流','排程与转运'],['工艺技术','工艺与参数'],['安全保障','复产与安全']].forEach(function (department) {
        var key = base + '-dept-' + department[0];
        add(key, factory.name + '·' + department[0], department[1], 'output', 'department', '部门职责节点；具体人员分配以岗位台账为准', factory.id);
        connect(base, key, '部门任务协同');
        var members = data.people.filter(function (person) { return person.factoryId === factory.id && person.department === department[0]; });
        members.forEach(function (person) { connect(key, person.id, '人员与工作成果'); });
      });
      [['计划负责人','交期与产能日历'],['工艺工程师','工艺版本与参数'],['质量负责人','检验与放行'],['物料配送岗','物料齐套与配送'],['仓储交接岗','批次与追溯'],['安全复核岗','安全点检与复产']].forEach(function (post, index) {
        var key = base + '-post-' + index;
        add(key, factory.name + '·' + post[0], '岗位待绑定', 'activity', 'personnel', post[1] + '；此为职责岗位，姓名、在岗情况与当前任务待人员台账接入', factory.id);
        connect(base, key, '岗位职责与待绑定人员');
      });
      chain(base + '-guarantee', base, [
        ['物料齐套输入',profile.material,'input','input','读取齐套与批次交接约束'],
        ['当班岗位输入',profile.staffActual + ' / ' + profile.staffPlan + ' 到岗','input','input',profile.people],
        ['开工条件判断','待核验','decision','decision','校验物料、设备、岗位与工艺版本，不自动判定可开工'],
        ['质量放行判断',profile.quality,'decision','decision','质量签收前不视作批次放行'],
        ['安全复产判断',profile.safety,'decision','decision','安全检查与设备恢复共同约束复产'],
        ['班次计划输出','候选待确认','output','output','计划版本、责任人与执行确认待接入']
      ], factory.name + '当班运行保障', factory.id);
      ['erp','mes','qms','device'].forEach(function (system) {
        var key = base + '-input-' + system;
        add(key, factory.name + '·' + system.toUpperCase() + '输入', '接入目录', 'input', 'input', '订单、工单、质量与设备信息按源系统归集，逐笔实时值以接入回执为准', factory.id);
        connect('systems', key, '源系统数据入口'); connect(key, base, '厂级信息归集');
      });
    });
    data.equipmentDesk.machines.forEach(function (machine, index) {
      if (!factoryIds.includes(machine.factoryId)) return;
      var parent = 'machine-' + index, base = 'eq-flow-' + machine.id;
      var metric = machine.metric;
      chain(base, parent, [
        ['运行参数·' + machine.code, metric ? metric.label + ' ' + metric.value + metric.unit : '待接入','input','input',metric ? metric.note : '等待设备采集'],
        ['排产窗口·' + machine.code, machine.workOrderId || '未分配工单','input','input',machine.reason],
        ['可用性校验·' + machine.code,'待核验','decision','decision','运行工况、维保、工艺适配与资质共同校验'],
        ['指令回执·' + machine.code,'待接入','output','output','接收加工、待机或检修回执后才能确认动作执行']
      ], machine.name + '；状态：' + machine.status, machine.factoryId);
      connect(base + '-2', 'dispatch-equipment', '可用性约束送设备调度');
      var maintenance = data.equipmentDesk.maintenance.find(function (item) { return item.equipmentId === machine.id; });
      if (maintenance) {
        add(base + '-maintenance', machine.code + '检修任务', maintenance.state, 'activity', 'task', maintenance.title + '；' + maintenance.owner + '；' + maintenance.condition, machine.factoryId);
        connect(base + '-maintenance', parent, '检修约束生产窗口');
      }
    });
    data.people.forEach(function (person) {
      chain('person-flow-' + person.id, person.id, [
        ['岗位任务·' + person.name,person.status,'activity','task',person.task],
        ['成果提交·' + person.name,person.acceptance,'output','output',person.result]
      ], person.role, person.factoryId);
    });
    data.workOrders.forEach(function (work) {
      var last = chain('work-flow-' + work.id, work.id, [
        ['工艺输入·' + work.id,'版本待接入','input','input','读取正式工艺版本、工序与参数'],
        ['资源匹配·' + work.id,work.status,'decision','decision','设备 ' + work.equipmentId + '；岗位 ' + work.personId],
        ['工序执行·' + work.id,work.progress + '%','activity','activity',work.result],
        ['质量验收·' + work.id,'待核验','decision','decision','以检验报告和放行签收作为验收依据'],
        ['工单回执·' + work.id,'待接入','output','output','归集报工、批次与异常处置结果']
      ], work.orderId + '；' + work.name, work.factoryId);
      connect(last, 'dispatch-execute', '工单回执归集');
    });
    var transfers = data.manufacturing.transfers || [];
    transfers.filter(function (item) { return factoryIds.includes(item.from) && factoryIds.includes(item.to); }).forEach(function (transfer) {
      var last = chain('transfer-' + transfer.id, transfer.orderId, [
        ['跨厂交接输入',transfer.state,'input','input',transfer.content],
        ['跨厂窗口判断',transfer.state,'decision','decision',transfer.impact],
        ['转运安排','待确认','activity','task',transfer.next],
        ['接收回执','待接入','output','output',transfer.owner]
      ], transfer.orderId + '；六安 → 合肥；交接窗口 ' + transfer.due, 'luan');
      connect(last, 'factory-hefei', '交接回执约束后序开工');
    });
    added.forEach(function (item) {
      // 黄金角填充不同深度，保留中央球体空间并避免节点都落在外缘。
      var angle = ordinal++ * 2.399963, depth = Math.sin(ordinal * 1.73) * 0.78;
      var radius = 0.36 + Math.sqrt((ordinal * 0.618034) % 1) * 0.88;
      item.x = Math.cos(angle) * radius; item.y = Math.sin(angle) * radius * 0.78; item.z = depth;
    });
  }
  window.HangyuNeuralFactory = { scope: scope, extend: extend };
})();
