/** 实时分析页：新增异常后逐跳取数，每取一次数落一个节点，节点保留在画布上；不写回生产。 */
(function () {
  'use strict';

  var panel = document.querySelector('[data-brain-panel="analysis"]');
  if (!panel) return;
  var shell = panel.querySelector('[data-an-shell]');
  if (!shell) return;

  var BASE = '/yuanshu-hangyu-data/manufacturing/scenarios/';
  var FLOW_KEY = 'hangyu-active-flow';
  var DOMAIN_LABEL = {
    events: '场景事件流', rules: '规则库', ontology: '行业本体', equipment: '设备台账', materials: '物料台账',
    orders: '订单台账', 'work-orders': '工单台账', schedule: '排程快照', metrics: '复盘指标', actions: '动作回执',
  };
  var GROUP_LABEL = { EQ: '设备', MAT: '物料', ORD: '订单', WO: '工单' };

  var seq = 0;
  var state = {
    status: 'empty', source: 'anomaly', perspective: 'all', selectedId: null, bizSelected: null, flowView: 'process', bizPanX: 0, bizPanY: 0,
    streamHeight: 150, streamCollapsed: true,
    overviewMode: 0, overviewUnit: 'GM', unitCollapsed: {},
    owlActive: false, owlId: '', owlCollapsed: {},
    flowMode: 'ontology', realtimeFlow: null,
    followFlow: true, flowSealed: false, flowFocusId: null,
    graphs: { anomaly: { nodes: [], edges: [] }, business: { nodes: [], edges: [] }, conversation: { nodes: [], edges: [] } },
    flow: null, flowConfirm: null,
    dialogOpen: false, dialog: {}, suggestions: [], suggestionsLoading: false,
    anomaly: null, plan: null, confirmOpen: false,
    counts: { interfaces: 0, judges: 0 }, error: '', zoom: 1,
    manualBySource: { anomaly: {} },
  };

  var dataset = { code: '', version: null, kind: '', asOf: '', items: [] };
  var matchedEvent = null;
  var fitObserver = null;
  var syntheticEvent = null;
  var aborter = null;
  var paced = true;
  // 异常分析按接近真实处置的节奏推进；仅在该流程内放大延时。
  var paceScale = 1;
  var suggestionsLoaded = false;

  function activeGraph() { return state.graphs[state.source]; }
  function anomalyGraph() { return state.graphs.anomaly; }
  function node(id) {
    return anomalyGraph().nodes.find(function (item) { return item.id === id; }) || null;
  }

  function caseNow() {
    var items = dataset.items.slice();
    if (syntheticEvent) {
      var eventsItem = items.find(function (item) { return item.domain === 'events'; });
      if (eventsItem) {
        eventsItem.payload = Object.assign({}, eventsItem.payload, {
          records: (eventsItem.payload.records || []).concat([syntheticEvent]),
        });
      } else {
        items.push({ domain: 'events', payload: { records: [syntheticEvent] } });
      }
    }
    var vm = window.HangyuAnalysisModel.build({
      dataset_code: dataset.code || 'hangyu-manufacturing-prototype',
      dataset_version: dataset.version,
      data_kind: dataset.kind || 'simulation',
      as_of_at: dataset.asOf,
      items: items,
    });
    var id = matchedEvent ? matchedEvent.event_id : (syntheticEvent ? syntheticEvent.event_id : '');
    return vm.cases.find(function (item) { return item.id === id; }) || vm.cases[0] || null;
  }

  var rendered = { anomaly: 0, business: 0 };

  /** 业务画布专用拖动：不依赖滚动溢出，自适应后也能整体平移。 */
  function bindBizPan(stage) {
    var local = null;
    stage.addEventListener('pointerdown', function (event) {
      if (event.button !== 0) return;
      if (event.target.closest && event.target.closest('button')) return;
      hideBizTip();
      local = {
        id: event.pointerId,
        sx: event.clientX,
        sy: event.clientY,
        panX: state.bizPanX || 0,
        panY: state.bizPanY || 0,
        moved: false,
      };
      stage.classList.add('is-panning');
    });
    stage.addEventListener('pointermove', function (event) {
      if (!local || local.id !== event.pointerId) return;
      var dx = event.clientX - local.sx;
      var dy = event.clientY - local.sy;
      if (!local.moved && Math.hypot(dx, dy) < 4) return;
      local.moved = true;
      if (stage.setPointerCapture) stage.setPointerCapture(event.pointerId);
      state.bizPanX = local.panX + dx;
      state.bizPanY = local.panY + dy;
      state.followFlow = false;
      var canvas = stage.querySelector('.ag-biz-canvas');
      if (canvas) canvas.style.transform = 'translate(' + state.bizPanX + 'px,' + state.bizPanY + 'px) scale(' + (state.zoom || 1) + ')';
      event.preventDefault();
    });
    var finish = function (event) {
      if (!local || (event && local.id !== event.pointerId)) return;
      if (local.moved) suppressClickUntil = Date.now() + 250;
      local = null;
      stage.classList.remove('is-panning');
    };
    stage.addEventListener('pointerup', finish);
    stage.addEventListener('pointercancel', finish);
    stage.addEventListener('lostpointercapture', finish);
  }

  function render() {
    var graph = activeGraph();
    var before = shell.querySelector('.ag-stage');
    var left = before ? before.scrollLeft : 0;
    var top = before ? before.scrollTop : 0;
    shell.innerHTML = window.HangyuAnalysisView(null, Object.assign({}, state, {
      nodes: graph.nodes, edges: graph.edges, manual: state.manualBySource[state.source],
      anomalyCount: anomalyGraph().nodes.length,
    }));
    var stage = shell.querySelector('.ag-stage');
    var key = state.source;
    if (!stage) { rendered[key] = graph.nodes.length; return; }
    if (stage.classList.contains('ag-biz-stage')) bindBizPan(stage);
    if (graph.nodes.length > rendered[key]) {
      stage.scrollLeft = stage.scrollWidth;
      stage.scrollTop = top;
    } else {
      stage.scrollLeft = left;
      stage.scrollTop = top;
    }
    rendered[key] = graph.nodes.length;
    var streamBody = shell.querySelector('.ag-stream-body');
    if (streamBody && !state.streamCollapsed) streamBody.scrollTop = streamBody.scrollHeight;
    startNeuronGraph();
  }

  function saveFlow() {
    try {
      if (!state.flow || !state.flow.flowId) sessionStorage.removeItem(FLOW_KEY);
      else sessionStorage.setItem(FLOW_KEY, JSON.stringify(state.flow));
    } catch (error) { /* 隐私模式不阻断页面。 */ }
  }

  /** 接管一份流程时复制节点与连线，避免多个视图共用同一批对象互相改。 */
  function adoptFlow(flow) {
    if (!flow || typeof flow !== 'object') return null;
    return {
      flowId: flow.flowId || '',
      anomaly: flow.anomaly || null,
      nodes: (Array.isArray(flow.nodes) ? flow.nodes : []).map(function (node) {
        return Object.assign({}, node);
      }),
      edges: (Array.isArray(flow.edges) ? flow.edges : []).map(function (edge) {
        return Object.assign({}, edge);
      }),
    };
  }

  function restoreFlow() {
    try {
      var raw = sessionStorage.getItem(FLOW_KEY);
      if (!raw) return;
      var flow = JSON.parse(raw);
      if (!flow || !flow.flowId || !Array.isArray(flow.nodes)) return;
      // 旧版调度总览/单元流程已被 OWL-S 过程树取代，恢复时直接回到本体默认流程。
      if (window.HANGYU_OWL && (flow.flowId === 'overview-flow' || /^unit-flow-/u.test(flow.flowId))) return;
      state.flow = flow;
      state.anomaly = flow.anomaly || state.anomaly;
      state.source = 'business';
      var unitMatch = /^unit-flow-(.+)$/u.exec(flow.flowId);
      var owlMatch = /^owl-/u.test(flow.flowId);
      state.overviewActive = flow.flowId === 'overview-flow' || !!unitMatch;
      state.overviewUnit = unitMatch ? unitMatch[1] : 'GM';
      state.owlActive = owlMatch;
      state.owlId = owlMatch && flow.owl ? flow.owl.id : '';
      state.flowMode = owlMatch ? 'ontology' : 'realtime';
      if (state.flowView === 'network') state.flowView = 'process';
      var waiting = flow.nodes.some(function (node) { return node.status === 'waiting' || node.status === 'pending'; });
      var closed = flow.nodes.some(function (node) { return node.event === 'end' && node.status === 'done'; });
      state.status = closed ? 'done' : waiting ? 'waiting' : 'running';
    } catch (error) { /* 忽略损坏的本地状态。 */ }
  }

  function ensureOverviewFlow() {
    if (state.flow) return;
    if (!window.HANGYU_SCHEDULE || typeof window.HANGYU_SCHEDULE.overviewFlow !== 'function') return;
    state.flow = window.HANGYU_SCHEDULE.overviewFlow();
    state.anomaly = state.flow.anomaly;
    state.source = 'business';
    state.status = 'done';
    state.overviewActive = true;
    state.overviewUnit = 'GM';
    state.flowView = 'process';
    state.flowSealed = true;
    state.followFlow = false;
  }

  /** 在 OWL-S 解析数据里定位过程及其所属分组。 */
  function findOwlProcess(processId) {
    var owl = window.HANGYU_OWL;
    if (!owl || !Array.isArray(owl.groups)) return null;
    for (var i = 0; i < owl.groups.length; i += 1) {
      var group = owl.groups[i];
      for (var j = 0; j < (group.processes || []).length; j += 1) {
        if (group.processes[j].id === processId) return { group: group, process: group.processes[j] };
      }
    }
    return null;
  }

  /** 点击 OWL-S 过程：把该过程解析出的流程放到中间画布并自适应。 */
  function openOwlFlow(processId) {
    var found = findOwlProcess(processId);
    if (!found || !found.process.flow) return;
    state.flow = adoptFlow(found.process.flow);
    state.flow.owl = Object.assign({ id: found.process.id, group: found.group.id }, found.process.flow.owl || {});
    state.anomaly = state.flow.anomaly;
    state.source = 'business';
    state.status = 'done';
    state.overviewActive = false;
    state.owlActive = true;
    state.owlId = found.process.id;
    state.flowMode = 'ontology';
    state.owlCollapsed[found.group.id] = false;
    state.flowView = 'process';
    state.flowSealed = true;
    state.followFlow = false;
    state.zoom = 1;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.bizSelected = null;
    render();
    fitBusiness();
    saveFlow();
  }

  /** 首次进入时默认展示 OWL-S 解析出的制造过程流程。 */
  function ensureOwlFlow() {
    if (state.flow) return;
    var owl = window.HANGYU_OWL;
    if (!owl || !Array.isArray(owl.groups) || !owl.groups.length) {
      ensureOverviewFlow();
      return;
    }
    var processId = owl.defaultId;
    if (!processId) {
      owl.groups.some(function (group) {
        if (group.processes && group.processes.length) {
          processId = group.processes[0].id;
          return true;
        }
        return false;
      });
    }
    var found = findOwlProcess(processId);
    if (!found || !found.process.flow) {
      ensureOverviewFlow();
      return;
    }
    state.flow = adoptFlow(found.process.flow);
    state.flow.owl = Object.assign({ id: found.process.id, group: found.group.id }, found.process.flow.owl || {});
    state.anomaly = state.flow.anomaly;
    state.source = 'business';
    state.status = 'done';
    state.overviewActive = false;
    state.owlActive = true;
    state.owlId = found.process.id;
    state.flowMode = 'ontology';
    state.owlCollapsed[found.group.id] = false;
    state.flowView = 'process';
    state.flowSealed = true;
    state.followFlow = false;
  }


  /** 在「企业本体流程」和「实时分析流程」之间切换。 */
  function switchFlowMode(mode) {
    mode = mode === 'realtime' ? 'realtime' : 'ontology';
    if (mode === state.flowMode) return;
    if (mode === 'realtime') {
      if (state.flow && !state.owlActive) state.realtimeFlow = adoptFlow(state.flow);
      state.flowMode = 'realtime';
      state.owlActive = false;
      state.overviewActive = false;
      state.flowView = 'process';
      state.flowSealed = true;
      state.followFlow = false;
      state.bizSelected = null;
      state.zoom = 1;
      state.bizPanX = 0;
      state.bizPanY = 0;
      if (state.realtimeFlow) {
        state.flow = adoptFlow(state.realtimeFlow);
        state.anomaly = state.flow.anomaly || null;
        state.source = 'business';
        state.status = 'done';
        render();
        fitBusiness();
      } else {
        state.flow = null;
        state.anomaly = null;
        state.anomalyCount = 0;
        state.nodes = [];
        state.edges = [];
        state.source = 'anomaly';
        state.status = 'empty';
        state.selectedId = null;
        state.error = '';
        render();
      }
      saveFlow();
      return;
    }
    if (state.flow && !state.owlActive) state.realtimeFlow = adoptFlow(state.flow);
    state.flowMode = 'ontology';
    state.flowView = 'process';
    state.flowSealed = true;
    state.followFlow = false;
    var processId = state.owlId || (window.HANGYU_OWL && window.HANGYU_OWL.defaultId);
    if (processId && findOwlProcess(processId)) openOwlFlow(processId);
    else {
      state.flow = null;
      ensureOwlFlow();
      render();
      if (state.owlActive) fitBusiness();
      saveFlow();
    }
  }

  function openUnitFlow(unitId) {
    if (!unitId || !window.HANGYU_SCHEDULE || typeof window.HANGYU_SCHEDULE.unitFlow !== 'function') return;
    state.overviewUnit = unitId;
    state.unitCollapsed[unitId] = false;
    state.flow = window.HANGYU_SCHEDULE.unitFlow(unitId);
    state.anomaly = state.flow.anomaly;
    state.source = 'business';
    state.status = 'done';
    state.overviewActive = true;
    state.flowView = 'process';
    state.flowSealed = true;
    state.followFlow = false;
    state.zoom = 1;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.bizSelected = null;
    render();
    fitBusiness();
    saveFlow();
  }

  function focus(selector) {
    var target = shell.querySelector(selector);
    if (target) target.focus({ preventScroll: true });
  }

  function addNode(spec) {
    var item = Object.assign({ status: 'done' }, spec);
    var graph = anomalyGraph();
    graph.nodes.push(item);
    if (item.kind === 'interface') state.counts.interfaces += 1;
    if (item.kind === 'judge') state.counts.judges += 1;
    (item.deps || []).forEach(function (dep) {
      if (node(dep)) graph.edges.push({ from: dep, to: item.id, status: item.status === 'done' ? 'done' : 'active' });
    });
    render();
    return item;
  }

  /** 节点完成后点亮指向它的连线，保证画布上的链路仍是完整的。 */
  function settle(item) {
    item.status = 'done';
    anomalyGraph().edges.forEach(function (edge) {
      if (edge.to === item.id) edge.status = 'done';
      if (edge.from === item.id) edge.status = 'done';
    });
    render();
  }

  function pause(ms) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        if (aborter && aborter.signal.aborted) reject({ aborted: true });
        else resolve();
      }, paced ? Math.round(ms * paceScale) : 0);
    });
  }

  /** 调用一次本机只读场景接口；调用即落节点，返回后补摘要。 */
  function callDomain(domain, deps, id) {
    var item = addNode({
      id: id || ('d' + (seq += 1)), kind: 'interface', title: DOMAIN_LABEL[domain] || domain,
      subtitle: 'GET /yuanshu-hangyu-data/manufacturing/scenarios/' + domain,
      status: 'calling', deps: deps || [],
    });
    if (aborter && aborter.signal.aborted) throw { aborted: true };
    item.meta = '取数中…';
    render();
    var request = Promise.resolve()
      .then(function () { return fetch(BASE + domain, aborter ? { signal: aborter.signal } : undefined); })
      .then(function (response) {
        if (!response.ok) throw { status: response.status };
        return response.json();
      });
    return Promise.all([request, pause(900)])
      .then(function (results) {
        var body = results[0];
        if (!body || typeof body !== 'object' || !body.payload) throw { status: 502 };
        if (!dataset.version && typeof body.dataset_version === 'number') {
          dataset.code = body.dataset_code || dataset.code;
          dataset.version = body.dataset_version;
          dataset.kind = body.data_kind || dataset.kind;
          dataset.asOf = body.as_of_at || dataset.asOf;
        }
        dataset.items.push({ domain: domain, source_sha256: body.source_sha256, payload: body.payload });
        var payload = body.payload;
        item.detail = [
          { label: '请求', value: 'GET /yuanshu-hangyu-data/manufacturing/scenarios/' + domain },
          { label: '返回', value: describe(domain, payload) },
          { label: '数据集', value: (body.dataset_code || '未知') + ' · v' + (body.dataset_version === undefined ? '未知' : body.dataset_version) },
          { label: '数据时点', value: body.as_of_at || '未知' },
        ];
        item.meta = describe(domain, payload);
        settle(item);
        return payload;
      })
      .catch(function (cause) {
        if (cause && (cause.aborted || cause.name === 'AbortError')) throw { aborted: true };
        item.status = 'error';
        item.meta = '请求失败';
        item.detail = [{ label: '请求', value: 'GET /yuanshu-hangyu-data/manufacturing/scenarios/' + domain }, { label: '错误', value: cause && cause.status ? 'HTTP ' + cause.status : '连接失败' }];
        render();
        throw cause;
      });
  }

  /** 把接口返回压成一行摘要，节点上看得到的都是快照事实。 */
  function describe(domain, payload) {
    if (!payload) return '空返回';
    if (Array.isArray(payload.records)) return payload.records.length + ' 条记录';
    if (Array.isArray(payload.lines)) return payload.lines.length + ' 条产线';
    if (payload.review) return '复盘指标 ' + Object.keys(payload.review).length + ' 项';
    return '已返回';
  }

  /** 分析节点：先显示分析中，再写入判定与依据。 */
  function judge(title, subtitle, deps, conclude, id, thinkMs) {
    var item = addNode({ id: id || ('j' + (seq += 1)), kind: 'judge', title: title, subtitle: subtitle, status: 'thinking', deps: deps || [] });
    item.meta = '正在分析…';
    render();
    return pause(thinkMs || 1500).then(function () {
      var result = conclude();
      item.meta = result.meta;
      if (result.detail) item.detail = result.detail;
      settle(item);
      return result;
    });
  }

  function prefixOf(object) {
    var matched = /^([A-Za-z]{2,4})-/u.exec(String(object || ''));
    var key = matched ? matched[1].toUpperCase() : '';
    return GROUP_LABEL[key] ? key : 'OTHER';
  }

  function groupOf(object) {
    var key = prefixOf(object);
    return { EQ: 'device', MAT: 'material', ORD: 'order', WO: 'workorder' }[key] || 'other';
  }

  function ruleJudgment(item) {
    if (!item || !item.rule) return '规则缺失，需人工判断';
    if (item.group === 'device') return '停机设备需复核资质与允许清单（' + item.rule.id + '）；恢复时间待 MES 回执';
    if (item.group === 'material') {
      var variance = item.instance.find(function (row) { return row.label === '账实差'; });
      return '齐套前置约束未满足' + (variance ? '：账实差 ' + variance.value : '') + '，需盘点校准后放行';
    }
    if (item.group === 'order') {
      var level = item.instance.find(function (row) { return row.label === '状态 / 优先级'; });
      return '插单优先级' + (level ? ' ' + level.value : '') + '，需计划确认覆盖范围';
    }
    if (item.group === 'workorder') return item.rule.kind === '校核' ? '版本一致性待校验，校核结论不能替代放行记录' : '校核通过，继续分析';
    return '规则未命中该对象，转人工判断';
  }

  function resetRun() {
    seq = 0;
    dataset = { code: '', version: null, kind: '', asOf: '', items: [] };
    matchedEvent = null;
    syntheticEvent = null;
    anomalyGraph().nodes.length = 0;
    anomalyGraph().edges.length = 0;
    rendered.anomaly = 0;
    state.selectedId = null;
    state.confirmOpen = false;
    state.plan = null;
    state.error = '';
    state.counts = { interfaces: 0, judges: 0 };
    state.manualBySource.anomaly = {};
    paceScale = 1;
  }

  var demoTimers = [];

  function clearDemoTimers() {
    demoTimers.forEach(function (id) { clearTimeout(id); });
    demoTimers = [];
    state.localDemo = false;
  }

  /** 新增异常后直接播放分派演示：AI → 总调度 → 子调度并行 → 汇总与闭环。 */
  function startDispatchDemo(anomaly) {
    clearDemoTimers();
    if (aborter) aborter.abort();
    aborter = null;
    resetRun();
    var flowId = 'demo-' + Date.now().toString(36);
    state.overviewActive = false;
    state.owlActive = false;
    state.owlId = '';
    state.flowMode = 'realtime';
    state.zoom = 1;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.source = 'business';
    state.status = 'running';
    state.anomaly = anomaly;
    state.anomalyCount = (state.anomalyCount || 0) + 1;
    state.flow = { flowId: flowId, anomaly: anomaly, nodes: [], edges: [] };
    state.flowConfirm = null;
    state.flowView = 'process';
    state.flowSealed = false;
    state.flowFocusId = null;
    state.bizSelected = null;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.followFlow = true;
    state.localDemo = true;
    render();
    var batches = window.HangyuDispatchSim ? window.HangyuDispatchSim.script(anomaly, flowId) : [];
    batches.forEach(function (batch) {
      demoTimers.push(setTimeout(function () {
        if (!state.flow || state.flow.flowId !== flowId) return;
        applyProcess({ type: 'hangyu-process', events: batch.events });
        if (batch.events.some(function (item) { return item.event === 'end'; })) {
          state.localDemo = false;
          demoTimers = [];
        }
      }, batch.delay));
    });
  }

  function clearAll() {
    clearDemoTimers();
    if (aborter) aborter.abort();
    aborter = null;
    resetRun();
    state.bizSelected = null;
    state.flowConfirm = null;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.zoom = 1;
    state.flowSealed = true;
    state.flowFocusId = null;
    state.flowView = 'process';
    state.flow = null;
    state.owlActive = false;
    if (state.flowMode === 'ontology') {
      ensureOwlFlow();
      state.source = state.flow ? 'business' : 'anomaly';
      state.status = state.flow ? 'done' : 'empty';
    } else {
      state.realtimeFlow = null;
      state.anomaly = null;
      state.source = 'anomaly';
      state.status = 'empty';
    }
    state.followFlow = !state.flow;
    saveFlow();
    state.dialogOpen = false;
    render();
    if (state.owlActive) fitBusiness();
  }

  function stopRun() {
    clearDemoTimers();
    if (aborter) aborter.abort();
    aborter = null;
    anomalyGraph().nodes.forEach(function (item) {
      if (item.status === 'calling' || item.status === 'thinking') item.status = 'error';
      if (item.status === 'waiting') item.status = 'stopped';
    });
    if (state.status === 'running' || state.status === 'awaiting') state.status = 'stopped';
    state.confirmOpen = false;
    render();
  }

  /** 一条异常从识别到取数的完整跳跃过程；每个节点落下后保持可见。 */
  function run(anomaly) {
    resetRun();
    state.overviewActive = false;
    state.owlActive = false;
    state.owlId = '';
    state.flowMode = 'realtime';
    state.flow = null;
    state.zoom = 1;
    state.bizPanX = 0;
    state.bizPanY = 0;
    state.source = 'anomaly';
    state.selectedId = null;
    state.bizSelected = null;
    state.anomaly = anomaly;
    state.status = 'running';
    paceScale = 2.2;
    aborter = new AbortController();
    var object = anomaly.object;
    var group = groupOf(object);

    addNode({
      id: 'a1', kind: 'anomaly', title: '异常 ' + object, subtitle: anomaly.type + (anomaly.summary ? ' · ' + anomaly.summary : ''),
      meta: '人工新增 · 来源 用户', status: 'done', deps: [],
      detail: [
        { label: '对象', value: object }, { label: '类型', value: anomaly.type },
        { label: '描述', value: anomaly.summary || '未填写' }, { label: '来源', value: '人工新增（演示）' },
      ],
    });

    pause(650).then(function () {
      return judge('识别异常对象', '按编号前缀与描述判定对象归属', ['a1'], function () {
        return {
          meta: '对象前缀 ' + prefixOf(object) + ' → ' + (GROUP_LABEL[prefixOf(object)] || '未识别'),
          detail: [{ label: '对象', value: object }, { label: '类型', value: anomaly.type }, { label: '识别依据', value: '编号前缀 ' + prefixOf(object) }],
        };
      }, 'j1', 1200);
    }).then(function () {
      return callDomain('events', ['j1'], 'events');
    }).then(function (payload) {
      var records = payload.records || [];
      matchedEvent = records.find(function (item) { return item.object === object; })
        || (anomaly.type !== '自动识别' ? records.find(function (item) { return item.type === anomaly.type; }) : null)
        || null;
      syntheticEvent = matchedEvent ? null : {
        event_id: 'EV-NEW', at: '人工新增', type: anomaly.type === '自动识别' ? '人工异常' : anomaly.type,
        object: object, source: '人工新增', rule: '', severity: 'warning',
        summary: anomaly.summary || '人工新增异常，快照中没有对应事件记录',
      };
      if (!matchedEvent && anomaly.summary) syntheticEvent.summary = anomaly.summary;
      var event = matchedEvent || syntheticEvent;
      return judge('解读事件与规则', '从事件流里取编号、类型与命中规则', ['events'], function () {
        return {
          meta: '命中 ' + event.event_id + ' · ' + event.type + ' · 规则 ' + (event.rule || '未命中'),
          detail: [
            { label: '事件', value: event.event_id },
            { label: '类型', value: event.type },
            { label: '规则', value: event.rule || '未命中' },
            { label: '描述', value: event.summary },
            { label: '同类事件', value: String(records.filter(function (item) { return event.rule && item.rule === event.rule; }).length) + ' 件' },
          ],
        };
      }, 'j2', 1300);
    }).then(function () {
      return Promise.all([callDomain('rules', ['j2'], 'rules'), callDomain('ontology', ['j2'], 'ontology')]);
    }).then(function () {
      return judge('本体定类', '行业本体给出类、类级关系与实例规模', ['rules', 'ontology'], function () {
        var item = caseNow();
        var onto = item ? item.ontology : null;
        return {
          meta: onto ? onto.label + '（' + onto.cls + '）· ' + (onto.kind === '未知' ? '本体未收录' : onto.kind + '类') : '本体未收录',
          detail: [
            { label: '本体类', value: onto ? onto.cls : '未知' },
            { label: '类标签', value: onto ? onto.label : '未知' },
            { label: '核心实例', value: onto && onto.instances !== null ? String(onto.instances) + ' 条' : '未知' },
            { label: '类级关系', value: onto && onto.relations.length ? onto.relations[0].raw : '未取得' },
            { label: '规则库', value: '已取回 ' + (anomalyGraph().nodes.find(function (n) { return n.id === 'rules'; }) || {}).meta + '，按命中规则对齐约束类' },
          ],
        };
      }, 'j3', 1400);
    }).then(function () {
      var instanceDomain = { device: 'equipment', material: 'materials', order: 'orders', workorder: 'work-orders' }[group];
      var tasks = [callDomain('schedule', ['j3'], 'schedule')];
      if (instanceDomain) tasks.unshift(callDomain(instanceDomain, ['j3'], 'instance'));
      return Promise.all(tasks);
    }).then(function () {
      var extra = [callDomain('metrics', ['j3'], 'metrics'), callDomain('actions', ['j3'], 'actions')];
      if (group === 'material') {
        extra.push(callDomain('orders', ['j3'], 'orders'));
        extra.push(callDomain('work-orders', ['j3'], 'wo'));
      } else if (group === 'device' || group === 'order') {
        extra.push(callDomain('work-orders', ['j3'], 'wo'));
      } else if (group === 'workorder') {
        extra.push(callDomain('operations', ['j3'], 'ops'));
      }
      return Promise.all(extra);
    }).then(function () {
      var item = caseNow();
      var keyImpact = null;
      if (item) {
        ['受影响工单', '关联订单', '未完工', '计划窗口', '账实差', '交期 / 偏差'].some(function (label) {
          keyImpact = item.impact.find(function (row) { return row.label === label; });
          return !!keyImpact;
        });
        keyImpact = keyImpact || item.impact[0] || null;
      }
      return judge('评估影响面', '把取回的业务实例装配成影响面', ['instance', 'schedule', 'metrics', 'orders', 'wo', 'ops'], function () {
        return {
          meta: keyImpact ? keyImpact.label + '：' + keyImpact.value : '未取得影响面字段',
          detail: item ? item.impact : [{ label: '影响面', value: '未知' }],
        };
      }, 'j4', 1600);
    }).then(function () {
      return judge('规则校核', '按命中规则逐条校核，不推定未回传字段', ['j4'], function () {
        var item = caseNow();
        return {
          meta: item && item.rule ? item.rule.id + ' · ' + item.rule.kind : '规则缺失',
          detail: item && item.rule
            ? [{ label: '规则', value: item.rule.id + '：' + item.rule.desc }, { label: '表达式', value: item.rule.expr || '未提供' }, { label: '结论', value: ruleJudgment(item) }]
            : [{ label: '结论', value: ruleJudgment(item) }],
        };
      }, 'j5', 1300);
    }).then(function () {
      return judge('生成候选方案', '动作回执与知识候选合成候选方案', ['actions', 'j5'], function () {
        var item = caseNow();
        var plan = item ? item.plan : null;
        return {
          meta: plan ? plan.title : '未生成方案',
          detail: plan ? [
            { label: '动作回执', value: String((item.evidence.actions || []).length) + ' 条' },
            { label: '知识候选', value: (item.evidence.knowledge || []).map(function (entry) { return entry.id; }).join('、') || '无' },
            { label: '前置条件', value: plan.conditions.slice(0, 2).join('；') },
            { label: '风险', value: plan.risks.join('；') || '未给出风险项' },
            { label: '缺口', value: plan.gaps.join('；') },
          ] : [{ label: '方案', value: '未生成' }],
        };
      }, 'j6', 1700);
    }).then(function () {
      paceScale = 1;
      var item = caseNow();
      state.plan = item ? item.plan : { title: '未生成方案', steps: [] };
      addNode({ id: 'w1', kind: 'confirm', title: '等待人工确认', subtitle: '方案需计划确认后才可执行', status: 'waiting', deps: ['j6'] });
      state.confirmOpen = true;
      state.status = 'awaiting';
      render();
      focus('[data-ag-confirm-ok]');
    }).catch(function (cause) {
      paceScale = 1;
      if (cause && cause.aborted) {
        state.status = 'stopped';
        state.error = '分析已停止';
        render();
        return;
      }
      state.status = 'error';
      state.error = cause && cause.status ? '接口返回异常（HTTP ' + cause.status + '），分析中止。' : '本机数据服务连接失败，分析中止。';
      anomalyGraph().nodes.forEach(function (entry) {
        if (entry.status === 'calling' || entry.status === 'thinking') entry.status = 'error';
      });
      render();
    });
  }

  function finish(confirmed) {
    var wait = node('w1');
    state.confirmOpen = false;
    if (wait) {
      wait.status = confirmed ? 'confirmed' : 'rejected';
      anomalyGraph().edges.forEach(function (edge) { if (edge.to === wait.id) edge.status = 'done'; });
    }
    if (!confirmed) {
      state.status = 'stopped';
      state.error = '人工驳回，分析终止。';
      render();
      return;
    }
    state.status = 'running';
    render();
    pause(380).then(function () {
      addNode({
        id: 'r1', kind: 'result', title: '记录分析结论', subtitle: '只读视图 · 不写回生产',
        meta: state.plan ? state.plan.title : '候选方案已记录', status: 'done', deps: ['w1'],
        detail: [
          { label: '方案', value: state.plan ? state.plan.title : '未知' },
          { label: '结论', value: '候选方案待计划确认后执行' },
          { label: '写回', value: '无：当前没有写接口' },
        ],
      });
      return pause(260);
    }).then(function () {
      state.status = 'done';
      render();
    }).catch(function () { /* 被停止时不再落结论 */ });
  }

  /** 新增异常清单：只用于表单选择，不进入画布。 */
  function loadSuggestions() {
    if (suggestionsLoaded || state.suggestionsLoading) return;
    state.suggestionsLoading = true;
    render();
    fetch(BASE + 'events')
      .then(function (response) { if (!response.ok) throw new Error('failed'); return response.json(); })
      .then(function (body) {
        state.suggestions = ((body.payload || {}).records || []).map(function (item) {
          return { event_id: item.event_id, type: item.type, object: item.object, summary: item.summary };
        });
        suggestionsLoaded = true;
      })
      .catch(function () { state.suggestions = []; })
      .then(function () { state.suggestionsLoading = false; render(); });
  }

  function openDialog() {
    state.dialogOpen = true;
    state.dialog = { object: '', type: '自动识别', summary: '', error: '' };
    render();
    focus('[data-ag-input="object"]');
    loadSuggestions();
  }

  function closeDialog() {
    state.dialogOpen = false;
    render();
    focus('[data-ag-add]');
  }

  function submitDialog() {
    var objectInput = shell.querySelector('[data-ag-input="object"]');
    var typeInput = shell.querySelector('[data-ag-input="type"]');
    var summaryInput = shell.querySelector('[data-ag-input="summary"]');
    var object = objectInput ? objectInput.value.trim() : '';
    if (!/^[A-Za-z0-9_-]{2,40}$/u.test(object)) {
      state.dialog = Object.assign({}, state.dialog, { error: '对象编号需为 2–40 位字母、数字、下划线或短横线，例如 EQ-BODY-01。' });
      render();
      focus('[data-ag-input="object"]');
      return;
    }
    var type = typeInput && typeInput.value ? typeInput.value : '自动识别';
    var summary = summaryInput ? summaryInput.value.trim().slice(0, 200) : '';
    state.dialogOpen = false;
    state.anomaly = { object: object, type: type, summary: summary };
    render();
    var anomaly = { object: object, type: type, summary: summary };
    if (window.parent === window && !/[?&]demo=1/u.test(window.location.search)) {
      run(anomaly);
      return;
    }
    startDispatchDemo(anomaly);
  }

  var drag = null;
  var suppressClickUntil = 0;

  function setZoom(next) {
    state.followFlow = false;
    state.zoom = Math.min(1.8, Math.max(0.3, Math.round(next * 10) / 10));
    render();
    centerBizView();
  }

  /** 缩放/自适应后把流程居中显示在中间画布，避免只剩左上角或偏向一边。 */
  function centerBizView() {
    var stage = shell.querySelector('.ag-biz-stage');
    if (!stage || !stage.clientWidth) return;
    var zoomEl = stage.querySelector('.ag-biz-zoom');
    if (!zoomEl) return;
    var contentW = zoomEl.offsetWidth;
    var contentH = zoomEl.offsetHeight;
    if (contentW <= stage.clientWidth) {
      state.bizPanX = Math.round((stage.clientWidth - contentW) / 2);
      stage.scrollLeft = 0;
    } else {
      state.bizPanX = 0;
      stage.scrollLeft = Math.max(0, (contentW - stage.clientWidth) / 2);
    }
    if (contentH <= stage.clientHeight) {
      state.bizPanY = Math.round((stage.clientHeight - contentH) / 2);
      stage.scrollTop = 0;
    } else {
      state.bizPanY = 0;
      stage.scrollTop = Math.max(0, (contentH - stage.clientHeight) / 2);
    }
    var canvas = stage.querySelector('.ag-biz-canvas');
    if (canvas) canvas.style.transform = 'translate(' + state.bizPanX + 'px,' + state.bizPanY + 'px) scale(' + (state.zoom || 1) + ')';
  }

  /** 业务画布跟随最新环节时的默认比例：既看清当前环节，也留出上下游参照。 */
  var FOLLOW_ZOOM = 0.9;

  /** 流程是否已走完：写入 end 节点，或全部环节都已落定且没有待办。 */
  function flowClosed(flow) {
    if (!flow || !Array.isArray(flow.nodes) || !flow.nodes.length) return false;
    if (flow.nodes.some(function (node) { return node.event === 'end'; })) return true;
    return !flow.nodes.some(function (node) {
      return node.status === 'waiting' || node.status === 'pending' || node.status === 'running';
    });
  }

  /** 未走完时：把最近更新的那个环节放到可视区中央，其余环节留在四周。 */
  function focusBizLatest() {
    if (state.source !== 'business' || !state.flow) return false;
    var stage = shell.querySelector('.ag-biz-stage');
    var size = window.HangyuAnalysisBiz && state.flow
      ? window.HangyuAnalysisBiz.layout(state.flow, state.flowView) : null;
    if (!stage || !size || !size.positions) return false;
    var target = state.flowFocusId ? size.positions[state.flowFocusId] : null;
    if (!target && state.flow.nodes.length) {
      target = size.positions[state.flow.nodes[state.flow.nodes.length - 1].node_id];
    }
    if (!target) return false;
    var width = stage.clientWidth || 0;
    var height = stage.clientHeight || 0;
    state.zoom = FOLLOW_ZOOM;
    stage.scrollLeft = 0;
    stage.scrollTop = 0;
    state.bizPanX = Math.round(width / 2 - (target.x + target.w / 2) * FOLLOW_ZOOM);
    state.bizPanY = Math.round(height / 2 - (target.y + target.h / 2) * FOLLOW_ZOOM);
    applyBizTransform();
    return true;
  }

  var raf = window.requestAnimationFrame
    ? function (fn) { return window.requestAnimationFrame(fn); }
    : function (fn) { return setTimeout(fn, 16); };

  var neuronRaf = null;
  var neuronCanvas = null;
  // 页面重绘会新建 canvas；用全局时钟续接旋转相位，避免每次刷新都跳回初始角度。
  var neuronClock = 0;

  function stopNeuronGraph() {
    if (neuronRaf) {
      if (window.cancelAnimationFrame) window.cancelAnimationFrame(neuronRaf);
      else clearTimeout(neuronRaf);
      neuronRaf = null;
    }
    neuronCanvas = null;
  }

  /** 思考中枢：与智能调度中枢同款神经大脑，自动旋转、只读展示。 */
  function startNeuronGraph() {
    var canvas = shell.querySelector('[data-ag-neuron]');
    if (!canvas) { stopNeuronGraph(); return; }
    if (canvas === neuronCanvas) return;
    stopNeuronGraph();
    if (!canvas.clientWidth || !canvas.clientHeight) return;
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (error) { ctx = null; }
    if (!ctx) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var width = canvas.clientWidth;
    var height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cx = width / 2;
    var cy = height / 2;
    var radius = Math.min(width, height) * 0.4;

    // 确定性点云：两个半球加纵裂，形成大脑轮廓。
    var points = [];
    var total = 440;
    var golden = Math.PI * (3 - Math.sqrt(5));
    for (var i = 0; i < total; i += 1) {
      var v = 1 - (i / (total - 1)) * 2;
      var ring = Math.sqrt(Math.max(0, 1 - v * v));
      var theta = golden * i;
      var px = Math.cos(theta) * ring;
      var pz = Math.sin(theta) * ring;
      if (Math.abs(px) < 0.055 && v > -0.5) continue;
      var side = px >= 0 ? 1 : -1;
      points.push({
        x: px * 1.1 + side * 0.03,
        y: v * 0.78,
        z: pz * 0.94,
        phase: (i * 2.3999) % (Math.PI * 2),
        big: i % 29 === 0,
      });
    }

    // 邻近点生成神经纤维；限制距离，避免长弦穿过球体。
    var links = [];
    for (var a = 0; a < points.length; a += 1) {
      var best = -1;
      var bestDist = 0.16;
      for (var b = a + 1; b < points.length; b += 1) {
        var dx = points[a].x - points[b].x;
        var dy = points[a].y - points[b].y;
        var dz = points[a].z - points[b].z;
        var dist = dx * dx + dy * dy + dz * dz;
        if (dist < bestDist) { bestDist = dist; best = b; }
      }
      if (best >= 0 && a % 2 === 0) links.push([a, best]);
    }

    var reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (!neuronClock) {
      neuronClock = window.performance && window.performance.now ? window.performance.now() : Date.now();
    }
    var started = neuronClock;
    var drawing = false;
    var projected = [];

    var frame = function (now) {
      if (drawing) return;
      drawing = true;
      var nowMs = now || (window.performance && window.performance.now ? window.performance.now() : Date.now());
      var t = Math.max(0, nowMs - started);
      var spin = 0.45 + t * 0.0004;
      var tilt = -0.3 + Math.sin(t * 0.00015) * 0.04;
      var cosY = Math.cos(spin), sinY = Math.sin(spin);
      var cosX = Math.cos(tilt), sinX = Math.sin(tilt);
      ctx.clearRect(0, 0, width, height);

      var halo = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius * 1.65);
      halo.addColorStop(0, 'rgba(78, 213, 255, .16)');
      halo.addColorStop(0.55, 'rgba(78, 123, 255, .06)');
      halo.addColorStop(1, 'rgba(5, 14, 26, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, width, height);

      var ball = ctx.createRadialGradient(cx - radius * 0.28, cy - radius * 0.32, radius * 0.08, cx, cy, radius * 1.02);
      ball.addColorStop(0, 'rgba(120, 225, 255, .16)');
      ball.addColorStop(0.55, 'rgba(70, 130, 240, .07)');
      ball.addColorStop(1, 'rgba(10, 20, 40, 0)');
      ctx.fillStyle = ball;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // 全息大脑轮廓：左右半球与纵裂，让粒子云读起来是大脑而不是普通球体。
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(90, 210, 255, .16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(-radius * 0.36, 0, radius * 0.68, radius * 0.82, -0.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(radius * 0.36, 0, radius * 0.68, radius * 0.82, 0.06, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([3, 6]);
      ctx.strokeStyle = 'rgba(120, 230, 255, .13)';
      ctx.beginPath();
      ctx.moveTo(0, -radius * 0.76);
      ctx.quadraticCurveTo(radius * 0.05, 0, 0, radius * 0.76);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      projected.length = 0;
      for (var n = 0; n < points.length; n += 1) {
        var point = points[n];
        var x1 = point.x * cosY - point.z * sinY;
        var z1 = point.z * cosY + point.x * sinY;
        var y1 = point.y * cosX - z1 * sinX;
        var z2 = point.y * sinX + z1 * cosX;
        var k = 1 / (1 - z2 * 0.3);
        projected.push({
          x: cx + x1 * radius * k,
          y: cy + y1 * radius * k,
          z: z2,
          k: k,
          phase: point.phase,
          big: point.big,
        });
      }

      ctx.lineWidth = 0.7;
      for (var l = 0; l < links.length; l += 1) {
        var pa = projected[links[l][0]];
        var pb = projected[links[l][1]];
        var depth = (pa.z + pb.z) / 2;
        if (depth < -0.25) continue;
        ctx.strokeStyle = 'rgba(112, 196, 255, ' + (0.05 + Math.max(0, depth) * 0.17).toFixed(3) + ')';
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
        ctx.stroke();
      }

      for (n = 0; n < projected.length; n += 1) {
        var pr = projected[n];
        var deep = (pr.z + 1) / 2;
        var pulse = 0.5 + 0.5 * Math.sin(t * 0.0016 + pr.phase);
        var size = (pr.big ? 1.7 : 0.9) * pr.k * (0.72 + deep * 0.6);
        var alpha = 0.16 + deep * 0.7;
        ctx.fillStyle = n % 19 === 0
          ? 'rgba(177, 140, 255, ' + alpha.toFixed(3) + ')'
          : 'rgba(112, 216, 255, ' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, size + pulse * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }

      for (n = 0; n < projected.length; n += 23) {
        var star = projected[n];
        if (star.z < 0.15) continue;
        ctx.beginPath();
        ctx.fillStyle = 'rgba(200, 245, 255, ' + (0.45 + star.z * 0.4).toFixed(3) + ')';
        ctx.shadowColor = 'rgba(78, 213, 255, .9)';
        ctx.shadowBlur = 6;
        ctx.arc(star.x, star.y, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-0.18);
      ctx.setLineDash([9, 7]);
      ctx.lineWidth = 1;
      ctx.lineDashOffset = -t * 0.022;
      ctx.strokeStyle = 'rgba(53, 224, 255, .20)';
      ctx.beginPath();
      ctx.ellipse(0, 0, radius * 1.2, radius * 0.34, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(53, 224, 255, .24)';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = 'rgba(53, 224, 255, .8)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.04, 0, Math.PI * 2);
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(120, 200, 255, .13)';
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.24, 0, Math.PI * 2);
      ctx.stroke();
      for (var h = 0; h < 3; h += 1) {
        var start = t * 0.0006 + h * 2.1;
        ctx.strokeStyle = 'rgba(150, 240, 255, .18)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.06, start, start + 0.6);
        ctx.stroke();
      }
      ctx.restore();

      drawing = false;
      if (!reduce) neuronRaf = raf(frame);
    };

    neuronCanvas = canvas;
    neuronRaf = raf(frame);
  }

  /**
   * 从右侧思考中枢向新环节拉一条光束，并在节点上扫一次写入高光：
   * 让「大脑一边思考、一边把流程图写出来」看得见。
   */
  function ensureBeamLayer(container, cls) {
    var layer = container.querySelector('.' + cls);
    if (!layer) {
      layer = document.createElement('div');
      layer.className = cls;
      container.appendChild(layer);
    }
    return layer;
  }

  /** 在指定图层画一条带头部亮点与拖尾的光束，到达后淡出移除。 */
  function spawnBeam(layer, width, height, sx, sy, ex, ey) {
    if (!layer || !width || !height) return;
    var svgNs = 'http://www.w3.org/2000/svg';
    var beam = document.createElement('div');
    beam.className = 'ag-brain-beam-item';
    layer.appendChild(beam);

    var svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
    var fromLeft = ex >= sx;
    var bend = Math.min(110, Math.abs(sx - ex) * 0.42);
    var d = 'M' + sx + ' ' + sy
      + ' C' + (sx + (fromLeft ? bend : -bend)) + ' ' + sy
      + ' ' + (ex - (fromLeft ? bend : -bend)) + ' ' + ey
      + ' ' + ex + ' ' + ey;
    var halo = document.createElementNS(svgNs, 'path');
    halo.setAttribute('class', 'ag-brain-beam-halo');
    halo.setAttribute('d', d);
    svg.appendChild(halo);
    var path = document.createElementNS(svgNs, 'path');
    path.setAttribute('class', 'ag-brain-beam-path');
    path.setAttribute('d', d);
    svg.appendChild(path);
    beam.appendChild(svg);

    var dot = document.createElement('b');
    dot.className = 'ag-brain-beam-dot';
    dot.style.left = sx + 'px';
    dot.style.top = sy + 'px';
    beam.appendChild(dot);

    var length = 240;
    try { if (path.getTotalLength) length = path.getTotalLength(); } catch (error) { length = 240; }
    var tail = Math.max(36, Math.min(88, length * 0.34));
    path.style.strokeDasharray = tail + ' ' + Math.max(length, tail + 1);
    path.style.strokeDashoffset = String(tail);
    halo.style.strokeDasharray = tail * 0.8 + ' ' + Math.max(length, tail + 1);
    halo.style.strokeDashoffset = String(tail * 1.35);
    halo.style.opacity = '0';

    var began = Date.now();
    var duration = 520;
    var tick = function () {
      var progress = Math.min(1, (Date.now() - began) / duration);
      var eased = 1 - Math.pow(1 - progress, 3);
      var offset = tail - eased * (length + tail);
      path.style.strokeDashoffset = String(offset);
      halo.style.opacity = String(0.55 * (1 - progress));
      halo.style.strokeDashoffset = String(offset + tail * 0.5);
      if (path.getPointAtLength) {
        var point = null;
        try { point = path.getPointAtLength(Math.max(0, Math.min(length, eased * length))); } catch (error) { point = null; }
        if (point) {
          dot.style.left = point.x + 'px';
          dot.style.top = point.y + 'px';
        }
      } else {
        dot.style.left = (sx + (ex - sx) * eased) + 'px';
        dot.style.top = (sy + (ey - sy) * eased) + 'px';
      }
      if (progress < 1) raf(tick);
      else {
        dot.style.opacity = '0';
        beam.style.transition = 'opacity .24s ease-out';
        beam.style.opacity = '0';
        setTimeout(function () {
          if (beam.parentNode) beam.parentNode.removeChild(beam);
          if (layer.parentNode && !layer.querySelector('.ag-brain-beam-item')) layer.textContent = '';
        }, 300);
      }
    };
    raf(tick);
    // 兜底清理：即使动画帧被浏览器节流，也保证光束在到达后消失。
    setTimeout(function () {
      if (!beam.parentNode) return;
      beam.parentNode.removeChild(beam);
      if (layer.parentNode && !layer.querySelector('.ag-brain-beam-item')) layer.textContent = '';
    }, 1250);
  }

  /** 思考中枢 → 新环节。 */
  function drawBeam(nodeId) {
    if (state.source !== 'business' || !nodeId) return;
    var content = shell.querySelector('.ag-biz-content');
    var brain = shell.querySelector('.ag-brain-panel');
    var orb = shell.querySelector('.ag-neuron-visual');
    var target = shell.querySelector('[data-ag-biz-node="' + nodeId + '"]');
    if (!content || !brain || !orb || !target) return;
    var box = content.getBoundingClientRect();
    var start = orb.getBoundingClientRect();
    var end = target.getBoundingClientRect();
    if (!box.width || !box.height || !end.width || !end.height) return;
    var sx = start.left + start.width / 2 - box.left;
    var sy = start.top + start.height / 2 - box.top;
    var ex = (end.left >= start.left ? end.left : end.right) - box.left;
    var ey = end.top + end.height / 2 - box.top;
    var layer = ensureBeamLayer(content, 'ag-brain-beam');
    spawnBeam(layer, box.width, box.height, sx, sy, ex, ey);

    target.classList.add('is-writing');
    orb.classList.add('is-emitting');
    brain.classList.add('is-drawing');
    var label = brain.querySelector('.ag-brain-draw');
    if (label) label.remove();
    var line = document.createElement('div');
    line.className = 'ag-brain-draw';
    line.appendChild(document.createElement('i'));
    line.appendChild(document.createTextNode('正在绘制'));
    var title = document.createElement('b');
    title.textContent = target.getAttribute('data-ag-biz-title') || '下一环节';
    line.appendChild(title);
    var head = brain.querySelector('.ag-brain-head');
    if (head && head.parentNode) head.parentNode.insertBefore(line, head.nextSibling);
    else brain.insertBefore(line, brain.firstChild);
    setTimeout(function () {
      target.classList.remove('is-writing');
      orb.classList.remove('is-emitting');
      brain.classList.remove('is-drawing');
      if (line.parentNode) line.remove();
    }, 720);
  }

  /** 对应智能体 → 新环节：让左侧名册和画布节点产生“光线动作”的交互。 */
  function drawAgentBeam(nodeId) {
    if (state.source !== 'business' || !nodeId) return;
    var page = shell.querySelector('.ag-page');
    var target = shell.querySelector('[data-ag-biz-node="' + nodeId + '"]');
    if (!page || !target) return;
    var flowNode = null;
    if (state.flow && Array.isArray(state.flow.nodes)) {
      flowNode = state.flow.nodes.find(function (node) { return node.node_id === nodeId; }) || null;
    }
    if (!flowNode) return;
    var group = window.HangyuAnalysisViewGroup
      ? window.HangyuAnalysisViewGroup(flowNode, 'business')
      : '';
    var item = shell.querySelector('[data-ag-agent="' + (group || 'all') + '"]') || shell.querySelector('[data-ag-agent="all"]');
    if (!item) return;
    var box = page.getBoundingClientRect();
    var from = item.getBoundingClientRect();
    var to = target.getBoundingClientRect();
    if (!box.width || !box.height || !to.width) return;
    var sx = from.right - box.left;
    var sy = from.top + from.height / 2 - box.top;
    var ex = (to.left >= from.right ? to.left : to.right) - box.left;
    var ey = to.top + to.height / 2 - box.top;
    var layer = ensureBeamLayer(page, 'ag-agent-beam');
    spawnBeam(layer, box.width, box.height, sx, sy, ex, ey);
    item.classList.add('is-emitting');
    setTimeout(function () { item.classList.remove('is-emitting'); }, 620);
  }

  /** 同一批到达的多个环节依次拉光，形成「边想边画」的节奏。 */
  function emitBeam(nodeIds) {
    if (!nodeIds || !nodeIds.length) return;
    nodeIds.forEach(function (nodeId, index) {
      setTimeout(function () {
        drawBeam(nodeId);
        drawAgentBeam(nodeId);
      }, index * 110);
    });
  }

  /** 业务画布默认视角：未走完跟住最新环节，走完自适应全部显示。 */
  function settleBusinessView(force) {
    if (state.source !== 'business' || !state.flow) return;
    if (flowClosed(state.flow)) {
      state.flowSealed = true;
      state.followFlow = true;
      fitBusiness();
      return;
    }
    state.flowSealed = false;
    if (force || state.followFlow) focusBizLatest();
  }

  /** 只改画布位移与缩放，不重建 DOM：跟随时避免整页重绘造成的闪烁。 */
  function applyBizTransform() {
    var zoomEl = shell.querySelector('.ag-biz-zoom');
    var canvas = shell.querySelector('.ag-biz-canvas');
    var size = window.HangyuAnalysisBiz && state.flow
      ? window.HangyuAnalysisBiz.layout(state.flow, state.flowView) : null;
    if (!zoomEl || !canvas || !size) return false;
    var zoom = state.zoom || 1;
    zoomEl.style.width = Math.round(size.width * zoom) + 'px';
    zoomEl.style.height = Math.round(size.height * zoom) + 'px';
    canvas.style.transform = 'translate(' + (state.bizPanX || 0) + 'px,' + (state.bizPanY || 0) + 'px) scale(' + zoom + ')';
    var label = shell.querySelector('.ag-zoom b');
    if (label) label.textContent = Math.round(zoom * 100) + '%';
    return true;
  }

  /** 业务处置流程：按当前画布可视区计算缩放，并居中显示整张流程。 */
  function fitBusiness() {
    if (state.source !== 'business') {
      state.source = 'business';
      render();
    }
    var stage = shell.querySelector('.ag-biz-stage');
    if (!stage || !window.HangyuAnalysisBiz) return;
    // 页面在后台初始化时画布高度为 0，等真正可见后再按实际尺寸自适应。
    if (!stage.clientWidth || !stage.clientHeight) {
      if (!window.ResizeObserver || !state.owlActive) return;
      if (fitObserver) {
        fitObserver.disconnect();
        fitObserver = null;
      }
      fitObserver = new ResizeObserver(function (entries) {
        var rect = entries[0] && entries[0].contentRect;
        if (!rect || !rect.width || !rect.height) return;
        fitObserver.disconnect();
        fitObserver = null;
        if (state.owlActive) fitBusiness();
      });
      fitObserver.observe(stage);
      return;
    }
    var size = window.HangyuAnalysisBiz.layout(state.flow, state.flowView);
    if (!size || !size.width || !size.height) return;
    var pad = 24;
    var scale = Math.min(
      (stage.clientWidth - pad * 2) / size.width,
      (stage.clientHeight - pad * 2) / size.height
    );
    state.zoom = Math.min(1.8, Math.max(0.3, Math.round(scale * 100) / 100));
    state.bizPanX = 0;
    state.bizPanY = 0;
    render();
    centerBizView();
  }

  /** 拖动节点时只改样式与连线，避免整页重绘打断拖动。 */
  function redrawEdges() {
    var graph = activeGraph();
    var paths = shell.querySelectorAll('.ag-edge');
    graph.edges.forEach(function (edge, index) {
      var source = graph.nodes.find(function (item) { return item.id === edge.from; });
      var target = graph.nodes.find(function (item) { return item.id === edge.to; });
      var path = paths[index];
      if (source && target && path) path.setAttribute('d', window.HangyuAnalysisLayout.edgePath(source, target));
    });
  }

  /** 拖动业务节点时同步节点位置与 SVG 连线，不整页重绘。 */
  function refreshBizGeometry() {
    if (!state.flow || !window.HangyuAnalysisBiz) return;
    var layout = window.HangyuAnalysisBiz.layout(state.flow, state.flowView);
    state.flow.nodes.forEach(function (node) {
      var position = layout.positions[node.node_id];
      if (!position) return;
      var el = shell.querySelector('[data-ag-biz-node="' + node.node_id + '"]');
      if (!el) return;
      el.style.left = position.x + 'px';
      el.style.top = position.y + 'px';
    });
    var paths = shell.querySelectorAll('.ag-biz-edge, .ag-collab-edge');
    layout.edges.forEach(function (edge, index) {
      if (paths[index]) paths[index].setAttribute('d', edge.d || '');
    });
  }

  function endDrag() {
    if (!drag) return;
    if (drag.kind === 'biznode' && drag.moved) {
      suppressClickUntil = Date.now() + 250;
      saveFlow();
    }
    if (drag.kind === 'node' && drag.moved) {
      var item = activeGraph().nodes.find(function (entry) { return entry.id === drag.id; });
      if (item) state.manualBySource[state.source][drag.id] = { x: item.x, y: item.y };
      suppressClickUntil = Date.now() + 250;
      render();
    }
    if ((drag.kind === 'pan' || drag.kind === 'bizpan') && drag.stage) drag.stage.classList.remove('is-panning');
    if ((drag.kind === 'pan' || drag.kind === 'bizpan') && drag.moved) suppressClickUntil = Date.now() + 250;
    drag = null;
  }

  function hideBizTip() {
    var tip = shell.querySelector('[data-ag-biz-tip]');
    if (tip) tip.classList.remove('is-visible');
  }

  function showBizTip(node, x, y) {
    var tip = shell.querySelector('[data-ag-biz-tip]');
    if (!tip) return;
    var kind = node.getAttribute('data-ag-biz-kind') || '节点';
    var title = node.getAttribute('data-ag-biz-title') || '';
    var sub = node.getAttribute('data-ag-biz-sub') || '';
    var detail = node.getAttribute('data-ag-biz-detail') || '';
    tip.innerHTML = '';
    var head = document.createElement('b');
    head.textContent = kind;
    var name = document.createElement('strong');
    name.textContent = title;
    var summary = document.createElement('p');
    summary.textContent = sub;
    var note = document.createElement('small');
    note.textContent = detail;
    tip.appendChild(head);
    tip.appendChild(name);
    tip.appendChild(summary);
    tip.appendChild(note);
    tip.classList.add('is-visible');
    var rect = tip.getBoundingClientRect();
    var left = x + 14;
    var top = y + 14;
    if (left + rect.width > window.innerWidth - 8) left = x - rect.width - 14;
    if (top + rect.height > window.innerHeight - 8) top = y - rect.height - 14;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  }

  panel.addEventListener('pointerdown', function (event) {
    if (event.button !== 0 || !event.target.closest) return;
    hideBizTip();
    var bizCard = event.target.closest('[data-ag-biz-node]');
    if (bizCard && state.flow) {
      var bizId = bizCard.getAttribute('data-ag-biz-node');
      var bizNode = state.flow.nodes.find(function (entry) { return entry.node_id === bizId; });
      if (!bizNode) return;
      drag = {
        kind: 'biznode', id: bizId, el: bizCard,
        sx: event.clientX, sy: event.clientY,
        dx0: Number(bizNode.__dx) || 0, dy0: Number(bizNode.__dy) || 0,
        moved: false,
      };
      if (bizCard.setPointerCapture) bizCard.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    var card = event.target.closest('[data-ag-node]');
    if (card) {
      var item = activeGraph().nodes.find(function (entry) { return entry.id === card.getAttribute('data-ag-node'); });
      if (!item) return;
      drag = { kind: 'node', id: item.id, el: card, sx: event.clientX, sy: event.clientY, x0: item.x, y0: item.y, moved: false };
      if (card.setPointerCapture) card.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    var stage = event.target.closest('.ag-stage');
    if (!stage) return;
    if (stage.classList.contains('ag-biz-stage')) return;
    var businessStage = stage.classList.contains('ag-biz-stage');
    drag = {
      kind: businessStage ? 'bizpan' : 'pan',
      stage: stage,
      sx: event.clientX,
      sy: event.clientY,
      left: stage.scrollLeft,
      top: stage.scrollTop,
      panX: state.bizPanX || 0,
      panY: state.bizPanY || 0,
      moved: false,
    };
    stage.classList.add('is-panning');
  });

  panel.addEventListener('pointermove', function (event) {
    if (!drag) return;
    var dx = event.clientX - drag.sx;
    var dy = event.clientY - drag.sy;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if ((drag.kind === 'pan' || drag.kind === 'bizpan') && drag.stage.setPointerCapture) drag.stage.setPointerCapture(event.pointerId);
    if (drag.kind === 'biznode') {
      var bizNode = state.flow && state.flow.nodes.find(function (entry) { return entry.node_id === drag.id; });
      if (!bizNode) return;
      var bizScale = state.zoom || 1;
      bizNode.__dx = drag.dx0 + dx / bizScale;
      bizNode.__dy = drag.dy0 + dy / bizScale;
      refreshBizGeometry();
      return;
    }
    if (drag.kind === 'node') {
      var item = activeGraph().nodes.find(function (entry) { return entry.id === drag.id; });
      if (!item) return;
      var scale = state.zoom || 1;
      item.x = Math.max(0, drag.x0 + dx / scale);
      item.y = Math.max(0, drag.y0 + dy / scale);
      drag.el.style.left = item.x + 'px';
      drag.el.style.top = item.y + 'px';
      redrawEdges();
      return;
    }
    if (drag.kind === 'bizpan') {
      state.bizPanX = drag.panX + dx;
      state.bizPanY = drag.panY + dy;
      var canvas = drag.stage.querySelector('.ag-biz-canvas');
      if (canvas) canvas.style.transform = 'translate(' + state.bizPanX + 'px,' + state.bizPanY + 'px) scale(' + (state.zoom || 1) + ')';
      return;
    }
    drag.stage.scrollLeft = drag.left - dx;
    drag.stage.scrollTop = drag.top - dy;
  });

  panel.addEventListener('pointerup', endDrag);
  panel.addEventListener('pointercancel', endDrag);

  panel.addEventListener('pointermove', function (event) {
    if (drag) {
      hideBizTip();
      return;
    }
    if (event.target.closest && event.target.closest('.ag-biz-stage.is-panning')) {
      hideBizTip();
      return;
    }
    var node = event.target.closest && event.target.closest('[data-ag-biz-node]');
    if (node) showBizTip(node, event.clientX, event.clientY);
    else hideBizTip();
  });
  panel.addEventListener('pointerover', function (event) {
    if (drag) return;
    if (event.target.closest && event.target.closest('.ag-biz-stage.is-panning')) return;
    var node = event.target.closest && event.target.closest('[data-ag-biz-node]');
    if (node) showBizTip(node, event.clientX, event.clientY);
  });
  panel.addEventListener('pointerleave', hideBizTip);

  panel.addEventListener('pointerdown', function (event) {
    var handle = event.target.closest && event.target.closest('[data-ag-stream-resize]');
    if (!handle) return;
    var streamPanel = shell.querySelector('[data-ag-stream-panel]');
    if (!streamPanel) return;
    event.preventDefault();
    var startY = event.clientY;
    var startHeight = streamPanel.getBoundingClientRect().height || state.streamHeight;
    var move = function (moveEvent) {
      var next = Math.max(60, Math.min(380, startHeight - (moveEvent.clientY - startY)));
      state.streamHeight = next;
      streamPanel.style.height = next + 'px';
    };
    var up = function () {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      render();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  });

  panel.addEventListener('wheel', function (event) {
    if (!(event.ctrlKey || event.metaKey)) return;
    event.preventDefault();
    if (!event.target.closest || !event.target.closest('[data-ag-stage]')) return;
    setZoom(state.zoom + (event.deltaY < 0 ? 0.1 : -0.1));
  }, { passive: false });

  panel.addEventListener('click', function (event) {
    if (Date.now() < suppressClickUntil) return;
    var target = event.target.closest && event.target.closest('button');
    var backdrop = event.target && event.target.getAttribute && (
      event.target.getAttribute('data-ag-dialog') !== null || event.target.getAttribute('data-ag-confirm') !== null
    );
    if (backdrop) {
      state.dialogOpen = false;
      state.confirmOpen = false;
      render();
      return;
    }
    var bizNode = event.target.closest && event.target.closest('[data-ag-biz-node]');
    if (bizNode) {
      var bizId = bizNode.getAttribute('data-ag-biz-node');
      state.bizSelected = state.bizSelected === bizId ? null : bizId;
      render();
      return;
    }
    if (!target) return;
    if (target.hasAttribute('data-ag-flow-mode')) {
      switchFlowMode(target.getAttribute('data-ag-flow-mode'));
      return;
    }
    if (target.hasAttribute('data-ag-owl-process')) {
      openOwlFlow(target.getAttribute('data-ag-owl-process'));
      return;
    }
    if (target.hasAttribute('data-ag-owl-group')) {
      var groupId = target.getAttribute('data-ag-owl-group');
      state.owlCollapsed[groupId] = !state.owlCollapsed[groupId];
      render();
      return;
    }
    if (target.hasAttribute('data-ag-flow-choice')) { confirmFlow(target.getAttribute('data-ag-flow-choice')); return; }
    if (target.dataset.agAgent) {
      state.perspective = target.dataset.agAgent;
      render();
      if (state.source === 'business') applyBizTransform();
      return;
    }
    if (target.hasAttribute('data-ag-stream-toggle')) {
      state.streamCollapsed = !state.streamCollapsed;
      render();
      return;
    }
    if (target.dataset.agStreamNode) {
      if (state.source === 'business') state.bizSelected = target.dataset.agStreamNode;
      else state.selectedId = target.dataset.agStreamNode;
      render();
      return;
    }
    if (target.dataset.agPerspective) {
      state.perspective = target.dataset.agPerspective;
      render();
      if (state.source === 'business') applyBizTransform();
      return;
    }
    if (target.dataset.agPerspectiveNode) {
      var picked = target.dataset.agPerspectiveNode;
      if (state.source === 'business') state.bizSelected = picked;
      else state.selectedId = picked;
      render();
      return;
    }
    if (target.hasAttribute('data-ag-flow-view')) {
      state.flowView = target.getAttribute('data-ag-flow-view') || 'process';
      render();
      fitBusiness();
      var latest = state.flow && state.flow.nodes && state.flow.nodes.length
        ? state.flow.nodes[state.flow.nodes.length - 1].node_id : '';
      if (latest) setTimeout(function () { emitBeam([latest]); }, 90);
      return;
    }
    if (target.dataset.agMode !== undefined) {
      state.overviewMode = Number(target.dataset.agMode) || 0;
      render();
      return;
    }
    if (target.dataset.agUnitToggle) {
      var toggleId = target.dataset.agUnitToggle;
      state.unitCollapsed[toggleId] = !state.unitCollapsed[toggleId];
      render();
      return;
    }
    if (target.dataset.agUnit) {
      openUnitFlow(target.dataset.agUnit);
      return;
    }
    if (target.hasAttribute('data-ag-add')) { openDialog(); return; }
    if (target.hasAttribute('data-ag-stop')) { stopRun(); return; }
    if (target.hasAttribute('data-ag-clear')) { clearAll(); return; }
    if (target.dataset.agSource) {
      var nextSource = target.dataset.agSource;
      if (nextSource !== state.source) {
        state.source = nextSource;
        state.perspective = 'all';
        state.selectedId = null;
        state.bizSelected = null;
        state.bizPanX = 0;
        state.bizPanY = 0;
        render();
        if (nextSource === 'business') {
          settleBusinessView(true);
          var latestNode = state.flow && state.flow.nodes && state.flow.nodes.length
            ? state.flow.nodes[state.flow.nodes.length - 1].node_id : '';
          if (latestNode) setTimeout(function () { emitBeam([latestNode]); }, 120);
        }
      } else if (nextSource === 'business') {
        settleBusinessView(true);
      }
      return;
    }
    if (target.hasAttribute('data-ag-zoom-in')) { setZoom(state.zoom + 0.2); return; }
    if (target.hasAttribute('data-ag-zoom-out')) { setZoom(state.zoom - 0.2); return; }
    if (target.hasAttribute('data-ag-zoom-reset')) { setZoom(1); return; }
    if (target.hasAttribute('data-ag-fit')) { state.followFlow = false; fitBusiness(); return; }
    if (target.hasAttribute('data-ag-dialog-close')) { closeDialog(); return; }
    if (target.hasAttribute('data-ag-submit')) { submitDialog(); return; }
    if (target.hasAttribute('data-ag-confirm-close')) { state.confirmOpen = false; render(); return; }
    if (target.hasAttribute('data-ag-confirm-ok')) { finish(true); return; }
    if (target.hasAttribute('data-ag-reject')) { finish(false); return; }
    if (target.dataset.agSuggest) {
      var suggestion = state.suggestions.find(function (item) { return item.event_id === target.dataset.agSuggest; });
      if (suggestion) {
        state.dialog = { object: suggestion.object, type: suggestion.type, summary: suggestion.summary, error: '' };
        render();
      }
      return;
    }
    if (target.dataset.agNode) {
      state.selectedId = target.dataset.agNode === state.selectedId ? null : target.dataset.agNode;
      render();
      return;
    }
    if (target.hasAttribute('data-ag-close')) { state.selectedId = null; render(); }
  });

  panel.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (state.dialogOpen) { event.preventDefault(); state.dialogOpen = false; render(); return; }
    if (state.confirmOpen) { event.preventDefault(); state.confirmOpen = false; render(); }
  });

  /** 事件内容指纹：宿主会反复推送同一批事件，内容没变就不再重绘。 */
  function eventSignature(event) {
    return [
      event.event || '', event.title || '', event.detail || '', event.thought || '',
      event.lane || '', event.status || '', event.requires_confirmation ? '1' : '0',
      event.confirmation_prompt || '',
      (Array.isArray(event.options) ? event.options : []).join('\u0001'),
      (Array.isArray(event.parent_ids) ? event.parent_ids.join(',') : ''),
      event.parent_id || '',
    ].join('\u0002');
  }

  /** 会话轨迹：把宿主推来的用户消息、助手结论与工具调用转成对话画布。 */
  function applyTrajectory(payload) {
    if (!payload || payload.type !== 'hangyu-trajectory' || !window.HangyuConversation) return;
    var graph = window.HangyuConversation.toGraph(payload);
    state.graphs.conversation = graph;
    if (state.source === 'conversation') {
      render();
      return;
    }
    var counter = shell.querySelector('[data-ag-source="conversation"] i');
    if (counter) counter.textContent = String(graph.nodes.length);
  }

  function applyProcess(payload) {
    if (!state.flow || !payload || payload.type !== 'hangyu-process' || !Array.isArray(payload.events)) return;
    var changed = false;
    var lastChanged = '';
    var fresh = [];
    payload.events.forEach(function (event) {
      if (!event || event.flow_id !== state.flow.flowId || !event.node_id) return;
      var parentIds = [];
      if (event.parent_id) parentIds.push(event.parent_id);
      if (Array.isArray(event.parent_ids)) {
        event.parent_ids.forEach(function (parent) {
          if (parent && parentIds.indexOf(parent) < 0) parentIds.push(parent);
        });
      }
      var signature = eventSignature(event);
      var node = state.flow.nodes.find(function (item) { return item.node_id === event.node_id; });
      var touched = false;
      if (!node) {
        node = {
          node_id: event.node_id, parent_id: parentIds[0] || null, parent_ids: parentIds, event: event.event || 'task',
          title: event.title || event.node_id, detail: event.detail || '', thought: event.thought || '', lane: event.lane || '',
          status: event.status || 'done', requires_confirmation: Boolean(event.requires_confirmation),
          confirmation_prompt: event.confirmation_prompt || '', options: event.options || [], confirmed: false,
          __sig: signature, __anim: 'enter', __animAt: Date.now(),
        };
        state.flow.nodes.push(node);
        fresh.push(node.node_id);
        touched = true;
      } else if (node.__sig !== signature) {
        node.__sig = signature;
        node.__anim = 'update';
        node.__animAt = Date.now();
        node.parent_id = parentIds[0] || node.parent_id;
        node.parent_ids = parentIds.length ? parentIds : node.parent_ids;
        node.event = event.event || node.event;
        node.title = event.title || node.title;
        node.detail = event.detail || node.detail;
        node.thought = event.thought || node.thought;
        node.lane = event.lane || node.lane;
        node.status = event.status || node.status;
        node.requires_confirmation = Boolean(event.requires_confirmation);
        node.confirmation_prompt = event.confirmation_prompt || node.confirmation_prompt;
        node.options = event.options && event.options.length ? event.options : node.options;
        touched = true;
      }
      parentIds.forEach(function (parentId) {
        if (!state.flow.edges.some(function (edge) { return edge.from === parentId && edge.to === event.node_id; })) {
          state.flow.edges.push({ from: parentId, to: event.node_id });
          touched = true;
        }
      });
      if (event.requires_confirmation && !node.confirmed && node.status !== 'rejected') {
        if (!state.flowConfirm || state.flowConfirm.node_id !== node.node_id) {
          state.flowConfirm = node;
          touched = true;
        }
      }
      if (state.flowConfirm && state.flowConfirm.node_id === node.node_id && !node.requires_confirmation) {
        state.flowConfirm = null;
        touched = true;
      }
      if (touched) {
        lastChanged = node.node_id;
        changed = true;
      }
    });
    if (!changed) return;
    if (lastChanged) state.flowFocusId = lastChanged;
    var ended = state.flow.nodes.some(function (node) { return node.event === 'end' && node.status === 'done'; });
    var waiting = state.flow.nodes.some(function (node) { return node.status === 'waiting' || node.status === 'pending'; });
    state.status = state.flowConfirm ? 'awaiting' : ended ? 'done' : waiting ? 'waiting' : 'running';
    render();
    saveFlow();
    if (state.source === 'business') {
      var closed = flowClosed(state.flow);
      if (closed && !state.flowSealed) {
        settleBusinessView(true);
      } else if (!closed) {
        state.flowSealed = false;
        if (state.followFlow) focusBizLatest();
      }
    }
    if (fresh.length) emitBeam(fresh);
    var animated = state.flow.nodes;
    setTimeout(function () {
      animated.forEach(function (node) {
        if (node.__anim && Date.now() - (node.__animAt || 0) > 800) {
          delete node.__anim;
          delete node.__animAt;
        }
      });
    }, 1000);
  }

  function confirmFlow(choice) {
    var event = state.flowConfirm;
    if (!state.flow || !event) return;
    var node = state.flow.nodes.find(function (item) { return item.node_id === event.node_id; });
    if (node) {
      node.status = choice === '驳回' ? 'rejected' : 'done';
      node.confirmed = true;
    }
    state.flowConfirm = null;
    state.status = 'running';
    saveFlow();
    render();
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        type: 'yuanshu-hangyu-process-confirm',
        flowId: state.flow.flowId,
        nodeId: event.node_id,
        choice: choice,
        // 必须把选中的那一项原样带回：只写「已确认」时下游无法判断选了哪个方案。
        prompt: (choice === '驳回'
          ? '已驳回：' + event.title + '（flow_id: ' + state.flow.flowId + '，node_id: ' + event.node_id + '）。请终止该处置流程并说明后续。'
          : '已确认选项：「' + choice + '」（' + event.title + '，flow_id: ' + state.flow.flowId + '，node_id: ' + event.node_id + '）。请按该选项继续业务处置流程。'),
      }, window.location.origin);
    }
  }

  /* 演示/测试用只读入口：注入一段流程事件，不参与正式业务。 */
  window.HangyuAnalysisFlow = {
    set: function (flow) {
      state.flow = adoptFlow(flow);
      state.realtimeFlow = adoptFlow(state.flow);
      state.flowMode = 'realtime';
      state.overviewActive = false;
      state.owlActive = false;
      state.owlId = '';
      state.source = 'business';
      state.status = 'running';
      state.followFlow = true;
      state.flowSealed = false;
      state.flowFocusId = null;
      render();
      settleBusinessView(true);
    },
    apply: applyProcess,
    confirm: confirmFlow,
  };

  try {
    var processChannel = new BroadcastChannel('yuanshu-hangyu-process');
    processChannel.addEventListener('message', function (event) { applyProcess(event.data); });
    processChannel.postMessage({ type: 'yuanshu-hangyu-process-hello' });
  } catch (error) {
    /* 不支持 BroadcastChannel 时只保留同窗口消息。 */
  }
  try {
    var trajectoryChannel = new BroadcastChannel('yuanshu-hangyu-trajectory');
    trajectoryChannel.addEventListener('message', function (event) { applyTrajectory(event.data); });
    trajectoryChannel.postMessage({ type: 'yuanshu-hangyu-trajectory-hello' });
  } catch (error) {
    /* 不支持 BroadcastChannel 时只保留同窗口消息。 */
  }
  window.addEventListener('message', function (event) {
    if (event.data && event.data.type === 'hangyu-trajectory') {
      applyTrajectory(event.data);
      return;
    }
    if (event.data && event.data.type === 'hangyu-flow-debug' && event.data.flow) {
      state.flow = adoptFlow(event.data.flow);
      state.realtimeFlow = adoptFlow(state.flow);
      state.flowMode = 'realtime';
      state.overviewActive = false;
      state.owlActive = false;
      state.owlId = '';
      state.anomaly = (state.flow && state.flow.anomaly) || state.anomaly;
      state.source = 'business';
      state.status = 'running';
      state.followFlow = true;
      state.flowSealed = false;
      state.flowFocusId = null;
      render();
      settleBusinessView(true);
      return;
    }
    applyProcess(event.data);
  });

  window.addEventListener('hangyu-operating-navigate', function (event) {
    if (!event.detail || event.detail.view !== 'analysis') return;
    render();
    if (state.source === 'business' && state.flow && state.followFlow) focusBizLatest();
  });

  /** 视区变化后重新把当前环节放到中央，避免缩放后偏离。 */
  window.addEventListener('resize', function () {
    if (state.owlActive) fitBusiness();
    else if (state.source === 'business' && state.flow && state.followFlow) focusBizLatest();
  });

  // 实时分析面板在后台初始化时画布尺寸为 0；切到该页时再按实际尺寸自适应。
  window.addEventListener('brain-view-change', function (event) {
    if (!event || !event.detail || event.detail.view !== 'analysis') return;
    window.setTimeout(function () {
      if (!state.owlActive) return;
      var stage = shell.querySelector('.ag-biz-stage');
      if (stage && stage.clientWidth && stage.clientHeight) fitBusiness();
    }, 80);
  });

  restoreFlow();
  ensureOwlFlow();
  render();
  if (state.owlActive) fitBusiness();
  else if (state.overviewActive) centerBizView();
  if (state.flow && state.flow.nodes.length && state.source === 'business' && !state.overviewActive && !state.owlActive) {
    state.followFlow = true;
    state.flowFocusId = null;
    settleBusinessView(true);
  }
})();
