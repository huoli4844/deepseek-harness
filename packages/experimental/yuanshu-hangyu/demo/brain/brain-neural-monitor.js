/** 页面信息流事件监控；统计接入与能力事件，不冒充后台业务吞吐或生产执行回执。 */
(function () {
  'use strict';
  function create(units) {
    var agents = [];
    units.forEach(function (unit) {
      agents.push({ id: unit.id, name: unit.name + '智能体', parent: null });
      unit.steps.forEach(function (step) { agents.push({ id: unit.id + '-' + step.id + '-agent', name: step.name + '子智能体', parent: unit.id }); });
    });
    return { agents: agents, samples: [], received: 0, processed: 0, incoming: 0, outgoing: 0, pending: {} };
  }
  function collect(state, arrival) {
    if (arrival.access) { state.received++; state.incoming++; return; }
    var profile = arrival.profile; if (!profile) return;
    state.processed++; state.outgoing++;
    var capability = profile.steps.find(function (step) { return profile.detail.indexOf(step.name + '：') === 0; });
    var ids = [profile.id]; if (capability) ids.push(profile.id + '-' + capability.id + '-agent');
    ids.forEach(function (id) { state.pending[id] = (state.pending[id] || 0) + 1; });
  }
  function sample(state, at) {
    state.samples.push({ at: at, incoming: state.incoming, outgoing: state.outgoing, agents: state.pending });
    if (state.samples.length > 60) state.samples.shift();
    state.incoming = state.outgoing = 0; state.pending = {};
  }
  function chart(state, mode, selection) {
    if (!state.samples.length) return null;
    var names = ['接入事件', '处理事件'], values = [state.samples.map(function (row) { return row.incoming; }), state.samples.map(function (row) { return row.outgoing; })];
    if (mode === 'agents') {
      var agents = state.agents.filter(function (agent) { return selection === 'main' ? !agent.parent : agent.parent === selection; });
      names = agents.map(function (agent) { return agent.name; });
      values = agents.map(function (agent) { return state.samples.map(function (row) { return row.agents[agent.id] || 0; }); });
    }
    var format = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
    return { kind: 'combo', title: mode === 'agents' ? '智能体处理事件趋势' : '信息流接入与处理趋势', unit: '条/采样', compact: true, filled: true, live: true, lineSeries: names,
      data: { labels: state.samples.map(function (row) { return format.format(new Date(row.at)); }), series: names.map(function (name, index) { return { name: name, values: values[index] }; }) } };
  }
  function mount(root, units) {
    var state = create(units), mode = 'traffic', selection = 'main';
    var graph = root.querySelector('[data-neural-metric="monitor"]'), summary = root.querySelector('[data-nn-monitor-summary]');
    function render() {
      summary.textContent = '接入 ' + state.received + ' 条 · 处理 ' + state.processed + ' 条';
      var spec = chart(state, mode, selection); if (!spec) return;
      // 浮窗隐藏时仍保留最新采样，重新开启后无需等待下一轮即可显示。
      graph.dataset.chartSpec = JSON.stringify(spec);
      if (graph.hidden || root.querySelector('[data-nn-window="monitor"]')?.hidden) return;
      if (graph.firstElementChild) graph.firstElementChild.dispatchEvent(new CustomEvent('chart-data-update', { detail: spec }));
    }
    function click(event) {
      var button = event.target.closest('[data-nn-monitor-tab]'); if (!button) return;
      mode = button.dataset.nnMonitorTab;
      root.querySelectorAll('[data-nn-monitor-tab]').forEach(function (item) { item.setAttribute('aria-selected', String(item === button)); });
      root.querySelector('[data-nn-monitor-agent-scope]').hidden = mode !== 'agents';
      graph.hidden = mode !== 'traffic' && mode !== 'agents';
      root.querySelector('[data-nn-logs]').hidden = mode !== 'logs';
      root.querySelector('[data-neural-metric="occupancy"]').hidden = mode !== 'occupancy';
      render(); window.dispatchEvent(new CustomEvent('hangyu-neural-render'));
    }
    function change(event) { if (!event.target.matches('[data-nn-monitor-agent-scope]')) return; selection = event.target.value; render(); }
    root.addEventListener('click', click); root.addEventListener('change', change);
    return { collect: function (arrival) { collect(state, arrival); }, sample: function (at) { sample(state, at); render(); },
      dispose: function () { root.removeEventListener('click', click); root.removeEventListener('change', change); } };
  }
  window.HangyuNeuralMonitor = { create: create, collect: collect, sample: sample, chart: chart, mount: mount };
})();
