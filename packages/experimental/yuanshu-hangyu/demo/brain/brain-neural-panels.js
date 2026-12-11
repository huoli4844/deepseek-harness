/** 调度台侧栏容器；维护消息筛选、独立采样和浮动卡片位置，只呈现场景快照，不执行后台操作。 */
(function () {
  'use strict';
  function mount(root, data, units, emit) {
    var api = window.HangyuNeuralActivity, view = window.HangyuNeuralView;
    var state = api.create(data, units), tab = 'all', timer = null, mine = false;
    var sceneMessageCount = 0;
    var fields = {}, charts = {}, lastAt = performance.now();
    var access = window.HangyuNeuralAccess.mount(root, data);
    var monitor = window.HangyuNeuralMonitor.mount(root, units);
    state.profiles.forEach(function (profile) {
      fields[profile.id] = { card: root.querySelector('[data-nn-agent-card="' + profile.id + '"]'),
        count: root.querySelector('[data-nn-count="' + profile.id + '"]'), work: root.querySelector('[data-nn-work="' + profile.id + '"]'),
        load: root.querySelector('[data-nn-load="' + profile.id + '"]'), status: root.querySelector('[data-nn-agent="' + profile.id + '"]') };
    });
    root.querySelectorAll('[data-neural-metric]:not([data-neural-metric="monitor"])').forEach(function (element) { charts[element.dataset.neuralMetric] = element; });
    function renderInbox() {
      var vm = api.inbox(state, tab, mine), html = view.inbox(vm, tab);
      var scroller = root.querySelector('[data-nn-inbox]'), previousTop = scroller.scrollTop, previousHeight = scroller.scrollHeight;
      var focusTab = document.activeElement && document.activeElement.dataset.nnInboxTab;
      root.querySelector('[data-nn-inbox-tabs]').innerHTML = html.tabs;
      scroller.innerHTML = html.records;
      if (previousTop > 8) scroller.scrollTop = previousTop + scroller.scrollHeight - previousHeight;
      if (focusTab) root.querySelector('[data-nn-inbox-tab="' + focusTab + '"]').focus({ preventScroll: true });
      root.querySelector('[data-nn-inbox-count]').textContent = '累计 ' + state.messageTotal + ' 条';
      var toggle = root.querySelector('[data-nn-inbox-mine]');
      if (toggle) { toggle.setAttribute('aria-pressed', String(mine)); toggle.querySelector('[data-nn-inbox-mine-count]').textContent = vm.mineCount; }
    }
    function renderMetrics() {
      var specs = api.charts(state);
      Object.keys(charts).forEach(function (key) {
        var element = charts[key], spec = specs[key];
        element.dataset.chartSpec = JSON.stringify(spec);
        if (!element.hidden && !element.closest('.nn-window')?.hidden && element.firstElementChild) element.firstElementChild.dispatchEvent(new CustomEvent(
          key === 'occupancy' ? 'chart-waveform-update' : 'chart-data-update', { detail: spec }));
      });
    }
    function renderProfiles() {
      state.profiles.forEach(function (profile) {
        var item = fields[profile.id], current = api.profileOf(state, profile.id);
        item.count.textContent = current.count === null ? '—' : current.count; item.load.textContent = profile.load === null ? '占用待接入' : '占用 ' + profile.load + '%';
        item.work.textContent = profile.detail; item.work.title = profile.detail;
        item.status.textContent = current.active ? '处理中' : current.received ? '监听中' : profile.tokens === null ? '待接入' : '监听中';
        item.card.classList.toggle('is-busy', current.active > 0);
        item.card.querySelectorAll('.nn-subagent').forEach(function (child) {
          var summary = api.profileOf(state, child.dataset.nnSelect);
          child.querySelector('b').textContent = summary.active ? '处理中' : '待命';
          child.querySelector('.nn-subagent-count').textContent = '在办 ' + summary.active + ' · 累计 ' + summary.received;
        });
      });
    }
    function sample() {
      var now = performance.now(), delta = Math.min(1500, now - lastAt); lastAt = now;
      if (document.hidden || !root.classList.contains('is-active')) return;
      var arrivals = api.advance(state, delta);
      renderProfiles(); renderMetrics();
      var incoming = access.update(state.elapsed, true);
      if (incoming) {
        var message = { id: incoming.trace, nodeId: ({ device: 'dispatch-equipment-agent', erp: 'dispatch-order-agent', mes: 'dispatch-execute-agent', qms: 'process-verify-agent' }[incoming.type]), category: 'running', caseId: incoming.order === 'HY-021' ? 'CASE-021' : incoming.order === 'HY-018' ? 'CASE-018' : 'CASE-025',
          occurredAt: new Date(state.baseAt + state.elapsed).toISOString(), title: incoming.factoryName + ' ' + incoming.name + ' · ' + incoming.payload,
          detail: incoming.trace + ' · 已接入星云，等待路由至' + incoming.destination };
        state.messages.unshift(message); state.messageTotal++;
        monitor.collect({ access: incoming, message: message }); emit({ access: incoming, message: message }); renderInbox();
      }
      if (arrivals.length) {
        renderInbox(); arrivals.forEach(function (arrival) { monitor.collect(arrival); emit(arrival); });
      }
      monitor.sample(state.baseAt + state.elapsed);
    }
    root.addEventListener('click', function (event) {
      var button = event.target.closest('button'); if (!button) return;
      if (button.hasAttribute('data-nn-inbox-mine')) { mine = !mine; root.querySelector('[data-nn-inbox]').scrollTop = 0; renderInbox(); return; }
      if (button.hasAttribute('data-nn-inbox-tab')) { tab = button.dataset.nnInboxTab; root.querySelector('[data-nn-inbox]').scrollTop = 0; renderInbox(); }
    });
    monitor.sample(state.baseAt); renderProfiles(); renderInbox(); renderMetrics(); timer = window.setInterval(sample, 1000);
    return { dispose: function () { monitor.dispose(); window.clearInterval(timer); },
      profile: function (id) { return api.profileOf(state, id); },
      focus: function (id) {
        var work = data.workOrders.find(function (item) { return item.id === id; });
        var orderId = work ? work.orderId : id;
        var entry = data.cases.find(function (item) { return item.orderId === orderId; });
        state.focusCaseId = entry ? entry.id : null;
        if (mine) renderInbox();
      },
      clearScene: function () { state.messages = state.messages.filter(function (item) { return !item.scenario; }); state.messageTotal -= sceneMessageCount; sceneMessageCount = 0; state.profiles.forEach(function (profile) { profile.sceneCounts = {}; profile.sceneUntil = {}; }); renderProfiles(); renderInbox(); },
      recordScene: function (message, agentId) {
        state.messages.unshift(message); state.messages = state.messages.slice(0, 80); state.messageTotal++; sceneMessageCount++;
        var profile = state.profiles.find(function (item) { return agentId.startsWith(item.id + '-'); });
        if (profile) {
          var capability = profile.steps.find(function (item) { return agentId === profile.id + '-' + item.id + '-agent'; });
          if (capability) {
            profile.sceneCounts = profile.sceneCounts || {}; profile.sceneUntil = profile.sceneUntil || {};
            profile.sceneCounts[capability.id] = (profile.sceneCounts[capability.id] || 0) + 1; profile.sceneUntil[capability.id] = state.elapsed + 2200;
            monitor.collect({ profile: { id: profile.id, steps: profile.steps, detail: capability.name + '：' } });
          }
        }
        renderProfiles(); renderInbox();
      },
      time: function () { return new Date(state.baseAt + state.elapsed); },
      mountCharts: function () { renderMetrics(); window.dispatchEvent(new CustomEvent('hangyu-neural-render')); } };
  }
  window.HangyuNeuralPanels = { mount: mount };
})();
