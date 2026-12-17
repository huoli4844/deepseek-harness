/** 神经调度台容器；编排视图选择、演示事件与会话轨迹，不执行生产变更或伪造后台回执。 */
(function () {
  'use strict';
  var modelApi = window.HangyuNeuralModel, view = window.HangyuNeuralView, schedule = window.HANGYU_SCHEDULE;
  var operating = window.HangyuOperating;
  if (!modelApi || !view || !operating || !schedule) return;
  if (window.HangyuNeuralFactory) operating = window.HangyuNeuralFactory.scope(operating);
  schedule = window.HangyuNeuralActivity.scheduleOf(schedule, operating);
  var model = modelApi.build(schedule, operating), tasks = modelApi.taskList(operating);
  var root = document.createElement('section');
  root.className = 'nn-shell'; root.setAttribute('data-brain-panel', 'dispatch'); root.setAttribute('aria-label', '智能调度神经网络');
  root.classList.toggle('is-active', !document.body.classList.contains('brain-alt-view'));
  root.innerHTML = view.shell(model, tasks, schedule); document.body.appendChild(root);
  document.body.classList.add('neural-dispatch-ready');
  document.body.classList.add('brain-menu-dismissed');
  var completedRoutes = new Map(), routeTimers = new Set(), showCompletedRoutes = false, showCompletedNodes = true, showExceptionNodes = true, showLabels = true, autoRotate = true, routeEpoch = 0;
  var hiddenCategories = new Set(['agent','input','activity','decision','output','equipment','personnel','department','logistics']), onlySelectedTask = true, clusterLayout = false, focusTaskId = tasks[0].id, simulationOrderId = null, highlightedKeys = null;
  var selected = 'brain', task = tasks[0], step = 0, route = null, logCount = 0, pulse = 0, taskTab = 'orders';
  var departments = window.HangyuNeuralActivity.departments(operating);
  root.querySelector('[data-nn-dept-count]').textContent = departments.length;
  root.querySelectorAll('[data-nn-category]').forEach(function (button) {
    button.setAttribute('aria-pressed', String(!hiddenCategories.has(button.dataset.nnCategory)));
  });
  var chart = root.querySelector('[data-neural-chart]'), nodePositions = {};
    chart.addEventListener('chart-neural-geometry', function (event) {
    nodePositions = Object.fromEntries(event.detail.points.map(function (point) { return [point.key, point]; }));
  });
  var routing = window.HangyuNeuralRouting.mount(root, chart);
  var clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  var stages = window.HangyuNeuralCatalog.stages().concat(model.edges.filter(function (edge) {
    return /^(eq-flow-|person-flow-|work-flow-|transfer-)/.test(edge.source);
  }).map(function (edge) { return { source: edge.source, target: edge.target, label: edge.label,
    title: '两厂运行信息归集', zone: edge.source.startsWith('person-flow-') ? 'people' : edge.source.startsWith('work-flow-') ? 'tasks' : 'systems' }; }));
  function updateGraph(first) {
    var related = onlySelectedTask ? modelApi.related(model, operating, focusTaskId) : null;
    var labels = simulationOrderId ? modelApi.related(model, operating, simulationOrderId) : related;
    if (highlightedKeys) {
      if (related) highlightedKeys.forEach(function (key) { related.add(key); });
      if (labels) highlightedKeys.forEach(function (key) { labels.add(key); });
    }
    var focusedWork = departments.find(function (item) { return item.id === focusTaskId; });
    var historyOwner = focusedWork ? focusedWork.orderId : focusTaskId;
    var spec = modelApi.graph(model, selected, route, hiddenCategories, { cluster: clusterLayout, visibleKeys: related, labelKeys: labels, highlightedKeys: highlightedKeys, completedEdges: showCompletedRoutes ? completedRoutes.get(historyOwner) : null, walkedEdges: completedRoutes.get(historyOwner), showCompleted: showCompletedNodes, showExceptions: showExceptionNodes, showLabels: showLabels, autoRotate: autoRotate }); chart.dataset.chartSpec = JSON.stringify(spec);
    if (first) window.dispatchEvent(new CustomEvent('hangyu-neural-render'));
    else chart.firstElementChild && chart.firstElementChild.dispatchEvent(new CustomEvent('chart-network-update', { detail: spec }));
  }
  function rememberRoute(owner, current) {
    var epoch = routeEpoch;
    var timer = window.setTimeout(function () {
      routeTimers.delete(timer);
      if (epoch !== routeEpoch) return;
      if (!completedRoutes.has(owner)) completedRoutes.set(owner, new Set());
      completedRoutes.get(owner).add(JSON.stringify([current.source, current.target]));
      if (showCompletedRoutes || !showCompletedNodes) updateGraph(false);
    }, 1800);
    routeTimers.add(timer);
  }
  root.addEventListener('change', function (event) {
    if (event.target.matches('[data-nn-show-labels]')) { showLabels = event.target.checked; updateGraph(false); return; }
    if (event.target.matches('[data-nn-auto-rotate]')) { autoRotate = event.target.checked; updateGraph(false); return; }
    if (event.target.matches('[data-nn-show-completed]')) { showCompletedNodes = event.target.checked; updateGraph(false); return; }
    if (event.target.matches('[data-nn-show-exceptions]')) { showExceptionNodes = event.target.checked; updateGraph(false); return; }
    if (!event.target.matches('[data-nn-completed-routes]')) return;
    showCompletedRoutes = event.target.checked; updateGraph(false);
  });
  function relatedText(id) {
    if (/^(YD-026|order-flow-|logistics-)/.test(id) && window.HangyuNeuralOrderData) return 'YD-026 · ' + window.HangyuNeuralOrderData.order.name;
    var order = operating.orders.find(function (item) { return item.id === id; });
    if (order) return order.id + ' · ' + order.name;
    var work = operating.workOrders.find(function (item) { return item.id === id; });
    if (work) return work.orderId + ' · ' + work.name;
    var person = operating.people.find(function (item) { return item.id === id; });
    if (person) return (person.orderId || '部门任务') + ' · ' + person.task;
    return task.id + ' · ' + task.name;
  }
  function detailHtml(id) {
    var node = model.nodes.find(function (item) { return item.key === id; });
    if (!node) return '';
    var inputs = model.edges.filter(function (edge) { return edge.target === id; }).map(function (edge) {
      var from = model.nodes.find(function (item) { return item.key === edge.source; }); return from ? from.label : edge.source;
    });
    var content = view.detail(node, inputs.slice(0, 3).join('、') || '业务事件与任务输入', relatedText(id));
    var profile = panels && panels.profile(id);
    if (profile) content += '<small class="nn-agent-scope">本次会话处理事项 · 不代表生产任务完工</small><div class="nn-hover-metrics"><span>在办 <b>' + profile.active + '</b></span><span>累计接收 <b>' + profile.received + '</b></span><span>已处理 <b>' + profile.settled + '</b></span><span>资源占用 <b>' + (profile.load === null ? '待接入' : profile.load + '%') + '</b></span><span>Token <b>' + (profile.tokens === null ? '待接入' : profile.tokens.toLocaleString()) + '</b></span></div><p>' + view.esc(profile.ontology + ' · ' + profile.detail) + '</p>';

    if (window.HangyuNeuralAnalysis) {
      var analysis = window.HangyuNeuralAnalysis.report(operating, model, id);
      content += '<section class="nn-hover-analysis is-' + analysis.risk + '"><b>AI 分析结论</b><p>' + view.esc(analysis.summary) + '</p><b>行动指导</b><p>' + view.esc(analysis.guidance) + '</p></section>';
    }
    content += modelApi.facts(operating, model, id).map(function (row) { return '<div class="nn-fact"><span>' + view.esc(row[0]) + '</span><b>' + view.esc(row[1]) + '</b></div>'; }).join('');
    return content;
  }
  function select(id, reveal, position, highlight) {
    var node = model.nodes.find(function (item) { return item.key === id; });
    if (!node) return;
    var showDetails = reveal !== false && root.dataset.nnDetailsEnabled === 'true';
    root.querySelector('[data-nn-node-peek]').hidden = !showDetails;
    highlightedKeys = highlight === false ? null : new Set([id]);
    if (highlight !== false) model.edges.forEach(function (edge) {
      if (edge.source === id) highlightedKeys.add(edge.target);
      if (edge.target === id) highlightedKeys.add(edge.source);
    });
    selected = id; root.querySelector('[data-nn-detail]').innerHTML = detailHtml(id);
    root.querySelector('[data-nn-node-status]').textContent = route && (route.source === id || route.target === id) ? '正在处理' : '已选择';
    root.querySelectorAll('[data-nn-select]').forEach(function (button) { button.classList.toggle('is-selected', button.dataset.nnSelect === id); });
    updateGraph(false);
    if (showDetails && !details && position && windows) windows.placeNode({ x: position.x + chart.getBoundingClientRect().left - root.getBoundingClientRect().left,
      y: position.y + chart.getBoundingClientRect().top - root.getBoundingClientRect().top });
    if (showDetails && details) details.open(id, position || nodePositions[id]);
  }
  function log(actor, text, nodeId) {
    var list = root.querySelector('[data-nn-logs]'), line = document.createElement('button');
    line.type = 'button'; line.className = 'nn-log-entry'; line.dataset.nnNode = nodeId || (actor === '工艺自动化智能体' ? 'process' : 'dispatch');
    line.innerHTML = '<time>' + clock.format(panels.time()) + '</time><b>' + view.esc(actor) + '</b><span>' + view.esc(text) + '</span>';
    list.prepend(line); while (list.children.length > 40) list.lastElementChild.remove();
    logCount++; root.querySelector('[data-nn-log-count]').textContent = logCount + ' 条';
  }
  function internalFlow(source, destination, label, zone, done) {
    if (zone === 'logs') zone = 'monitor';
    var panel = root.querySelector('[data-nn-zone="' + zone + '"]');
    var key = destination === 'brain' ? source : destination;
    var target = panel && panel.querySelector('[data-nn-node="' + key + '"], [data-nn-select="' + key + '"], [data-nn-task="' + key + '"]');
    if (!target && panel) target = panel.querySelector('.nn-message, .nn-access-row, .nn-person, .nn-subagent, .nn-monitor-chart, .nn-task');
    routing.send(target || panel, label, destination === 'brain', done);
  }
  function tick() {
    root.querySelector('[data-nn-clock]').textContent = clock.format(panels.time());
    if (!root.classList.contains('is-active') || document.hidden) return;
    if (orderPlayer && orderPlayer.active()) return;
    var current = stages[step % stages.length];
    route = { source: current.source === 'TASK' ? task.id : current.source.replace('AGENT', task.agent),
      target: current.target.replace('AGENT', task.agent), label: current.label, pulse: ++pulse };
    var activeNode = current.target === 'brain' ? current.source : current.target;
    if (activeNode === 'TASK') activeNode = task.id;
    rememberRoute(task.id, route);
    updateGraph(false); internalFlow(route.source, route.target, current.label, current.zone);
    root.querySelector('[data-nn-node-status]').textContent = selected === route.source || selected === route.target ? '正在处理' : '监听中';
    if (!root.querySelector('[data-nn-node-peek]').hidden) root.querySelector('[data-nn-detail]').innerHTML = detailHtml(selected);
    if (details) details.refresh();
    var actor = schedule.units.find(function (unit) { return route.source === unit.id || route.source.startsWith(unit.id + '-'); });
    log(actor ? actor.name + '智能体' : '元枢-AI 领域智慧大脑', task.id + ' · ' + current.title + ' / ' + current.label, model.nodes.some(function (item) { return item.key === activeNode; }) ? activeNode : task.id); step++;
  }
  root.addEventListener('click', function (event) {
    var button = event.target.closest('button');
    var selectable = event.target.closest('[data-nn-node], [data-nn-select]');
    if (selectable && (!button || !button.hasAttribute('data-nn-close-peek'))) {
      var nodeId = selectable.dataset.nnNode || selectable.dataset.nnSelect;
      select(nodeId, true, nodePositions[nodeId]);
    }
    if (!button) return;
    if (button.hasAttribute('data-nn-task-ai') && window.HangyuNeuralAnalysis) {
      window.dispatchEvent(new CustomEvent('hangyu-panel-ai-report', { detail: { report: window.HangyuNeuralAnalysis.report(operating, model, button.dataset.nnTaskAi), opener: button, panel: root } }));
      return;
    }
    if (button.hasAttribute('data-nn-task-focus')) {
      highlightedKeys = null; onlySelectedTask = !onlySelectedTask; button.setAttribute('aria-pressed', String(onlySelectedTask)); updateGraph(false);
    }
    if (button.hasAttribute('data-nn-cluster-layout')) {
      highlightedKeys = null; clusterLayout = !clusterLayout; button.setAttribute('aria-pressed', String(clusterLayout));
      updateGraph(false);
      if (chart && chart.firstElementChild) chart.firstElementChild.dispatchEvent(new CustomEvent('chart-neural-reset'));
    }
    if (button.hasAttribute('data-nn-show-all')) {
      highlightedKeys = null;
      var typeButtons = Array.from(root.querySelectorAll('[data-nn-category]'));
      var allVisible = typeButtons.every(function (item) { return item.getAttribute('aria-pressed') === 'true'; });
      typeButtons.forEach(function (item) {
        var type = item.dataset.nnCategory;
        if (allVisible) hiddenCategories.add(type); else hiddenCategories.delete(type);
        item.setAttribute('aria-pressed', String(!allVisible));
      });
      button.setAttribute('aria-pressed', String(!allVisible));
      var selectedNode = model.nodes.find(function (item) { return item.key === selected; });
      if (selectedNode && hiddenCategories.has(selectedNode.category)) { selected = 'brain'; root.querySelector('[data-nn-node-peek]').hidden = true; }
      updateGraph(false);
    }
    if (button.hasAttribute('data-nn-category')) {
      highlightedKeys = null;
      var category = button.dataset.nnCategory;
      if (hiddenCategories.has(category)) hiddenCategories.delete(category); else hiddenCategories.add(category);
      button.setAttribute('aria-pressed', String(!hiddenCategories.has(category)));
      var chosenNode = model.nodes.find(function (item) { return item.key === selected; });
      if (chosenNode && hiddenCategories.has(chosenNode.category)) { selected = 'brain'; root.querySelector('[data-nn-node-peek]').hidden = true; }
      updateGraph(false);
    }
    if (button.hasAttribute('data-nn-close-peek')) root.querySelector('[data-nn-node-peek]').hidden = true;
    if (button.hasAttribute('data-nn-task')) {
      var chosen = (taskTab === 'orders' ? tasks : departments).find(function (item) { return item.id === button.dataset.nnTask; });
      focusTaskId = chosen.id;
      panels.focus(focusTaskId);
      task = chosen.orderId ? tasks.find(function (item) { return item.id === chosen.orderId; }) : chosen; step = 0;
      if (chosen.orderId) task = Object.assign({}, task, { agent: chosen.agent });
      root.querySelector('[data-nn-tasks]').innerHTML = view.tasks(taskTab === 'orders' ? tasks : departments, chosen.id); updateGraph(false); tick();
    }
    if (button.hasAttribute('data-nn-task-tab')) {
      taskTab = button.dataset.nnTaskTab;
      root.querySelectorAll('[data-nn-task-tab]').forEach(function (item) { item.setAttribute('aria-selected', String(item === button)); });
      root.querySelector('[data-nn-tasks]').innerHTML = view.tasks(taskTab === 'orders' ? tasks : departments, task.id); tick();
    }
    if (button.hasAttribute('data-nn-reset') && chart.firstElementChild) chart.firstElementChild.dispatchEvent(new CustomEvent('chart-neural-reset'));

  });
  var panels = window.HangyuNeuralPanels.mount(root, operating, schedule.units, function (arrival) {
    if (arrival.access) {
      var source = arrival.access, agent = source.type === 'qms' ? 'process' : 'dispatch';
      log(source.factoryName + ' ' + source.name, source.trace + ' · ' + source.payload, source.type === 'qms' ? 'process-verify-agent' : source.type === 'mes' ? 'dispatch-execute-agent' : source.type === 'device' ? 'dispatch-equipment-agent' : 'dispatch-order-agent');
      var input = ({device:'dispatch-equipment-agent',erp:'dispatch-order-agent',mes:'dispatch-execute-agent',qms:'process-verify-agent'})[source.type];
      internalFlow('systems', input, source.payload, 'systems', function () {
        internalFlow(input, agent, source.destination + ' · 接收分析任务', 'agents');
      });
      return;
    }
    var capability = arrival.profile.steps.find(function (item) { return arrival.profile.detail.indexOf(item.name + '：') === 0; });
    log(arrival.profile.name, arrival.message.title, capability ? arrival.profile.id + '-' + capability.id + '-agent' : arrival.profile.id);
    var subagent = capability && root.querySelector('[data-nn-select="' + arrival.profile.id + '-' + capability.id + '-agent"]');
    if (subagent) routing.flash(subagent);
    var child = capability ? arrival.profile.id + '-' + capability.id + '-agent' : arrival.profile.id;
    internalFlow(arrival.inbound ? child : arrival.profile.id, arrival.inbound ? arrival.profile.id : child, arrival.message.title, 'agents', function () {
      routing.flash(root.querySelector('[data-nn-zone="inbox"]'));
    });
  });
  panels.focus(focusTaskId);
  var personnel = window.HangyuNeuralPeople.mount(root, operating);
  var windows = window.HangyuNeuralWindows.mount(root);
  var details = window.HangyuNeuralDetails ? window.HangyuNeuralDetails.mount(root, chart, detailHtml) : null;
  var orderPlayer = window.HangyuNeuralOrder ? window.HangyuNeuralOrder.mount(root, function (vm, run) {
    highlightedKeys = null;
    simulationOrderId = vm.stage ? vm.order.id : null;
    if (vm.index === 0 || !vm.stage) focusTaskId = vm.stage ? vm.order.id : tasks[0].id;
    panels.focus(focusTaskId);
    window.HangyuNeuralOrderModel.project(model, vm);
    var simulated = tasks.find(function (item) { return item.id === vm.order.id; });
    if (!simulated) { simulated = { id: vm.order.id, name: vm.order.name, due: vm.order.due, agent: 'dispatch' }; tasks.push(simulated); }
    simulated.progress = vm.progress; simulated.state = vm.stage ? vm.stage.name : '待启动';
    task = simulated;
    [['LA','六安热处理',vm.heat],['HF','合肥精加工',vm.machining]].forEach(function (work) {
      var id = 'YD-026-' + work[0], row = departments.find(function (item) { return item.id === id; });
      if (!row) { row = { id: id, orderId: vm.order.id, name: work[1], due: vm.order.due, agent: 'dispatch' }; departments.push(row); }
      row.progress = Math.round(work[2] / vm.order.quantity * 100); row.state = work[2] === vm.order.quantity ? '已完成' : work[2] ? '执行中' : vm.index < 3 ? '待排单' : '已排单';
    });
    root.querySelector('[data-nn-dept-count]').textContent = departments.length;
    if (taskTab === 'departments') root.querySelector('[data-nn-tasks]').innerHTML = view.tasks(departments, vm.order.id);

    root.querySelector('[data-nn-task-tab=orders] span').textContent = tasks.length;
    if (taskTab === 'orders') root.querySelector('[data-nn-tasks]').innerHTML = view.tasks(tasks, vm.order.id);
    if (!vm.stage) { routeEpoch++; completedRoutes.delete(vm.order.id); panels.clearScene(); route = null; updateGraph(false); if (details) details.refresh(); return; }
    var current = vm.stage, previous = vm.index ? vm.stages[vm.index - 1].id : vm.order.id;
    route = { source: previous, target: current.id, label: current.input, pulse: ++pulse }; selected = current.id;
    rememberRoute(vm.order.id, route);
    panels.recordScene({ id: 'order-' + run + '-' + vm.index, scenario: true, nodeId: current.id, category: vm.completed ? 'closed' : 'running',
      occurredAt: panels.time().toISOString(), title: vm.order.id + ' · ' + current.name, detail: current.action + '；' + current.output }, current.agent);
    log(current.owner, vm.order.id + ' · ' + current.action, current.id);
    updateGraph(false); internalFlow(previous, current.id, current.output, current.zone);
    routing.flash(root.querySelector('[data-nn-select="' + current.agent + '"]'));
    if (details) details.refresh();
  }, function (id) { select(id, true, nodePositions[id]); }) : null;
  var hover = window.HangyuNeuralHover.mount(root, model, detailHtml);
  window.addEventListener('hangyu-neural-select', function (event) { var node = model.nodes[event.detail.index]; if (node) select(node.key, true, nodePositions[node.key]); });
  window.addEventListener('hangyu-operating-navigate', function (event) {
    if (event.detail.view !== 'dispatch') return;
    var context = event.detail.context || {}, entry = operating.cases.find(function (item) { return item.id === context.caseId; });
    if (entry) {
      task = tasks.find(function (item) { return item.id === entry.orderId; }) || task; taskTab = 'orders'; step = 0;
      focusTaskId = task.id;
      panels.focus(focusTaskId);
      root.querySelector('[data-nn-tasks]').innerHTML = view.tasks(tasks, task.id); select(task.id, true, nodePositions[task.id]); tick();
    }
    updateGraph(true); panels.mountCharts();
  });
  var channel;
  var seen = new Set();
  if (window.BroadcastChannel) {
    channel = new BroadcastChannel('yuanshu-hangyu-trajectory');
    channel.addEventListener('message', function (event) {
      var payload = event.data;
      if (!payload || payload.type !== 'hangyu-trajectory' || !Array.isArray(payload.items)) return;
      payload.items.slice(-3).forEach(function (item) {
        var signature = item.id + '|' + item.status + '|' + item.subtitle;
        if (!item.title || seen.has(signature)) return;
        seen.add(signature); if (seen.size > 200) seen.delete(seen.values().next().value);
        log('工作区会话', item.title + (item.subtitle ? ' · ' + item.subtitle : ''));
      });
    });
    channel.postMessage({ type: 'yuanshu-hangyu-trajectory-hello' });
  }
  updateGraph(true); select('brain', false, null, false); tick(); panels.mountCharts();
  var timer = window.setInterval(tick, 3600);
  window.addEventListener('pagehide', function () { window.clearInterval(timer); routeTimers.forEach(function (pending) { window.clearTimeout(pending); }); routeTimers.clear(); if (orderPlayer) orderPlayer.dispose(); panels.dispose(); routing.dispose(); windows.dispose(); if (details) details.dispose(); hover.dispose(); personnel.dispose(); if (channel) channel.close(); });
})();
