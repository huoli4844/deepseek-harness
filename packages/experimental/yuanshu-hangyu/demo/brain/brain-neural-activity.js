/** 调度台活动投影；复用智能体实态快照，生成独立采样、消息分类与部门任务，不读接口、不执行生产操作。 */
(function () {
  'use strict';
  var categories = [{ id: 'all', name: '全部' }, { id: 'review', name: '人工审核' },
    { id: 'procurement', name: '采购跟踪' }, { id: 'closed', name: '已闭环' }, { id: 'running', name: '处理中' }];
  function scheduleOf(schedule, data) {
    var units = window.HangyuNeuralCatalog.agents;
    return Object.assign({}, schedule, { units: units, modes: units.map(function (unit) {
      return { name: unit.name, en: unit.ontology, desc: unit.input, steps: unit.steps.map(function (step) { return { t: step.name, d: step.detail, role: step.role }; }) };
    }) });
  }
  function departments(data) {
    return data.workOrders.map(function (work) {
      var person = data.people.find(function (item) { return item.id === work.personId; });
      return { id: work.id, name: work.name, progress: work.progress, state: work.status, orderId: work.orderId,
        due: person ? person.department + ' · ' + person.name : '生产部', agent: 'dispatch' };
    });
  }
  function create(data, units) {
    var source = data.agentDesk;
    var profiles = units.map(function (unit) {
      var keys = ['order', 'schedule', 'material', 'equipment', 'quality', 'collaboration'];
      var resource = { tokens: 0, load: [0, 0, 0, 0] };
      keys.forEach(function (key) { var row = source.resources.find(function (item) { return item.id === key; });
        resource.tokens += row.tokens; row.load.forEach(function (value, index) { resource.load[index] += value / keys.length; }); });
      resource.load = resource.load.map(Math.round);
      var process = unit.id === 'process';
      if (process) resource = { tokens: null, load: [null, null, null, null] };
      return { id: unit.id, name: unit.name + '智能体', role: unit.role, key: unit.id, count: process ? null : source.history.length, tokens: resource.tokens,
        load: resource.load[0], samples: Array(30).fill(resource.load[0]), resource: resource,
        cadence: { first: process ? 5100 : 900, period: process ? 8300 : 4700 }, next: process ? 5100 : 900, sequence: 0, busyUntil: 0, detail: unit.role, steps: unit.steps };
    });
    return { profiles: profiles, elapsed: 0, baseAt: source.clockAt, source: source, focusCaseId: null,
      messages: source.history.map(function (item) { return Object.assign({}, item); }).sort(function (a, b) { return Date.parse(b.occurredAt) - Date.parse(a.occurredAt); }),
      cpu: Array(30).fill(64), gpu: Array(30).fill(66), throughput: Array(30).fill(0), tokens: Array(30).fill(0),
      tokenTotal: profiles.reduce(function (sum, item) { return sum + item.tokens; }, 0), messageTotal: source.history.length };
  }
  function advance(state, delta) {
    state.elapsed += delta;
    var arrivals = [], tokenRate = 0;
    state.profiles.forEach(function (profile) {
      if (state.elapsed >= profile.next) {
        profile.sequence++; if (profile.count !== null) profile.count++; profile.next = state.elapsed + profile.cadence.period;
        profile.busyUntil = state.elapsed + 2200;
        var capability = profile.steps[(profile.sequence - 1) % profile.steps.length];
        profile.detail = capability.name + '：' + capability.detail;
        var message = { id: profile.id + '-' + profile.sequence, category: 'running', caseId: 'CASE-025',
          nodeId: profile.id + '-' + capability.id + '-agent', occurredAt: new Date(state.baseAt + state.elapsed).toISOString(), title: profile.name + ' · ' + capability.name,
          detail: capability.detail, agent: profile.name };
        state.messages.unshift(message); state.messageTotal++;
        arrivals.push({ profile: profile, message: message, inbound: profile.sequence % 2 === 0 });
      }
      if (profile.tokens === null) return;
      profile.load = profile.resource.load[profile.sequence % profile.resource.load.length] + (state.elapsed < profile.busyUntil ? 9 : 0);
      profile.samples.push(profile.load); profile.samples.shift();
      var consumed = Math.round(profile.load * (state.elapsed < profile.busyUntil ? 3.4 : 1.2));
      profile.tokens += consumed; tokenRate += consumed;
    });
    state.messages.sort(function (a, b) { return Date.parse(b.occurredAt) - Date.parse(a.occurredAt); });
    state.messages = state.messages.slice(0, 80); state.tokenTotal += tokenRate;
    var busy = state.profiles.filter(function (profile) { return state.elapsed < profile.busyUntil; }).length;
    [[state.cpu, 51 + busy * 5], [state.gpu, 58 + busy * 6], [state.throughput, arrivals.length], [state.tokens, tokenRate]].forEach(function (entry) {
      entry[0].push(entry[1]); entry[0].shift();
    });
    return arrivals;
  }
  function profileOf(state, id) {
    var parent = state.profiles.find(function (item) { return id === item.id || id.startsWith(item.id + '-'); });
    if (!parent) return null;
    var step = parent.steps.find(function (item) { return id === parent.id + '-' + item.id + '-agent'; });
    var index = step ? parent.steps.indexOf(step) : -1;
    var current = parent.sequence ? (parent.sequence - 1) % parent.steps.length : -1;
    var busy = parent.busyUntil > state.elapsed && (!step || current === index);
    var counts = parent.sceneCounts || {}, until = parent.sceneUntil || {};
    var sceneReceived = step ? counts[step.id] || 0 : Object.keys(counts).reduce(function (sum, key) { return sum + counts[key]; }, 0);
    var sceneActive = step ? Number((until[step.id] || 0) > state.elapsed) : Object.keys(until).filter(function (key) { return until[key] > state.elapsed; }).length;

    var received = step ? Math.max(0, Math.floor((parent.sequence + parent.steps.length - 1 - index) / parent.steps.length)) : parent.sequence;
    received += sceneReceived;
    var active = (busy ? 1 : 0) + sceneActive;
    return Object.assign({}, parent, { count: parent.count === null && !sceneReceived ? null : (parent.count || 0) + sceneReceived, name: step ? step.name + '子智能体' : parent.name,
      active: active, received: received, settled: Math.max(0, received - active),
      detail: step ? step.detail : parent.detail, ontology: parent.id === 'process' ? '工艺知识本体' : '调度业务本体',
      load: step ? null : parent.load, tokens: step ? null : parent.tokens });
  }
  function waves(state) {
    return { kind: 'waveform', title: '各智能体实时资源占用趋势', motion: true,
      channels: state.profiles.filter(function (profile) { return profile.load !== null; }).map(function (profile) { return { key: profile.id, label: profile.name,
        load: profile.load || 0, values: profile.samples.map(function (value) { return (value || 0) / 100; }) }; }) };
  }
  function curve(title, names, arrays, unit) {
    return { kind: 'combo', title: title, unit: unit, compact: true, micro: true, lineSeries: names,
      data: { labels: arrays[0].map(function (_, index) { return index === 29 ? '现在' : '-' + (29 - index) + 's'; }),
        series: names.map(function (name, index) { return { name: name, values: arrays[index] }; }) } };
  }
  function charts(state) {
    return { occupancy: waves(state), resources: curve('智慧脑 CPU / GPU 占用', ['CPU %', 'GPU %'], [state.cpu, state.gpu], '%'),
      traffic: curve('消息处理速率', ['消息 / 秒'], [state.throughput], '条/秒'),
      tokens: curve('智慧脑与智能体 Token 消耗速率', ['Token / 秒'], [state.tokens], 'Token/s') };
  }
  /** “与我相关”取当前选中任务案例与待人工审核消息，范围随任务监控切换。 */
  function isMine(state, message) {
    return message.category === 'review' || (!!state.focusCaseId && message.caseId === state.focusCaseId);
  }
  function matches(state, message, tab, mine) {
    return (tab === 'all' || message.category === tab) && (!mine || isMine(state, message));
  }
  function inbox(state, tab, mine) {
    return { mineCount: state.messages.filter(function (message) { return isMine(state, message); }).length,
      tabs: categories.map(function (category) { return { id: category.id, name: category.name,
        count: state.messages.filter(function (message) { return matches(state, message, category.id, mine); }).length }; }),
      records: state.messages.filter(function (message) { return matches(state, message, tab, mine); }).slice(0, 30),
      reviews: state.source.reviews.map(function (review) { return Object.assign({}, review,
        { waitMinutes: Math.floor((state.baseAt + state.elapsed - Date.parse(review.requestedAt)) / 60000) }); }) };
  }
  window.HangyuNeuralActivity = { profileOf: profileOf, scheduleOf: scheduleOf, create: create, advance: advance, departments: departments, charts: charts, inbox: inbox };
})();
