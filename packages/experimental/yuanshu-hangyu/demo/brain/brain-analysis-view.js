/** 实时分析纯展示：空白画布、节点生长、连线、节点详情与新增异常表单；不读取时间、不执行写操作。 */
(function () {
  'use strict';

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  var CARD = { w: 238, h: 94 };
  var GAP = { x: 286, y: 120 };
  var KIND = {
    anomaly: '异常源', interface: '接口取数', judge: '分析判定', confirm: '人工确认', result: '结果记录',
    input: '对话消息', conclusion: '分析结论', tool: '工具调用', subagent: '子智能体', step: '编排步骤',
  };
  var STATUS = { calling: '取数中', thinking: '分析中', done: '完成', waiting: '待确认', confirmed: '已确认', rejected: '已驳回', error: '失败', stopped: '已停止' };

  var FLOW_SIZE = { w: 220, h: 88 };

  /** 按最长路径分层布局节点，并为每条连线生成三次贝塞尔路径。 */
  function layout(nodes, edges, manual) {
    var byId = {}, depth = {};
    nodes.forEach(function (node) { byId[node.id] = node; depth[node.id] = 0; });
    for (var pass = 0; pass < nodes.length; pass += 1) {
      var changed = false;
      edges.forEach(function (edge) {
        if (!byId[edge.from] || !byId[edge.to]) return;
        if (depth[edge.to] < depth[edge.from] + 1) { depth[edge.to] = depth[edge.from] + 1; changed = true; }
      });
      if (!changed) break;
    }
    var columns = {};
    nodes.forEach(function (node) {
      var column = depth[node.id] || 0;
      node.x = 26 + column * GAP.x;
      node.y = 26 + (columns[column] || 0) * GAP.y;
      columns[column] = (columns[column] || 0) + 1;
      var fixed = manual && manual[node.id];
      if (fixed) { node.x = fixed.x; node.y = fixed.y; }
    });
    var maxX = 0, maxY = 0;
    nodes.forEach(function (node) {
      maxX = Math.max(maxX, node.x + CARD.w);
      maxY = Math.max(maxY, node.y + CARD.h);
    });
    edges.forEach(function (edge) {
      var source = byId[edge.from], target = byId[edge.to];
      edge.d = source && target ? edgePath(source, target) : '';
    });
    return { width: maxX + 26, height: maxY + 26 };
  }

  /** 单条连线的三次贝塞尔路径；拖动节点时复用它即时重绘。 */
  function edgePath(source, target) {
    var x1 = source.x + CARD.w, y1 = source.y + CARD.h / 2;
    var x2 = target.x, y2 = target.y + CARD.h / 2;
    var mid = (x1 + x2) / 2;
    return 'M' + x1 + ' ' + y1 + ' C' + mid + ' ' + y1 + ' ' + mid + ' ' + y2 + ' ' + x2 + ' ' + y2;
  }

  /** 视角分类：按节点文字与泳道粗分设备、事件、人工；命中首个视角。 */
  function classifyNode(node, source) {
    var parts = [node.title, node.subtitle, node.meta, node.lane, node.event, node.thought, node.detail];
    if (source !== 'business') {
      parts = [node.title, node.subtitle, node.meta];
      (node.detail || []).forEach(function (row) { parts.push(row.label, row.value); });
    }
    var text = parts.filter(Boolean).join(' ');
    if (/设备|产线|机台|压机|工位|停机|维修|保养|EQ-/iu.test(text)) return 'device';
    if (/事件|告警|异常|故障|交期|插单|盘亏|到料|延误|改绑|EV-/iu.test(text)) return 'event';
    if (/人工|确认|人员|审核|审批|核对|决策|选择|责任人/iu.test(text)) return 'human';
    return '';
  }

  function perspectiveCounts(nodes, source) {
    var counts = { all: nodes.length, device: 0, event: 0, human: 0 };
    nodes.forEach(function (node) {
      var label = classifyNode(node, source);
      if (label && counts[label] !== undefined) counts[label] += 1;
    });
    return counts;
  }

  function perspectiveOf(state) { return state.perspective || 'all'; }

  function nodePerspectiveClass(node, state) {
    var active = perspectiveOf(state);
    if (active === 'all') return '';
    var label = classifyNode(node, state.source === 'business' ? 'business' : 'anomaly');
    return label === active ? ' is-hit' : ' is-dim';
  }

  /** 顶部视角切换：设备 / 事件 / 人工，用于从不同角度回看同一条处置链。 */
  function perspectivesHtml(state, nodes) {
    if (!nodes || !nodes.length) return '';
    var counts = perspectiveCounts(nodes, state.source === 'business' ? 'business' : 'anomaly');
    var active = perspectiveOf(state);
    return '<span class="ag-perspectives" role="tablist" aria-label="按视角查看">'
      + [['all', '全部'], ['device', '设备'], ['event', '事件'], ['human', '人工']].map(function (pair) {
        return '<button type="button" role="tab" data-ag-perspective="' + pair[0] + '" aria-selected="' + (active === pair[0]) + '">'
          + pair[1] + '<i>' + (counts[pair[0]] || 0) + '</i></button>';
      }).join('')
      + '</span>';
  }

  /** 视角摘要：把命中的节点列成可点击清单，点一下回到画布对应节点。 */
  function perspectiveListHtml(state, nodes, source) {
    var active = perspectiveOf(state);
    if (active === 'all') return '';
    var label = { device: '设备', event: '事件', human: '人工' }[active] || active;
    var rows = (nodes || []).filter(function (node) { return classifyNode(node, source) === active; });
    return '<section class="ag-persp-list" aria-label="' + esc(label) + '视角摘要"><header><b>' + esc(label) + '视角</b><span>' + rows.length + ' 个环节</span></header>'
      + (rows.length
        ? '<ul>' + rows.map(function (node) {
          var title = node.title || node.id;
          var meta = source === 'business'
            ? ([node.lane, node.status].filter(Boolean).join(' · ') || '业务环节')
            : ([KIND[node.kind] || '节点', node.meta].filter(Boolean).join(' · '));
          var id = source === 'business' ? node.node_id : node.id;
          return '<li><button type="button" data-ag-perspective-node="' + esc(id) + '"><b>' + esc(title) + '</b><small>' + esc(meta) + '</small></button></li>';
        }).join('') + '</ul>'
        : '<p class="ag-persp-empty">当前视角还没有环节，切回「全部」继续观察。</p>')
      + '</section>';
  }

  var AGENT_GROUPS = [
    { key: 'all', label: '总控 / 分析', role: '总控智能体', caption: '统一编排与汇总' },
    { key: 'device', label: '设备智能体', role: '设备', caption: '状态、停机与产能' },
    { key: 'event', label: '事件智能体', role: '事件', caption: '告警、交期与异常' },
    { key: 'human', label: '人工协同', role: '人工', caption: '确认、审核与决策' },
  ];

  function latestNodeOf(state, nodes) {
    if (!nodes || !nodes.length) return null;
    if (state.source === 'business') return nodes[nodes.length - 1];
    return nodes[nodes.length - 1];
  }

  function activeGroupOf(node, source) {
    if (!node) return '';
    return classifyNode(node, source);
  }

  /** 左侧智能体名册：每个分组一个可点击项，显示参与数量与当前状态。 */
  function rosterHtml(state, nodes) {
    var source = state.source === 'business' ? 'business' : 'anomaly';
    var latest = latestNodeOf(state, nodes);
    var latestGroup = activeGroupOf(latest, source);
    var active = perspectiveOf(state);
    var busy = state.status === 'running' || state.status === 'awaiting' || state.status === 'waiting';
    return '<aside class="ag-roster" aria-label="智能体状态">'
      + '<header><span>智能体</span><em class="is-' + esc(state.status) + '">' + (busy ? '运行中' : '待命') + '</em></header>'
      + AGENT_GROUPS.map(function (group) {
        var count = group.key === 'all' ? (nodes || []).length
          : (nodes || []).filter(function (node) { return classifyNode(node, source) === group.key; }).length;
        var running = busy && (group.key === 'all' ? !!latest : latestGroup === group.key);
        var status = running ? '处理中' : count ? '已参与 ' + count : '待命';
        return '<button type="button" class="ag-agent' + (active === group.key ? ' is-active' : '') + '" data-ag-agent="' + group.key + '" aria-pressed="' + (active === group.key) + '">'
          + '<i class="ag-agent-dot is-' + (running ? 'running' : count ? 'done' : 'idle') + '" aria-hidden="true"></i>'
          + '<span class="ag-agent-main"><b>' + esc(group.label) + '</b><small>' + esc(group.caption) + '</small></span>'
          + '<em>' + esc(status) + '</em></button>';
      }).join('')
      + '<footer>点击智能体按视角筛选画布</footer>'
      + '</aside>';
  }

  /** 左侧企业本体流程树：按过程分组展示，点击切换流程图。 */
  function owlRoster(state) {
    var owl = window.HANGYU_OWL;
    if (!owl || !Array.isArray(owl.groups)) return '';
    var collapsed = state.owlCollapsed || {};
    return '<aside class="ag-roster ag-owl-roster" aria-label="企业本体流程树">'
      + '<div class="ag-owl-root">'
      + '<span class="ag-owl-root-mark">本体</span>'
      + '<span class="ag-owl-root-text"><b>' + esc(owl.title) + '</b><small>制造企业运营系统 · ' + (owl.totalProcesses || 0) + ' 个过程</small></span>'
      + '</div>'
      + owl.groups.map(function (group) {
        var isCollapsed = !!collapsed[group.id];
        return '<div class="ag-owl-group' + (isCollapsed ? ' is-collapsed' : '') + '">'
          + '<button type="button" class="ag-owl-group-head" data-ag-owl-group="' + esc(group.id) + '" aria-expanded="' + (!isCollapsed) + '">'
          + '<i class="ag-owl-caret" aria-hidden="true">' + (isCollapsed ? '▸' : '▾') + '</i>'
          + '<span class="ag-owl-group-code">' + esc(group.code || group.id) + '</span>'
          + '<span class="ag-owl-group-name">' + esc(group.title) + '</span>'
          + '<em>' + (group.processes || []).length + '</em>'
          + '</button>'
          + '<div class="ag-owl-items">'
          + (group.processes || []).map(function (proc) {
            var active = state.owlId === proc.id;
            return '<button type="button" class="ag-owl-item' + (active ? ' is-active' : '') + '" data-ag-owl-process="' + esc(proc.id) + '" aria-pressed="' + active + '">'
              + '<span class="ag-owl-item-code">' + esc(proc.code) + '</span>'
              + '<span class="ag-owl-item-main"><b>' + esc(proc.title) + '</b><small>' + (proc.count || 0) + ' 个环节 · ' + (proc.steps || 0) + ' 步</small></span>'
              + '<i class="ag-owl-item-dot" aria-hidden="true"></i>'
              + '</button>';
          }).join('')
          + '</div></div>';
      }).join('')
      + '<footer class="ag-owl-foot">点击过程切换企业流程</footer>'
      + '</aside>';
  }

  /** 底部事件流：异常输入、工具取数、判断与人工确认按时间排列。 */
  function streamRows(state, nodes) {
    var source = state.source === 'business' ? 'business' : 'anomaly';
    var rows = [];
    if (state.anomaly) {
      rows.push({
        key: 'input', kind: '用户', title: '新增异常 ' + state.anomaly.object,
        detail: [state.anomaly.type, state.anomaly.summary].filter(Boolean).join(' · '),
        status: 'done', nodeId: '',
      });
    }
    (nodes || []).forEach(function (node, index) {
      if (source === 'business') {
        rows.push({
          key: node.node_id || 'b' + index, kind: '事件', title: node.title || node.node_id,
          detail: [node.lane, node.event, node.thought || node.detail].filter(Boolean).join(' · '),
          status: node.status || 'done', nodeId: node.node_id || '',
        });
      } else {
        rows.push({
          key: node.id || 'a' + index, kind: KIND[node.kind] || '节点', title: node.title,
          detail: [node.subtitle, node.meta].filter(Boolean).join(' · '),
          status: node.status || 'done', nodeId: node.id || '',
        });
      }
    });
    return rows;
  }

  function streamHtml(state, nodes) {
    var rows = streamRows(state, nodes);
    var collapsed = state.streamCollapsed;
    var height = Math.max(60, Math.min(360, state.streamHeight || 150));
    if (collapsed) height = 34;
    var body = rows.length ? rows.map(function (row) {
      return '<button type="button" class="ag-stream-row is-' + esc(row.status) + '"' + (row.nodeId ? ' data-ag-stream-node="' + esc(row.nodeId) + '"' : ' disabled') + '>'
        + '<span class="ag-stream-kind">' + esc(row.kind) + '</span>'
        + '<b>' + esc(row.title) + '</b>'
        + '<small>' + esc(row.detail || '') + '</small>'
        + '<em>' + esc({ done: '完成', running: '进行中', waiting: '待确认', error: '失败', stopped: '已停止' }[row.status] || row.status) + '</em></button>';
    }).join('') : '<p class="ag-stream-empty">还没有事件，新增异常或开始业务处置后，这里会显示处理过程。</p>';
    return '<section class="ag-stream-panel' + (collapsed ? ' is-collapsed' : '') + '" style="height:' + height + 'px" data-ag-stream-panel aria-label="事件流">'
      + '<div class="ag-stream-resize" data-ag-stream-resize role="separator" aria-orientation="horizontal" aria-label="拖动调整事件流高度"></div>'
      + '<header class="ag-stream-head"><span>事件流</span><em>' + rows.length + ' 条</em>'
      + '<button type="button" data-ag-stream-toggle aria-label="' + (collapsed ? '展开' : '收起') + '">' + (collapsed ? '展开' : '收起') + '</button></header>'
      + '<div class="ag-stream-body">' + body + '</div>'
      + '</section>';
  }

  /** 顶部标题、实时统计与操作按钮。 */
  function header(state) {
    var counts = state.counts || { interfaces: 0, judges: 0 };
    var anomaly = state.status === 'running' || state.status === 'awaiting';
    var source = state.source || 'anomaly';
    var business = source === 'business';
    var overview = window.HangyuScheduleView && window.HangyuScheduleView.isOverview(state);
    var owlActive = !!state.owlActive;
    var realtime = state.flowMode === 'realtime';
    var conversation = realtime && source === 'conversation';
    var convNodes = state.graphs && state.graphs.conversation && Array.isArray(state.graphs.conversation.nodes)
      ? state.graphs.conversation.nodes : [];
    var convCounts = { input: 0, conclusion: 0, tool: 0 };
    convNodes.forEach(function (node) {
      if (convCounts[node.kind] !== undefined) convCounts[node.kind] += 1;
    });
    var flowNodes = state.flow && state.flow.nodes ? state.flow.nodes : [];
    var flowDecisions = flowNodes.filter(function (node) { return node.event === 'decision'; });
    var schedule = window.HANGYU_SCHEDULE || null;
    var unitId = state.overviewUnit || 'GM';
    var unit = schedule && Array.isArray(schedule.units)
      ? schedule.units.find(function (item) { return item.id === unitId; }) : null;
    var unitScoped = !!(overview && unit && unitId !== 'GM');
    var unitStages = unitScoped && schedule && typeof schedule.stagesFor === 'function'
      ? schedule.stagesFor(unitId).length : 0;
    var chip = overview ? (unitScoped ? '单元调度' : '调度运行中')
      : conversation ? (convNodes.length ? '对话分析' : '等待对话')
      : business ? (owlActive ? '企业本体流程' : '实时分析流程')
      : state.status === 'running' ? '实时分析中'
        : state.status === 'waiting' ? (state.localDemo ? '等待人工确认' : '等待智能问答')
        : state.status === 'awaiting' ? '待人工确认'
          : state.status === 'done' ? '分析完成'
            : state.status === 'stopped' ? '已停止'
              : state.status === 'error' ? '分析失败' : '等待异常';
    var running = anomaly;
    return '<header class="ag-header">'
      + '<span class="ag-kicker ag-brand">元枢智慧脑 · 实时分析</span>'
      + '<div class="ag-controls"><span class="ag-flow-modes" role="tablist" aria-label="流程类型">'
      + '<button type="button" role="tab" data-ag-flow-mode="ontology" aria-selected="' + !realtime + '" class="' + (!realtime ? 'is-active' : '') + '">企业本体</button>'
      + '<button type="button" role="tab" data-ag-flow-mode="realtime" aria-selected="' + realtime + '" class="' + (realtime ? 'is-active' : '') + '">实时分析</button>'
      + '</span>'
      + (realtime ? '<span class="ag-sources" role="tablist" aria-label="画布来源">'
      + '<button type="button" role="tab" data-ag-source="anomaly" aria-selected="' + (source === 'anomaly') + '">异常分析<i>' + (state.anomalyCount != null ? state.anomalyCount : (state.nodes || []).length) + '</i></button>'
      + '<button type="button" role="tab" data-ag-source="conversation" aria-selected="' + (source === 'conversation') + '">对话分析<i>' + convNodes.length + '</i></button>'
      + '<button type="button" role="tab" data-ag-source="business" aria-selected="' + (source === 'business') + '">' + (overview ? '调度流程' : owlActive ? '企业本体流程' : '实时分析流程') + '<i>' + flowNodes.length + '</i></button>'
      + '</span>' : '')
      + (realtime && business ? '<span class="ag-view-switch">' + [['process', '流程'], ['collab', '协作'], ['thought', '思维链']].map(function (pair) {
        return '<button type="button" class="ag-view-btn' + (state.flowView === pair[0] ? ' is-active' : '') + '" data-ag-flow-view="' + pair[0] + '">' + pair[1] + '</button>';
      }).join('') + '</span>' : '')
      + (realtime && !overview ? perspectivesHtml(state, business ? flowNodes : (state.nodes || [])) : '')
      + '<span class="ag-state is-' + esc(state.status) + '">' + esc(chip) + '</span>'
      + (unitScoped
        ? '<span class="ag-stat">环节 <b>' + flowNodes.length + '</b></span><span class="ag-stat">阶段 <b>' + unitStages + '</b></span><span class="ag-stat">调度单元 <b>1/6</b></span>'
        : overview
        ? '<span class="ag-stat">产线 <b>8</b></span><span class="ag-stat">调度单元 <b>6</b></span><span class="ag-stat">调度方式 <b>6</b></span>'
        : conversation
          ? '<span class="ag-stat">消息 <b>' + convCounts.input + '</b></span><span class="ag-stat">结论 <b>' + convCounts.conclusion + '</b></span><span class="ag-stat">工具 <b>' + convCounts.tool + '</b></span>'
        : business
          ? '<span class="ag-stat">环节 <b>' + flowNodes.length + '</b></span><span class="ag-stat">判断 <b>' + flowDecisions.length + '</b></span>'
          : '<span class="ag-stat">接口 <b>' + esc(counts.interfaces) + '</b></span><span class="ag-stat">判定 <b>' + esc(counts.judges) + '</b></span><span class="ag-stat">节点 <b>' + esc((state.nodes || []).length) + '</b></span>')
      + '<button type="button" class="is-primary" data-ag-add' + (running ? ' disabled' : '') + '>＋ 新增异常</button>'
      + (overview ? '' : '<button type="button" data-ag-stop' + (running ? '' : ' disabled') + '>停止</button>'
        + '<button type="button" data-ag-clear' + (running || !(state.anomalyCount || (state.nodes || []).length || flowNodes.length || state.flow) ? ' disabled' : '') + '>清空</button>')
      + '<span class="ag-zoom"><button type="button" data-ag-zoom-out aria-label="缩小画布">−</button>'
        + '<b>' + Math.round((state.zoom || 1) * 100) + '%</b>'
        + '<button type="button" data-ag-zoom-in aria-label="放大画布">＋</button>'
        + (business ? '<button type="button" data-ag-fit title="自适应全显示">自适应</button>' : '')
        + '<button type="button" data-ag-zoom-reset>复位</button></span>'
      + '</div></header>';
  }

  function nodeCard(node, state) {
    var selected = node.id === state.selectedId;
    var status = node.status || 'done';
    return '<button type="button" class="ag-node is-' + esc(node.kind) + ' is-' + esc(status) + (selected ? ' is-selected' : '') + nodePerspectiveClass(node, Object.assign({}, state, { source: 'anomaly' })) + '"'
      + ' data-ag-node="' + esc(node.id) + '" style="left:' + node.x + 'px;top:' + node.y + 'px"'
      + ' aria-pressed="' + selected + '" aria-label="' + esc(KIND[node.kind] + '：' + node.title + '，' + (STATUS[status] || '完成')) + '">'
      + '<header><span class="ag-kind">' + esc(KIND[node.kind] || '节点') + '</span>'
      + '<i class="ag-dot is-' + esc(status) + '" aria-hidden="true"></i><em>' + esc(STATUS[status] || '完成') + '</em></header>'
      + '<strong>' + esc(node.title) + '</strong>'
      + (node.subtitle ? '<small>' + esc(node.subtitle) + '</small>' : '')
      + (node.meta ? '<p>' + esc(node.meta) + '</p>' : '')
      + '</button>';
  }

  /** 固定参照：AI 在知识库、本体、业务库与实时信息支撑下分析异常的通用流程。 */
  function blueprint() {
    var sources = [
      ['知识库', '规则、案例与处置经验'],
      ['本体信息', '对象关系、流程与约束'],
      ['业务数据库', '订单、工单、设备、物料'],
      ['实时信息', '告警、状态与交期变化 · 持续轮询'],
    ];
    return '<div class="ag-blueprint">'
      + '<header class="ag-bp-head"><div><span>固定参照</span><b>通用异常分析流程</b></div>'
      + '<p>AI 在知识库、本体信息、业务数据库与实时信息的支撑下识别异常，按需轮询取数并交叉研判；证据不足时回到取数环节，直到证据充分或达到轮询上限，再给出可确认的处置建议。</p></header>'
      + '<div class="ag-bp-flow">'
      + '<article class="ag-bp-node is-input"><span>输入</span><b>异常进入</b><small>用户新增或事件流识别</small></article>'
      + '<i class="ag-bp-arrow" aria-hidden="true"></i>'
      + '<article class="ag-bp-node is-ai"><span>AI</span><b>理解与拆解</b><small>识别对象、类型与影响范围</small></article>'
      + '<i class="ag-bp-arrow" aria-hidden="true"></i>'
      + '<div class="ag-bp-col"><span class="ag-bp-col-label">按需获取</span>'
      + sources.map(function (item) {
        return '<article class="ag-bp-source"><i>' + esc(item[0]) + '</i><small>' + esc(item[1]) + '</small></article>';
      }).join('')
      + '</div>'
      + '<i class="ag-bp-arrow" aria-hidden="true"></i>'
      + '<article class="ag-bp-node is-judge"><span>研判</span><b>交叉验证与判断</b><small>证据对齐规则；不足则继续取数</small></article>'
      + '<i class="ag-bp-arrow" aria-hidden="true"></i>'
      + '<article class="ag-bp-node is-suggest"><span>建议</span><b>生成处置建议</b><small>方案、依据与预期影响</small></article>'
      + '<i class="ag-bp-arrow" aria-hidden="true"></i>'
      + '<article class="ag-bp-node is-human"><span>确认</span><b>人工确认与记录</b><small>确认后闭环，不回写生产</small></article>'
      + '<div class="ag-bp-loop" aria-hidden="true"><span>证据不足 · 继续轮询取数</span></div>'
      + '</div>'
      + '<footer class="ag-bp-foot"><span>实时信息与业务库按需轮询取数；研判未通过会回到取数环节，直到证据充分或达到轮询上限。</span></footer>'
      + '</div>';
  }

  /** 画布：节点保持可见，连线随取数状态点亮。 */
  function stage(state) {
    var nodes = state.nodes || [], edges = state.edges || [];
    if (!nodes.length) {
      if (state.source === 'conversation') {
        return '<section class="ag-stage" aria-label="对话分析画布"><div class="ag-empty">'
          + '<b>等待对话</b><p>当前会话里的提问、AI 结论与工具调用会实时出现在这里；在对话入口发起交流后，画布会按会话轨迹自动生长。</p>'
          + '</div></section>';
      }
      return '<section class="ag-stage ag-stage-blueprint" aria-label="通用异常分析流程">'
        + blueprint()
        + (state.error ? '<p class="ag-empty-error">' + esc(state.error) + '</p>' : '')
        + '</section>';
    }
    var zoom = state.zoom || 1;
    var size = layout(nodes, edges, state.manual);
    return '<section class="ag-stage" aria-label="分析画布" data-ag-stage><div class="ag-canvas" data-ag-canvas style="width:' + Math.round(size.width * zoom) + 'px;height:' + Math.round(size.height * zoom) + 'px">'
      + '<div class="ag-zoom-layer" style="width:' + size.width + 'px;height:' + size.height + 'px;transform:scale(' + zoom + ')">'
      + '<svg class="ag-edges" width="' + size.width + '" height="' + size.height + '" aria-hidden="true"><defs><marker id="ag-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0 L10 5 L0 10 z"/></marker></defs>'
      + edges.map(function (edge) {
        return '<path class="ag-edge is-' + esc(edge.status || 'done') + '" d="' + esc(edge.d) + '" marker-end="url(#ag-arrow)"/>';
      }).join('')
      + '</svg>'
      + nodes.map(function (node) { return nodeCard(node, state); }).join('')
      + '</div></div>'
      + (state.error ? '<p class="ag-error" role="alert">' + esc(state.error) + '</p>' : '')
      + '</section>';
  }

  function detailRows(node) {
    if (!node.detail || !node.detail.length) return '';
    return '<dl class="ag-detail-list">' + node.detail.map(function (row) {
      return '<div><dt>' + esc(row.label) + '</dt><dd>' + esc(row.value) + '</dd></div>';
    }).join('') + '</dl>';
  }

  /** 右侧节点详情：请求、返回摘要、判定依据与依赖节点。 */
  function detail(state) {
    var active = perspectiveOf(state);
    if (active !== 'all' && state.source !== 'business' && !state.selectedId) {
      return '<aside class="ag-detail" aria-label="视角摘要">'
        + '<header><span>' + esc({ device: '设备', event: '事件', human: '人工' }[active] || active) + '视角</span></header>'
        + perspectiveListHtml(state, state.nodes || [], 'anomaly')
        + '</aside>';
    }
    if (!state.selectedId) return '';
    var node = (state.nodes || []).find(function (entry) { return entry.id === state.selectedId; });
    if (!node) return '';
    var deps = (node.deps || []).map(function (id) {
      var dep = (state.nodes || []).find(function (entry) { return entry.id === id; });
      return dep ? dep.title : id;
    });
    return '<aside class="ag-detail" aria-label="节点详情"><header><span>' + esc(KIND[node.kind] || '节点') + '</span>'
      + '<button type="button" data-ag-close aria-label="收起节点详情">×</button></header>'
      + '<h2>' + esc(node.title) + '</h2>'
      + '<p class="ag-detail-status is-' + esc(node.status || 'done') + '">' + esc(STATUS[node.status || 'done'] || '完成') + '</p>'
      + (node.subtitle ? '<p class="ag-detail-sub">' + esc(node.subtitle) + '</p>' : '')
      + detailRows(node)
      + (deps.length ? '<section><h3>依赖节点</h3><ul class="ag-deps">' + deps.map(function (label) { return '<li>' + esc(label) + '</li>'; }).join('') + '</ul></section>' : '')
      + '<footer>' + (state.source === 'conversation'
        ? '节点来自当前工作区会话轨迹，只读显示，不写回会话。'
        : '节点来自一次真实只读请求或一次快照判定；不写回生产。') + '</footer></aside>';
  }

  /** 新增异常表单：可从当前场景事件里挑，也可手填编号。 */
  function dialog(state) {
    if (!state.dialogOpen) return '';
    var draft = state.dialog || {};
    var types = ['自动识别', '停机', '盘亏', '插单', '交期提前', '延误', '改绑', '人工异常'];
    return '<div class="ag-dialog-backdrop" data-ag-dialog>'
      + '<section class="ag-dialog" role="dialog" aria-modal="true" aria-labelledby="ag-dialog-title">'
      + '<header><div><span>新增异常</span><h2 id="ag-dialog-title">交给 AI 的一条异常</h2></div>'
      + '<button type="button" class="ag-close" data-ag-dialog-close aria-label="关闭">×</button></header>'
      + '<label>异常对象编号<input type="text" data-ag-input="object" value="' + esc(draft.object || '') + '" placeholder="如 EQ-BODY-01、MAT-KIT-06、ORD-025" autocomplete="off"></label>'
      + '<label>异常类型<select data-ag-input="type">' + types.map(function (type) {
        return '<option value="' + esc(type) + '"' + ((draft.type || '自动识别') === type ? ' selected' : '') + '>' + esc(type) + '</option>';
      }).join('') + '</select></label>'
      + '<label>补充描述<textarea data-ag-input="summary" rows="2" placeholder="可选，例如：压机故障停机，产线等料">' + esc(draft.summary || '') + '</textarea></label>'
      + (state.suggestions && state.suggestions.length
        ? '<section class="ag-suggest"><h3>当前场景里的异常</h3><div>' + state.suggestions.map(function (item) {
          return '<button type="button" data-ag-suggest="' + esc(item.event_id) + '"><b>' + esc(item.type) + '</b><span>' + esc(item.object) + '</span><small>' + esc(item.summary) + '</small></button>';
        }).join('') + '</div></section>'
        : (state.suggestionsLoading ? '<p class="ag-quiet">正在读取当前场景事件…</p>' : ''))
      + (draft.error ? '<p class="ag-form-error" role="alert">' + esc(draft.error) + '</p>' : '')
      + '<div class="ag-dialog-actions"><button type="button" data-ag-dialog-close>取消</button><button type="button" class="is-primary" data-ag-submit>确认并带入问答</button></div>'
      + '</section></div>';
  }

  /** 人工确认弹窗：确认后继续记录结论，驳回则终止。 */
  function confirm(state) {
    if (!state.confirmOpen) return '';
    var plan = state.plan || { title: '', steps: [] };
    return '<div class="ag-dialog-backdrop" data-ag-confirm>'
      + '<section class="ag-dialog ag-confirm" role="dialog" aria-modal="true" aria-labelledby="ag-confirm-title">'
      + '<header><div><span>人工确认</span><h2 id="ag-confirm-title">方案需要人工确认后才可执行</h2></div>'
      + '<button type="button" class="ag-close" data-ag-confirm-close aria-label="稍后处理">×</button></header>'
      + '<p>' + esc(state.anomaly ? state.anomaly.object : '') + '：' + esc(plan.title) + '</p>'
      + '<ol class="ag-plan">' + plan.steps.slice(0, 4).map(function (step) { return '<li>' + esc(step) + '</li>'; }).join('') + '</ol>'
      + '<div class="ag-dialog-actions"><button type="button" data-ag-reject>驳回并终止</button><button type="button" class="is-primary" data-ag-confirm-ok>确认并继续</button></div>'
      + '<small>确认只记录在演示视图，不发布排产、不下单、不记账。</small>'
      + '</section></div>';
  }

  /** 业务处置流程的动态布局：按父子依赖分层，事件到达后自动重排。 */
  /** 流程视角：从左至右的横向依赖图；同列分支上下排开，自动减少连线交叉。 */
  function flowLayout(flow) {
    var nodes = flow && Array.isArray(flow.nodes) ? flow.nodes.slice() : [];
    if (!nodes.length) return { width: 0, height: 0, edges: [], positions: {}, lanes: [] };
    var byId = {}, depth = {}, parents = {}, children = {};
    nodes.forEach(function (node) {
      byId[node.node_id] = node;
      depth[node.node_id] = 0;
    });
    var edges = (flow.edges && flow.edges.length ? flow.edges : nodes.reduce(function (list, node) {
      var links = Array.isArray(node.parent_ids) && node.parent_ids.length ? node.parent_ids : (node.parent_id ? [node.parent_id] : []);
      links.forEach(function (parent) { list.push({ from: parent, to: node.node_id }); });
      return list;
    }, [])).filter(function (edge) { return byId[edge.from] && byId[edge.to]; });
    edges.forEach(function (edge) {
      (children[edge.from] = children[edge.from] || []).push(edge.to);
      (parents[edge.to] = parents[edge.to] || []).push(edge.from);
    });
    for (var pass = 0; pass < nodes.length; pass += 1) {
      var changed = false;
      edges.forEach(function (edge) {
        if (depth[edge.to] < depth[edge.from] + 1) {
          depth[edge.to] = depth[edge.from] + 1;
          changed = true;
        }
      });
      if (!changed) break;
    }
    var layers = [], maxDepth = 0;
    nodes.forEach(function (node) {
      var level = depth[node.node_id] || 0;
      (layers[level] = layers[level] || []).push(node);
      maxDepth = Math.max(maxDepth, level);
    });
    function positionsOf(layer) {
      var map = {};
      layer.forEach(function (node, index) { map[node.node_id] = index; });
      return map;
    }
    function barycenter(node, neighbors, positions) {
      var values = (neighbors[node.node_id] || []).map(function (id) { return positions[id]; }).filter(function (value) { return value != null; });
      if (!values.length) return null;
      return values.reduce(function (sum, value) { return sum + value; }, 0) / values.length;
    }
    function orderLayer(layer, positions, neighborMap) {
      var current = positionsOf(layer);
      layer.sort(function (left, right) {
        var a = barycenter(left, neighborMap, positions);
        var b = barycenter(right, neighborMap, positions);
        if (a == null && b == null) return current[left.node_id] - current[right.node_id];
        if (a == null) return 1;
        if (b == null) return -1;
        return a === b ? current[left.node_id] - current[right.node_id] : a - b;
      });
    }
    // 上下来回扫描，以相邻列的重心排序，尽量缩短连线并减少交叉。
    for (var sweep = 0; sweep < 3; sweep += 1) {
      for (var down = 1; down <= maxDepth; down += 1) {
        if (layers[down - 1] && layers[down]) orderLayer(layers[down], positionsOf(layers[down - 1]), parents);
      }
      for (var up = maxDepth - 1; up >= 0; up -= 1) {
        if (layers[up + 1] && layers[up]) orderLayer(layers[up], positionsOf(layers[up + 1]), children);
      }
    }
    var maxTitle = 0;
    nodes.forEach(function (node) { maxTitle = Math.max(maxTitle, String(node.title || '').length); });
    var left = 40, top = 40, nodeH = 126, rowGap = 48;
    var nodeW = Math.max(230, Math.min(310, 190 + maxTitle * 4));
    var colGap = nodeW + 96;
    var maxRows = 0;
    layers.forEach(function (layer) { maxRows = Math.max(maxRows, layer.length); });
    var maxHeight = maxRows * nodeH + Math.max(0, maxRows - 1) * rowGap;
    layers.forEach(function (layer, level) {
      var layerHeight = layer.length * nodeH + Math.max(0, layer.length - 1) * rowGap;
      var startY = top + (maxHeight - layerHeight) / 2;
      layer.forEach(function (node, index) {
        node.__x = left + level * colGap + (Number(node.__dx) || 0);
        node.__y = startY + index * (nodeH + rowGap) + (Number(node.__dy) || 0);
        node.__w = nodeW;
        node.__h = nodeH;
      });
    });
    edges.forEach(function (edge) {
      var from = byId[edge.from], to = byId[edge.to];
      var x1 = from.__x + from.__w, y1 = from.__y + from.__h / 2;
      var x2 = to.__x, y2 = to.__y + to.__h / 2;
      var bend = Math.max(30, Math.abs(x2 - x1) / 2);
      edge.d = 'M' + x1 + ' ' + y1 + ' C' + (x1 + bend) + ' ' + y1 + ' ' + (x2 - bend) + ' ' + y2 + ' ' + x2 + ' ' + y2;
    });
    var positions = {};
    nodes.forEach(function (node) { positions[node.node_id] = { x: node.__x, y: node.__y, w: node.__w, h: node.__h }; });
    return {
      width: left * 2 + maxDepth * colGap + nodeW,
      height: top * 2 + maxHeight,
      edges: edges,
      positions: positions,
      lanes: [],
    };
  }

  function flowConfirmDialog(state) {
    var item = state.flowConfirm;
    if (!item) return '';
    var options = item.options && item.options.length ? item.options : ['确认', '驳回'];
    return '<div class="ag-dialog-backdrop" data-ag-flow-confirm>'
      + '<section class="ag-dialog ag-flow-confirm" role="dialog" aria-modal="true" aria-labelledby="ag-flow-confirm-title">'
      + '<header><div><span>人工核对</span><h2 id="ag-flow-confirm-title">' + esc(item.title) + '</h2></div></header>'
      + '<p>' + esc(item.confirmation_prompt || item.detail || '该步骤需要人员核对后才能继续。') + '</p>'
      + '<div class="ag-dialog-actions">' + options.map(function (choice) {
        return '<button type="button" class="' + (choice === '驳回' ? '' : 'is-primary') + '" data-ag-flow-choice="' + esc(choice) + '">' + esc(choice) + '</button>';
      }).join('') + '</div>'
      + '<small>确认后会把选择写回当前智能问答会话，由模型继续处置；不直接写生产。</small>'
      + '</section></div>';
  }

  function flowNodeHtml(node, state, position, index) {
    var kindLabel = { start: '开始', task: '任务', decision: '判断', subflow: '子流程', confirmation: '人工核对', conclusion: '结论', route: '去向', end: '结束' };
    var kind = kindLabel[node.event] || '任务';
    var selected = state.bizSelected === node.node_id;
    var detail = node.detail || '';
    var animation = node.__anim === 'enter' ? ' is-entering' : node.__anim === 'update' ? ' is-updating' : '';
    var live = node.status === 'running' ? ' is-running' : '';
    var total = state.flow && state.flow.nodes ? state.flow.nodes.length : 1;
    var step = String(index + 1).padStart(2, '0');
    var letter = String.fromCharCode(65 + (index % 26));
    var tone = ['a', 'b', 'c'][index % 3];
    var progress = Math.round(((index + 1) / Math.max(1, total)) * 100);
    return '<div class="ag-biz-node tone-' + tone + ' is-' + esc(node.event) + (selected ? ' is-selected' : '') + live + animation + nodePerspectiveClass(node, state)
      + '" data-ag-biz-node="' + esc(node.node_id) + '" data-ag-biz-kind="' + esc(kind)
      + '" data-ag-biz-title="' + esc(node.title) + '" data-ag-biz-sub="' + esc(node.lane || '') + '" data-ag-biz-detail="' + esc(detail)
      + '" role="button" tabindex="0" aria-pressed="' + selected + '" aria-label="' + esc(kind + '：' + node.title + '。' + detail) + '"'
      + ' style="left:' + position.x + 'px;top:' + position.y + 'px;width:' + position.w + 'px;height:' + position.h + 'px;--i:' + Math.min(index, 5) + '">'
      + '<span class="ag-biz-badge"><i>' + step + '</i></span>'
      + '<span class="ag-biz-model">MODEL ' + letter + '</span>'
      + '<span class="ag-biz-kind">' + esc(kind) + '</span>'
      + '<strong>' + esc(node.title) + '</strong>'
      + '<small>' + esc(detail || node.lane || '—') + '</small>'
      + '<span class="ag-biz-stagebar"><i>STAGE ' + step + '/' + String(total).padStart(2, '0') + '</i><b><em style="width:' + progress + '%"></em></b></span></div>';
  }

  /** 协作视角：角色/泳道做列，事件按发生顺序纵向排列，显示谁把信息交给谁。 */
  function collabLayout(flow) {
    var nodes = flow && Array.isArray(flow.nodes) ? flow.nodes.slice() : [];
    if (!nodes.length) return { width: 0, height: 0, edges: [], positions: {}, actors: [] };
    var byId = {}, laneOf = {}, actorOrder = [], actorIndex = {};
    nodes.forEach(function (node, index) {
      byId[node.node_id] = node;
      var lane = String(node.lane || '业务处置').trim() || '业务处置';
      laneOf[node.node_id] = lane;
      if (actorIndex[lane] === undefined) {
        actorIndex[lane] = actorOrder.length;
        actorOrder.push(lane);
      }
    });
    var edges = (flow.edges && flow.edges.length ? flow.edges : nodes.reduce(function (list, node) {
      var parents = Array.isArray(node.parent_ids) && node.parent_ids.length ? node.parent_ids : (node.parent_id ? [node.parent_id] : []);
      parents.forEach(function (parent) { list.push({ from: parent, to: node.node_id }); });
      return list;
    }, [])).filter(function (edge) { return byId[edge.from] && byId[edge.to]; });
    var left = 40, actorW = 260, top = 100, rowGap = 172, nodeW = 230, nodeH = 126;
    nodes.forEach(function (node, index) {
      node.__x = left + actorIndex[laneOf[node.node_id]] * actorW + 15 + (Number(node.__dx) || 0);
      node.__y = top + index * rowGap + (Number(node.__dy) || 0);
      node.__w = nodeW;
      node.__h = nodeH;
    });
    edges.forEach(function (edge) {
      var from = byId[edge.from], to = byId[edge.to];
      var x1 = from.__x + from.__w / 2, y1 = from.__y + from.__h;
      var x2 = to.__x + to.__w / 2, y2 = to.__y;
      edge.d = 'M' + x1 + ' ' + y1 + ' C' + x1 + ' ' + (y1 + 26) + ' ' + x2 + ' ' + (y2 - 26) + ' ' + x2 + ' ' + y2;
    });
    var positions = {};
    nodes.forEach(function (node) { positions[node.node_id] = { x: node.__x, y: node.__y, w: node.__w, h: node.__h }; });
    var actors = actorOrder.map(function (label, index) {
      return { label: label, x: left + index * actorW + 15, w: nodeW };
    });
    return { width: left + actors.length * actorW + 30, height: top + nodes.length * rowGap + 20, edges: edges, positions: positions, actors: actors };
  }

  var NETWORK_PATTERNS = [
    [/EQ-[A-Za-z0-9-]+/g, 'device'], [/WO-\d+-\d+/g, 'workorder'], [/ORD-\d+/g, 'order'],
    [/MAT-[A-Za-z0-9-]+/g, 'material'], [/EV-\d+/g, 'event'], [/KB-[A-Za-z0-9-]+/g, 'knowledge'],
    [/\b[PS]-[A-Za-z-]+\b/g, 'rule'],
  ];

  /** 网络视图：把环节、泳道和引用到的设备/工单/订单/物料/事件/知识连成一张力导向图。 */
  function networkLayout(flow) {
    var nodes = [], index = {}, edges = [];
    function add(key, label, cat, anchorId) {
      if (index[key]) return index[key];
      var node = { key: key, label: label, cat: cat, anchor: anchorId || '', degree: 0, x: 0, y: 0 };
      index[key] = node;
      nodes.push(node);
      return node;
    }
    function link(a, b) {
      if (!a || !b || a === b) return;
      edges.push([a, b]);
      a.degree += 1;
      b.degree += 1;
    }
    flow.nodes.forEach(function (node) {
      var lane = add('lane:' + (node.lane || '业务'), node.lane || '业务', 'lane');
      var main = add('f:' + node.node_id, node.title || node.node_id, classifyNode(node, 'business') || 'flow', node.node_id);
      link(main, lane);
      (node.parent_ids && node.parent_ids.length ? node.parent_ids : (node.parent_id ? [node.parent_id] : []))
        .forEach(function (parent) { link(index['f:' + parent], main); });
      var text = [node.title, node.detail, node.thought].filter(Boolean).join(' ');
      NETWORK_PATTERNS.forEach(function (pattern) {
        var found = text.match(pattern[0]);
        if (!found) return;
        found.forEach(function (code) {
          link(main, add('e:' + pattern[1] + ':' + code, code, pattern[1]));
        });
      });
    });
    var width = 0, height = 0;
    if (!nodes.length) return { nodes: nodes, edges: edges, width: 0, height: 0 };
    var radius = Math.max(220, Math.sqrt(nodes.length) * 58);
    var seed = 20261209;
    var rand = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    nodes.forEach(function (node) {
      var angle = rand() * Math.PI * 2;
      var r = radius * (0.25 + rand() * 0.75);
      node.x = Math.cos(angle) * r;
      node.y = Math.sin(angle) * r;
    });
    for (var step = 0; step < 260; step += 1) {
      var k = radius * 0.55;
      for (var i = 0; i < nodes.length; i += 1) {
        var a = nodes[i];
        for (var j = i + 1; j < nodes.length; j += 1) {
          var b = nodes[j];
          var dx = a.x - b.x, dy = a.y - b.y;
          var dist = Math.max(14, Math.sqrt(dx * dx + dy * dy));
          var force = (k * k) / dist / dist * 18;
          var fx = dx / dist * force, fy = dy / dist * force;
          a.x += fx; a.y += fy; b.x -= fx; b.y -= fy;
        }
      }
      edges.forEach(function (edge) {
        var a = edge[0], b = edge[1];
        var dx = b.x - a.x, dy = b.y - a.y;
        var dist = Math.max(12, Math.sqrt(dx * dx + dy * dy));
        var want = 92;
        var force = (dist - want) * 0.045;
        var fx = dx / dist * force, fy = dy / dist * force;
        a.x += fx; a.y += fy; b.x -= fx; b.y -= fy;
      });
      nodes.forEach(function (node) {
        node.x *= 0.994;
        node.y *= 0.994;
        if (Math.abs(node.x) > radius * 1.6) node.x = Math.sign(node.x) * radius * 1.6;
        if (Math.abs(node.y) > radius * 1.6) node.y = Math.sign(node.y) * radius * 1.6;
      });
    }
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodes.forEach(function (node) {
      minX = Math.min(minX, node.x); maxX = Math.max(maxX, node.x);
      minY = Math.min(minY, node.y); maxY = Math.max(maxY, node.y);
    });
    var pad = 60;
    nodes.forEach(function (node) { node.x = node.x - minX + pad; node.y = node.y - minY + pad; });
    width = maxX - minX + pad * 2;
    height = maxY - minY + pad * 2;
    return { nodes: nodes, edges: edges, width: Math.max(560, width), height: Math.max(420, height), pad: pad };
  }

  var NETWORK_COLORS = {
    lane: '#d9efff', flow: '#7395b7', device: '#4f8dff', event: '#ffc94d', human: '#b18cff',
    order: '#ff6fa5', workorder: '#3ce6a0', material: '#ff9f5a', rule: '#8caece', knowledge: '#35e0ff',
  };

  /** 网络视图渲染：圆形节点、细曲线、少量关键标签，保持大图般的关系网观感。 */
  function networkSvg(layout) {
    var nodes = layout.nodes;
    var byKey = {};
    nodes.forEach(function (node) { byKey[node.key] = node; });
    function radiusOf(node) {
      if (node.cat === 'lane') return 10;
      if (node.anchor) return 5 + Math.min(4, node.degree);
      return 2.6 + Math.min(4, node.degree * 0.9);
    }
    var edgeSvg = layout.edges.map(function (edge) {
      var a = edge[0], b = edge[1];
      var mx = (a.x + b.x) / 2 + (b.y - a.y) * 0.12;
      var my = (a.y + b.y) / 2 - (b.x - a.x) * 0.12;
      return '<path d="M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1) + '"/>';
    }).join('');
    var labeled = nodes.filter(function (node) {
      if (node.cat === 'lane') return true;
      if (node.anchor) return true;
      return node.degree >= 2 && node.cat !== 'rule';
    }).slice(0, 24);
    var nodeSvg = nodes.map(function (node) {
      var r = radiusOf(node);
      var color = NETWORK_COLORS[node.cat] || '#7395b7';
      var attrs = node.anchor ? ' data-ag-biz-node="' + esc(node.anchor) + '" data-ag-biz-title="' + esc(node.label) + '"' : '';
      return '<g class="ag-network-node is-' + esc(node.cat) + (node.anchor ? ' is-anchor' : '') + '"' + attrs + ' transform="translate(' + node.x.toFixed(1) + ' ' + node.y.toFixed(1) + ')" role="img">'
        + '<title>' + esc(node.label) + '</title>'
        + '<circle r="' + r.toFixed(1) + '" fill="' + color + '" fill-opacity="' + (node.anchor ? '0.92' : '0.72') + '" stroke="' + color + '" stroke-opacity="0.85"/>'
        + '</g>';
    }).join('');
    var labelSvg = labeled.map(function (node) {
      return '<text class="ag-network-label" x="' + (node.x + radiusOf(node) + 4).toFixed(1) + '" y="' + (node.y + 3).toFixed(1) + '">' + esc(String(node.label).slice(0, 14)) + '</text>';
    }).join('');
    return '<svg class="ag-network" width="' + Math.round(layout.width) + '" height="' + Math.round(layout.height) + '" viewBox="0 0 ' + Math.round(layout.width) + ' ' + Math.round(layout.height) + '" aria-label="关系网络视图">'
      + '<g class="ag-network-edges">' + edgeSvg + '</g>'
      + '<g class="ag-network-nodes">' + nodeSvg + '</g>'
      + '<g class="ag-network-labels">' + labelSvg + '</g>'
      + '</svg>';
  }

  /** 业务处置流程画布：只渲染本次异常由工具写入的流程事件，没有触发时保持空态。 */
  function thoughtLayout(flow) {
    var nodes = flow && Array.isArray(flow.nodes) ? flow.nodes.slice() : [];
    if (!nodes.length) return { width: 0, height: 0, edges: [], positions: {}, lanes: [] };
    var positions = {};
    nodes.forEach(function (node, index) {
      positions[node.node_id] = { x: 40 + (Number(node.__dx) || 0), y: 40 + index * 132 + (Number(node.__dy) || 0), w: 680, h: 104 };
    });
    return { width: 760, height: 40 + nodes.length * 132 + 20, edges: [], positions: positions, lanes: [] };
  }

  function thoughtNodeHtml(node, state, position, index, byId) {
    var selected = state.bizSelected === node.node_id;
    var animation = node.__anim === 'enter' ? ' is-entering' : node.__anim === 'update' ? ' is-updating' : '';
    var live = node.status === 'running' ? ' is-running' : '';
    var statusText = { done: '完成', running: '进行中', waiting: '待确认', pending: '待处理', error: '失败' }[node.status] || '完成';
    var parents = Array.isArray(node.parent_ids) && node.parent_ids.length ? node.parent_ids : (node.parent_id ? [node.parent_id] : []);
    var parentText = parents.map(function (id) { return byId[id] ? byId[id].title : id; }).join(' → ');
    var thought = node.thought || node.detail || '—';
    var evidence = node.detail && node.thought ? node.detail : (node.lane || '');
    return '<div class="ag-thought-node' + (selected ? ' is-selected' : '') + live + animation + nodePerspectiveClass(node, state)
      + '" data-ag-biz-node="' + esc(node.node_id) + '" data-ag-biz-kind="思考" data-ag-biz-title="' + esc(node.title)
      + '" data-ag-biz-sub="' + esc(node.lane || '') + '" data-ag-biz-detail="' + esc(thought + (evidence ? '\n' + evidence : ''))
      + '" role="button" tabindex="0" aria-pressed="' + selected + '" style="left:' + position.x + 'px;top:' + position.y + 'px;width:' + position.w + 'px;height:' + position.h + 'px;--i:' + Math.min(index, 5) + '">'
      + '<header><span>思考 ' + (index + 1) + '</span><span>' + esc(node.lane || '业务') + '</span><em>' + esc(statusText) + '</em></header>'
      + '<strong>' + esc(node.title) + '</strong>'
      + '<p>' + esc(thought) + '</p>'
      + '<small>' + (parentText ? '来自 ' + esc(parentText) + ' · ' : '') + esc(evidence) + '</small>'
      + '</div>';
  }

  /** 思考中枢：调度中枢同款三维大脑，自动旋转、只读展示。 */
  function neuronGraph() {
    return '<canvas class="ag-neuron" data-ag-neuron role="img" aria-label="思考中枢三维大脑"></canvas>';
  }

  /** 右侧思考中枢：三维大脑 + 当前思路 + 最近三步思考。 */
  function brainPanel(state) {
    var flow = state.flow;
    var nodes = flow && Array.isArray(flow.nodes) ? flow.nodes : [];
    var latest = nodes.length ? nodes[nodes.length - 1] : null;
    var status = state.flowConfirm ? '等待人工确认'
      : { empty: '空闲', waiting: '等待输入', running: '分析中', awaiting: '待人工确认', done: '已完成', stopped: '已停止', error: '异常' }[state.status] || '分析中';
    var active = state.status === 'running' || state.status === 'awaiting' || state.status === 'waiting';
    var thought = latest ? (latest.thought || latest.detail || latest.title) : '等待异常进入，思考中枢待启动。';
    var currentTitle = latest ? latest.title : '尚无分析';
    var stream = nodes.slice(-3).reverse().map(function (node, index) {
      var text = node.thought || node.detail || '—';
      var no = nodes.length - index;
      return '<div class="ag-brain-thought' + (index === 0 ? ' is-latest' : '') + (node.__anim ? ' is-new' : '') + '">'
        + '<div><span>思考 ' + String(no).padStart(2, '0') + '</span><em>' + esc(node.lane || '业务') + '</em></div>'
        + '<strong>' + esc(node.title) + '</strong>'
        + '<p>' + esc(String(text).slice(0, 180)) + '</p></div>';
    }).join('');
    return '<aside class="ag-brain-panel' + (active ? ' is-active' : '') + '" aria-label="模拟思考中枢">'
      + '<div class="ag-brain-head"><span>思考中枢</span><em class="is-' + esc(state.status) + '">' + esc(status) + '</em></div>'
      + '<div class="ag-brain-visual ag-neuron-visual' + (active ? ' is-active' : '') + '" aria-hidden="true">'
      + neuronGraph()
      + '<span class="ag-brain-scan"></span></div>'
      + '<div class="ag-brain-current"><span>当前思路</span><strong>' + esc(currentTitle) + '</strong><p>' + esc(String(thought).slice(0, 240)) + '</p></div>'
      + '<div class="ag-brain-stream"><div class="ag-brain-stream-label">最近思考</div>' + (stream || '<p class="ag-brain-empty">暂无思考记录</p>') + '</div>'
      + (state.source === 'business' ? perspectiveListHtml(state, nodes, 'business') : '')
      + '</aside>';
  }

  /** 业务处置流程画布：只渲染本次异常由工具写入的流程事件，没有触发时保持空态。 */
  function bizStage(state) {
    var flow = state.flow;
    if (!flow || !Array.isArray(flow.nodes) || !flow.nodes.length) {
      return '<div class="ag-biz-wrap"><div class="ag-biz-content">'
        + '<div class="ag-biz-main"><div class="ag-biz-empty">'
        + '<b>尚无业务处置流程</b><p>从「新增异常」确认后，异常会带入智能问答；点发送启动分析，模型写入的业务步骤会实时出现在这里。没有通过该入口触发时，这里保持为空。</p>'
        + '</div></div>'
        + brainPanel(state)
        + '</div></div>';
    }
    var thought = state.flowView === 'thought';
    var collab = state.flowView === 'collab';
    var network = state.flowView === 'network';
    var layout = network ? networkLayout(flow) : thought ? thoughtLayout(flow) : collab ? collabLayout(flow) : flowLayout(flow);
    var zoom = state.zoom || 1;
    var panX = state.bizPanX || 0;
    var panY = state.bizPanY || 0;
    var anomaly = flow.anomaly || state.anomaly;
    var anomalyText = anomaly ? anomaly.object + ' · ' + (anomaly.type || '自动识别') : '本次异常';
    var statusText = {
      empty: '等待异常', waiting: '等待智能问答', running: '实时生成',
      awaiting: '待人工确认', done: '处置完成', stopped: '已停止', error: '失败',
    }[state.status] || '业务处置流程';
    var summary = anomalyText + ' ｜ ' + flow.nodes.length + ' 个环节 ｜ ' + statusText
      + (network ? ' ｜ 网络视角' : thought ? ' ｜ 思维链视角' : collab ? ' ｜ 协作视角' : ' ｜ 流程视角');
    var nodeById = {};
    flow.nodes.forEach(function (node) { nodeById[node.node_id] = node; });
    var edgeClass = collab ? 'ag-collab-edge' : 'ag-biz-edge';
    var edges = thought || network ? '' : layout.edges.map(function (edge, index) {
      var target = nodeById[edge.to];
      var tone = ['a', 'b', 'c'][index % 3];
      return '<path class="' + edgeClass + ' tone-' + tone + (target && target.__anim === 'enter' ? ' is-entering' : '') + '" d="' + esc(edge.d || '') + '" marker-end="url(#ag-biz-arrow-' + tone + ')"/>';
    }).join('');
    var nodes = network ? networkSvg(layout) : flow.nodes.map(function (node, index) {
      var position = layout.positions[node.node_id];
      if (!position) return '';
      return thought ? thoughtNodeHtml(node, state, position, index, nodeById) : flowNodeHtml(node, state, position, index);
    }).join('');
    var extras = '';
    if (network) {
      extras = '';
    } else if (thought) {
      extras = '<div class="ag-thought-line" style="left:380px;top:70px;height:' + Math.max(0, layout.height - 90) + 'px"></div>';
    } else if (collab) {
      extras = layout.actors.map(function (actor) {
        return '<div class="ag-collab-actor" style="left:' + actor.x + 'px;top:16px;width:' + actor.w + 'px"><span>' + esc(actor.label) + '</span></div>'
          + '<div class="ag-collab-life" style="left:' + (actor.x + actor.w / 2) + 'px;top:58px;height:' + Math.max(0, layout.height - 72) + 'px"></div>';
      }).join('');
    } else {
      extras = layout.lanes.map(function (lane) {
        return '<div class="ag-biz-lane" style="top:' + lane.top + 'px;height:' + lane.height + 'px;width:' + layout.width + 'px">'
          + '<span>' + esc(lane.label) + '</span></div>';
      }).join('');
    }
    return '<div class="ag-biz-wrap">'
      + '<div class="ag-biz-summary"><b>' + (state.owlActive ? '企业本体流程' : '实时分析流程') + '</b><span>' + esc(summary) + '</span>'
      + '<small>流程未走完时跟住最新更新的环节，走完后自适应全部显示；拖动空白处平移，Ctrl/⌘+滚轮或右上角按钮缩放；点击节点看详情。</small></div>'
      + '<div class="ag-biz-content"><div class="ag-biz-main">'
      + '<section class="ag-stage ag-biz-stage" aria-label="流程画布" data-ag-stage>'
      + '<div class="ag-biz-zoom" style="width:' + Math.round(layout.width * zoom) + 'px;height:' + Math.round(layout.height * zoom) + 'px">'
      + '<div class="ag-biz-canvas" style="width:' + layout.width + 'px;height:' + layout.height + 'px;transform:translate(' + panX + 'px,' + panY + 'px) scale(' + zoom + ')">'
      + extras
      + '<svg class="ag-biz-edges" width="' + layout.width + '" height="' + layout.height + '" aria-hidden="true">'
      + '<defs>'
      + '<marker id="ag-biz-arrow-a" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><rect x="3" y="3" width="4" height="4" rx=".8" fill="rgb(54,240,150)"/></marker>'
      + '<marker id="ag-biz-arrow-b" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><rect x="3" y="3" width="4" height="4" rx=".8" fill="rgb(166,108,255)"/></marker>'
      + '<marker id="ag-biz-arrow-c" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><rect x="3" y="3" width="4" height="4" rx=".8" fill="rgb(74,168,255)"/></marker>'
      + '</defs>'
      + edges + '</svg>' + nodes
      + '</div></div></section>'
      + legend(state, true)
      + '</div>' + brainPanel(state) + '</div>'
      + '<div class="ag-biz-tip" data-ag-biz-tip role="tooltip"></div>'
      + flowConfirmDialog(state)
      + '</div>';
  }

  function legend(state, floating) {
    var cls = 'ag-legend' + (floating ? ' ag-canvas-legend' : '');
    if (state && state.source === 'business') {
      return '<div class="' + cls + '" aria-hidden="true">'
        + [['start', '开始'], ['task', '任务'], ['decision', '判断'], ['subflow', '子流程'], ['conclusion', '结论'], ['route', '去向'], ['end', '结束']]
          .map(function (pair) { return '<span class="is-' + pair[0] + '"><i></i>' + pair[1] + '</span>'; }).join('')
        + '</div>';
    }
    return '<div class="' + cls + '" aria-hidden="true">'
      + [['anomaly', '异常源'], ['interface', '接口取数'], ['judge', '分析判定'], ['confirm', '人工确认'], ['result', '结果记录'],
        ]
        .map(function (pair) { return '<span class="is-' + pair[0] + '"><i></i>' + pair[1] + '</span>'; }).join('')
      + '</div>';
  }

  window.HangyuAnalysisLayout = { layout: layout, edgePath: edgePath, CARD: CARD };
  window.HangyuAnalysisViewGroup = function (node, source) {
    return classifyNode(node || {}, source === 'business' ? 'business' : 'anomaly');
  };
  window.HangyuAnalysisBiz = {
    layout: function (flow, view) {
      return view === 'network' ? networkLayout(flow) : view === 'thought' ? thoughtLayout(flow) : view === 'collab' ? collabLayout(flow) : flowLayout(flow);
    },
  };

  window.HangyuAnalysisView = function (vm, state) {
    var business = state.source === 'business';
    var overview = window.HangyuScheduleView && window.HangyuScheduleView.isOverview(state);
    var nodes = business
      ? (state.flow && Array.isArray(state.flow.nodes) ? state.flow.nodes : [])
      : (state.nodes || []);
    var body;
    var owl = window.HANGYU_OWL;
    var realtime = state.flowMode === 'realtime';
    var leftPanel;
    if (realtime) {
      leftPanel = nodes.length
        ? rosterHtml(state, nodes)
        : '<aside class="ag-roster ag-owl-roster" aria-label="实时分析"><div class="ag-owl-root">'
          + '<span class="ag-owl-root-mark">对话</span><span class="ag-owl-root-text"><b>实时对话分析</b><small>等待对话或新增异常</small></span></div>'
          + '<footer class="ag-owl-foot">分析、判断与识别结果会显示在中间画布</footer></aside>';
    } else {
      leftPanel = owl ? owlRoster(state)
        : overview ? window.HangyuScheduleView.roster(state)
        : (state.localDemo || (state.flow && /^demo-/u.test(String(state.flow.flowId || '')))) && window.HangyuScheduleView
          ? window.HangyuScheduleView.roster(state)
          : rosterHtml(state, nodes);
    }
    if (overview) {
      body = '<div class="ag-body">'
        + leftPanel
        + '<div class="ag-main">' + bizStage(state) + '</div>'
        + '</div>';
    } else {
      body = '<div class="ag-body">'
        + leftPanel
        + '<div class="ag-main">' + (business ? bizStage(state) : '<div class="ag-canvas-shell">' + stage(state) + legend(state, true) + '</div>' + detail(state)) + '</div>'
        + '</div>';
    }
    return '<div class="ag-page" data-ag-status="' + esc(state.status || 'empty') + '">'
      + header(state) + body + streamHtml(state, nodes) + dialog(state) + confirm(state) + '</div>';
  };

  /** 空画布骨架；加载与失败状态共用。 */
  window.HangyuAnalysisShell = function (state) {
    return window.HangyuAnalysisView(null, Object.assign({ status: 'empty', nodes: [], edges: [], error: state.error, zoom: 1 }, {}));
  };
})();
