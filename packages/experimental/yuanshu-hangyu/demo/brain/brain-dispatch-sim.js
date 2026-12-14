/** 异常分派演示脚本：AI 识别 → 总调度拆解 → 子调度并行执行 → 汇总与闭环；只生成事件序列，不发请求。 */
(function () {
  'use strict';

  function event(flowId, id, parents, kind, title, detail, lane, thought, status, extra) {
    var parentIds = parents || [];
    return Object.assign({
      flow_id: flowId,
      event: kind || 'task',
      node_id: id,
      parent_id: parentIds[0] || null,
      parent_ids: parentIds,
      title: title,
      detail: detail,
      lane: lane,
      thought: thought,
      status: status || 'done',
      requires_confirmation: false,
      confirmation_prompt: '',
      options: [],
    }, extra || {});
  }

  /** 按异常对象前缀给出子调度任务与回执内容。 */
  function branches(prefix) {
    if (prefix === 'EQ') {
      return [
        { id: 'd-eq', lane: '设备调度', title: '设备状态核查', detail: '读取设备台账与运行参数', thought: '先确认设备是否真的停机，以及是否存在并联设备可以接管。' },
        { id: 'd-plan', lane: '计划调度', title: '停机影响评估', detail: '核对受影响工单与交期', thought: '把停机窗口映射到工单，判断哪些订单会越过交期承诺。' },
        { id: 'd-log', lane: '物流调度', title: '备件与物料核查', detail: '检查备件库存与线边物料', thought: '抢修需要备件，改派需要物料；先确认两边的齐套情况。' },
        { id: 'd-qa', lane: '质量调度', title: '质量风险围堵', detail: '锁定停机前在制品批次', thought: '停机可能造成批次中断，需要先围堵可疑在制品。' },
        { id: 'd-energy', lane: '能源维保调度', title: '维修窗口安排', detail: '排定抢修与保养窗口', thought: '把抢修与计划保养合并到同一窗口，避免二次停机。' },
      ];
    }
    if (prefix === 'MAT') {
      return [
        { id: 'd-log', lane: '物流调度', title: '齐套与库存核查', detail: '核对库存、在途与安全线', thought: '先确认缺的是库存、在途还是配送延迟，处理方式完全不同。' },
        { id: 'd-plan', lane: '计划调度', title: '工单优先级重排', detail: '评估受影响工单与交期', thought: '缺料工单不能干等，需要按交期与客户等级重排优先级。' },
        { id: 'd-qa', lane: '质量调度', title: '替代料验证', detail: '校验替代料规格与放行状态', thought: '替代料能救急，但必须先确认规格与质量放行，不能直接上线。' },
        { id: 'd-eq', lane: '设备调度', title: '产能窗口核定', detail: '核对替代产线与设备余量', thought: '工单转移需要设备余量，先看瓶颈工序能不能接住。' },
        { id: 'd-log2', lane: '物流调度', title: '紧急配送波次', detail: '生成 AGV 紧急补料波次', thought: '把到料与线边补料合并成一个波次，减少往返。' },
      ];
    }
    if (prefix === 'ORD') {
      return [
        { id: 'd-plan', lane: '计划调度', title: '订单台账核查', detail: '读取订单、交期与齐套状态', thought: '先把订单事实核实清楚，再谈插单和改期。' },
        { id: 'd-eq', lane: '设备调度', title: '瓶颈产能核定', detail: '核算瓶颈工序可用余量', thought: '可承诺交期由瓶颈工序决定，先算余量再回话。' },
        { id: 'd-plan2', lane: '计划调度', title: '插单影响评估', detail: '评估对其他订单的挤占', thought: '插单不是单点决策，要看到被挤占订单的连锁影响。' },
        { id: 'd-log', lane: '物流调度', title: '物料齐套确认', detail: '确认插单所需物料齐套', thought: '插单能不能落地，取决于物料是否齐套、能否按波次送到线边。' },
        { id: 'd-qa', lane: '质量调度', title: '质量放行确认', detail: '确认检验资源与放行路径', thought: '加急不等于免检，质量放行能力也要纳入交期承诺。' },
      ];
    }
    if (prefix === 'WO') {
      return [
        { id: 'd-plan', lane: '计划调度', title: '工单进度核查', detail: '读取工序进度与停滞位置', thought: '先定位工单卡在哪一道工序，再决定改派还是等待。' },
        { id: 'd-eq', lane: '设备调度', title: '设备替代评估', detail: '核对替代设备能力与精度', thought: '替代设备必须满足工艺精度，否则改派只会制造新的质量问题。' },
        { id: 'd-log', lane: '物流调度', title: '物料齐套确认', detail: '核对后续工序物料', thought: '改派后工序顺序变化，物料配送也要跟着重排。' },
        { id: 'd-qa', lane: '质量调度', title: '质量复核', detail: '确认首件与过程检安排', thought: '改派后首件必须重新确认，不能沿用原工位的检验结论。' },
      ];
    }
    return [
      { id: 'd-plan', lane: '计划调度', title: '计划影响评估', detail: '核对工单、交期与优先级', thought: '先判断异常影响哪些工单与交期承诺。' },
      { id: 'd-eq', lane: '设备调度', title: '设备与产能核查', detail: '核对设备状态与可用产能', thought: '确认瓶颈设备是否受影响，是否存在替代产能。' },
      { id: 'd-log', lane: '物流调度', title: '物料与配送核查', detail: '核对齐套与线边库存', thought: '确认物料能否支撑改派后的开工节拍。' },
      { id: 'd-qa', lane: '质量调度', title: '质量风险核查', detail: '核对在制品与检验状态', thought: '确认异常是否影响在制品质量与放行结论。' },
      { id: 'd-energy', lane: '能源维保调度', title: '能源与维保核查', detail: '核对能耗与停机窗口', thought: '把能源与维保约束纳入同一张排程表。' },
    ];
  }

  /** 生成分派演示的定时事件批次，供页面按节奏追加。 */
  function script(anomaly, flowId) {
    var object = String(anomaly && anomaly.object ? anomaly.object : '');
    var prefix = (object.split('-')[0] || '').toUpperCase();
    var type = anomaly && anomaly.type ? anomaly.type : '自动识别';
    var list = branches(prefix);
    var batches = [];
    var add = function (delay, events) { batches.push({ delay: delay, events: events }); };

    add(400, [event(flowId, 'n0', [], 'start', '异常接入 · ' + object,
      (type === '自动识别' ? '自动识别异常对象' : type) + ' · ' + (object || '未知对象'),
      '异常源', '收到来自现场或系统的异常信号，先确认对象编号与异常类型。')]);

    add(1100, [event(flowId, 'n1', ['n0'], 'task', 'AI 识别与定级', '识别对象关联的订单、工单、设备与物料',
      'AI 中枢', '按对象编号找到关联的订单、工单、设备与物料，并按交期影响给出优先级。', 'running')]);
    add(1700, [event(flowId, 'n1', ['n0'], 'task', 'AI 识别与定级', '定级 P1 · 影响 3 张工单',
      'AI 中枢', '异常影响 3 张在制工单，其中 1 张接近交期，定级为 P1。')]);

    add(2300, [event(flowId, 'n2', ['n1'], 'task', '总调度中心接单', '汇总影响面，准备拆解任务',
      '总调度', '总调度中心接单，先汇总受影响对象，再决定任务拆解与分派范围。', 'running')]);
    add(2800, [event(flowId, 'n2', ['n1'], 'task', '总调度中心接单', '影响 3 张工单 · 2 台设备 · 1 个物料',
      '总调度', '影响面已确认：3 张工单、2 台设备、1 个关键物料，需要多单元协同。')]);

    add(3400, [event(flowId, 'n3', ['n2'], 'decision', '总调度拆解与分派判断',
      '判断是否需要子调度并行处理', '总调度',
      '这不是单一单元能处理的问题。总调度决定拆成 ' + list.length + ' 个子任务，交给专业调度并行执行。', 'running')]);
    add(4000, [event(flowId, 'n3', ['n2'], 'decision', '总调度拆解与分派判断',
      '拆解 ' + list.length + ' 个子任务 · 并行派发', '总调度',
      '任务拆解完成，按专业边界并行派发，避免串行等待。')]);

    var fanOut = list.map(function (item) {
      return event(flowId, item.id, ['n3'], 'task', item.title, item.detail, item.lane, item.thought, 'running');
    });
    add(4600, fanOut);

    list.forEach(function (item, index) {
      add(5300 + index * 700, [event(flowId, item.id, ['n3'], 'task', item.title,
        item.detail + ' · 已回执', item.lane, item.thought, 'done')]);
    });

    var allDone = 5300 + list.length * 700;
    add(allDone, [event(flowId, 's1', list.map(function (item) { return item.id; }), 'task',
      '子调度回执汇总', '汇总 ' + list.length + ' 个子任务结果', '总调度',
      '所有子调度已回执。总调度汇总影响、代价与可行性，形成候选处置方案。', 'running')]);
    add(allDone + 700, [event(flowId, 's1', list.map(function (item) { return item.id; }), 'task',
      '子调度回执汇总', '方案：改派 + 补料 + 维保窗口', '总调度',
      '综合各单元结果，给出「改派工单、紧急补料、合并维保窗口」的处置方案。')]);

    add(allDone + 1400, [event(flowId, 'c1', ['s1'], 'confirmation', '人工确认',
      '等待计划与车间确认', '人工',
      '方案涉及工单改派与交期变化，需要人工确认后才可执行。', 'waiting')]);
    add(allDone + 2300, [event(flowId, 'c1', ['s1'], 'confirmation', '人工确认',
      '已确认执行', '人工',
      '计划与车间已确认，按方案执行。')]);

    add(allDone + 3000, [event(flowId, 'r1', ['c1'], 'end', '闭环 · 改派完成',
      '工单改派、补料、维保窗口已下发', '总调度',
      '任务下发完成，调度闭环。后续由事件流继续跟踪执行回执。')]);

    return batches;
  }

  window.HangyuDispatchSim = { script: script };
})();
