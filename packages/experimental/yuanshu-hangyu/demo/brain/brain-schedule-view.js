/** 航宇智造调度总览视图：六类调度方式、调度单元、态势读数与调度对话；纯展示，不请求接口。 */
(function () {
  'use strict';

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function data() { return window.HANGYU_SCHEDULE || null; }

  /** 调度编排流程激活时展示左侧调度单元树。 */
  function isOverview(state) {
    return !!data() && !!state && state.overviewActive === true
      && state.source === 'business' && state.flow;
  }

  function unitOf(state) {
    var list = (data() && data().units) || [];
    var id = state.overviewUnit || 'GM';
    return list.find(function (unit) { return unit.id === id; }) || list[0] || null;
  }

  function stagesOf(unitId) {
    return data() && typeof data().stagesFor === 'function' ? data().stagesFor(unitId) : [];
  }

  function roster(state) {
    var current = unitOf(state);
    var demo = state.flow && /^demo-/u.test(String(state.flow.flowId || ''));
    var flowNodes = demo ? (state.flow.nodes || []) : [];
    var activeCount = 0;
    var items = ((data() && data().units) || []).map(function (unit) {
      var lane = unit.id === 'GM' ? '总调度' : unit.name;
      var related = flowNodes.filter(function (node) { return node.lane === lane; });
      var active = related.some(function (node) { return node.status === 'running' || node.status === 'waiting'; });
      var done = related.length > 0 && related.every(function (node) { return node.status === 'done'; });
      if (active) activeCount += 1;
      var stateText = active ? '执行中' : done ? '已完成' : unit.state;
      var stages = stagesOf(unit.id).map(function (mode) {
        return '<div class="hs-unit-stage"><span>阶段 ' + esc(mode.no) + '</span><b>' + esc(mode.name) + '</b>'
          + '<small>' + mode.steps.map(function (step) { return esc(step.t); }).join(' · ') + '</small></div>';
      }).join('');
      var collapsed = !!(state.unitCollapsed && state.unitCollapsed[unit.id]);
      var toggle = stages
        ? '<button type="button" class="hs-unit-toggle" data-ag-unit-toggle="' + esc(unit.id) + '" aria-expanded="' + !collapsed + '" aria-label="' + (collapsed ? '展开' : '收起') + esc(unit.name) + '阶段"><i aria-hidden="true"></i></button>'
        : '<span class="hs-unit-toggle is-leaf" aria-hidden="true"></span>';
      return '<div class="hs-unit is-tree' + (collapsed ? ' is-collapsed' : '') + '">'
        + '<div class="hs-unit-row">' + toggle
        + '<button type="button" class="ag-agent' + (current && current.id === unit.id ? ' is-active' : '') + (active ? ' is-live' : '') + '" data-ag-unit="' + esc(unit.id) + '" aria-pressed="' + (current && current.id === unit.id) + '">'
        + '<i class="ag-agent-dot is-' + (active ? 'running' : done ? 'done' : unit.state === '待命' ? 'idle' : 'running') + '" aria-hidden="true"></i>'
        + '<span class="ag-agent-main"><b>' + esc(unit.name) + '</b><small>' + esc(unit.role) + '</small></span>'
        + '<em>' + esc(stateText) + '</em></button></div>'
        + (stages ? '<div class="hs-unit-stages"' + (collapsed ? ' hidden' : '') + '>' + stages + '</div>' : '')
        + '</div>';
    }).join('');
    return '<aside class="ag-roster hs-roster" aria-label="调度单元">'
      + '<header><span>调度单元</span><em class="is-running">' + (activeCount ? activeCount + ' 执行中 · ' : '') + '6 在线</em></header>'
      + items
      + '<footer>阶段小组件挂在对应子智能体下方；中间画布可拖动节点、查看连线与三个业务视图。</footer>'
      + '</aside>';
  }

  /** 关键词兜底回复；供神经网络页的调度对话使用，不调用模型。 */
  function reply(text) {
    var chat = data().chat;
    var rules = chat.rules || [];
    for (var i = 0; i < rules.length; i += 1) {
      var hit = rules[i].keys.some(function (key) { return text.indexOf(key) > -1; });
      if (hit) return rules[i].reply;
    }
    return chat.fallback;
  }

  window.HangyuScheduleView = {
    isOverview: isOverview,
    roster: roster,
    reply: reply,
  };
})();
