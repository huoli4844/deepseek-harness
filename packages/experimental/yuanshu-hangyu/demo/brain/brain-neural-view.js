/** 调度神经网络展示层；只渲染传入的节点和运营快照，不读取接口或持有调度状态。 */
(function () {
  'use strict';
  function esc(value) { return String(value == null ? '' : value).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function card(title, id, content, extra) {
    return '<section class="nn-card" data-nn-zone="' + id + '"><header><h2>' + title + '</h2>' + (extra || '') + '</header>' + content + '</section>';
  }
  function tasks(list, active) {
    return list.map(function (task) { return '<div class="nn-task-row"><button type="button" class="nn-task' + (task.id === active ? ' is-selected' : '') + '" data-nn-task="' + esc(task.id) + '" data-nn-node="' + esc(task.id) + '">'
      + '<span><b>' + esc(task.id) + '</b><em>' + esc(task.state) + '</em></span><strong>' + esc(task.name) + '</strong>'
      + (task.orderId ? '<span class="nn-task-department">' + esc(task.due) + ' · ' + esc(task.orderId) + '</span>' : '')
      + '<span class="nn-progress"><i style="width:' + task.progress + '%"></i></span><small>完成 ' + task.progress + '%<span>交付 ' + esc(task.due) + '</span></small></button><button type="button" class="nn-task-ai" data-nn-task-ai="' + esc(task.id) + '" title="AI分析" aria-label="AI分析 ' + esc(task.id) + '"><img src="assets/ai-analysis.svg?v=20261209-neural26" width="16" height="16" alt=""></button></div>'; }).join('');
  }
  function roster(units) {
    return units.map(function (unit) { return '<article class="nn-agent-card" data-nn-agent-card="' + unit.id + '">'
      + '<div class="nn-agent-grip"><i></i><b>' + esc(unit.name) + '智能体</b></div>'
      + '<button type="button" class="nn-agent" data-nn-select="' + unit.id + '"><span><strong data-nn-count="' + unit.id + '">0</strong><small data-nn-count-label="' + unit.id + '">业务事项</small></span><span><em data-nn-agent="' + unit.id + '">监听中</em><small data-nn-load="' + unit.id + '">占用 —</small></span></button>'
      + '<p class="nn-agent-scope">' + esc(unit.ontology) + ' · ' + unit.steps.length + ' 项能力</p>'
      + '<div class="nn-subagents">' + unit.steps.map(function (step) { return '<button type="button" class="nn-subagent" data-nn-select="' + unit.id + '-' + step.id + '-agent" data-nn-node="' + unit.id + '-' + step.id + '-agent" title="' + esc(step.detail) + '"><i></i><span>' + esc(step.name) + '子智能体</span><em class="nn-subagent-count">在办 — · 累计 —</em><b>待命</b></button>'; }).join('') + '</div>'
      + '<p data-nn-work="' + unit.id + '">' + esc(unit.role) + '</p></article>'; }).join('');
  }
  function detail(node, upstream, related) {
    var role = { brain: '推理中枢', agent: '智能体', input: '输入节点', activity: '活动节点', decision: '判断节点', output: '输出节点' };
    return '<span class="nn-type">' + role[node.role] + '</span><h3>' + esc(node.label) + '</h3><p>' + esc(node.detail) + '</p>'
      + '<dl><div><dt>当前动作</dt><dd>' + esc(node.caption) + '</dd></div><div><dt>上游输入</dt><dd>' + esc(upstream || '任务上下文与资源快照') + '</dd></div><div><dt>处理约束</dt><dd>交期优先 · 资源可用 · 人工确认</dd></div>' + (related ? '<div><dt>关联事项</dt><dd>' + esc(related) + '</dd></div>' : '') + '</dl>';
  }
  function shell(model, list, schedule) {
    return '<div class="nn-top"><div><span class="nn-live"></span><b>元枢-AI 领域智慧大脑</b><span>实时调度神经网络</span></div><div class="nn-top-meta"><time data-nn-clock></time></div></div>'
      + '<div class="nn-main"><aside class="nn-left">'
      + card('任务监控', 'tasks', '<div class="nn-tabs" role="tablist" aria-label="任务类型"><button type="button" role="tab" aria-selected="true" data-nn-task-tab="orders">监控订单 <span>' + list.length + '</span></button><button type="button" role="tab" aria-selected="false" data-nn-task-tab="departments">监控工单 <span data-nn-dept-count></span></button></div><div class="nn-scroll" data-nn-tasks>' + tasks(list, list[0].id) + '</div>')
      + card('消息中心', 'inbox', '<div class="nn-tabs nn-inbox-tabs" role="tablist" aria-label="消息分类" data-nn-inbox-tabs></div><div class="nn-scroll nn-inbox" data-nn-inbox></div>', '<span class="nn-inbox-head"><button type="button" class="nn-inbox-mine" data-nn-inbox-mine aria-pressed="false" title="只看当前选中任务与待我审核的消息"><i></i>与我相关<b data-nn-inbox-mine-count>0</b></button><span data-nn-inbox-count></span></span>')
      + '</aside><section class="nn-stage"><div class="nn-graph" data-neural-chart></div>'
      + '<aside class="nn-node-peek" data-nn-node-peek hidden><header><span data-nn-node-status>已选择</span><button type="button" data-nn-close-peek aria-label="关闭节点详情">×</button></header><div class="nn-detail" data-nn-detail>' + detail(model.nodes[0]) + '</div><p class="nn-processing-line" data-nn-processing></p></aside>'
      + '<div class="nn-legend" aria-label="星云节点显隐"><div class="nn-legend-row" aria-label="节点类型"><button type="button" data-nn-show-all aria-pressed="false" title="显示全部类型节点">全部显示</button>' + [['agent','智能体'],['input','输入'],['activity','活动'],['decision','判断'],['output','输出'],['equipment','设备'],['personnel','人员'],['department','部门'],['task','任务'],['workorder','工单'],['logistics','物流']].map(function (item) { return '<button type="button" data-nn-category="' + item[0] + '" aria-pressed="true"><i></i>' + item[1] + '</button>'; }).join('') + '</div><div class="nn-legend-row" aria-label="流程显示控制"><button type="button" class="nn-task-focus" data-nn-task-focus aria-pressed="true" title="默认只显示选中订单或工单的关联节点"><i></i>仅看选中任务</button><button type="button" class="nn-task-focus nn-cluster-layout" data-nn-cluster-layout aria-pressed="false" title="把同一类型节点聚合为独立星云，节点按球面铺开避免重叠"><i></i>按类型聚合</button><label class="nn-completed-toggle"><input type="checkbox" data-nn-show-labels checked>显示文字标签</label><label class="nn-completed-toggle"><input type="checkbox" data-nn-completed-routes>高亮走完的流程线</label><label class="nn-completed-toggle"><input type="checkbox" data-nn-show-completed checked>显示已走完的流程及节点</label><label class="nn-completed-toggle"><input type="checkbox" data-nn-show-exceptions checked>显示异常流程及节点</label><label class="nn-completed-toggle"><input type="checkbox" data-nn-auto-rotate checked>自动旋转</label></div></div>'
      + '<div class="nn-hint">星云持续旋转 · 拖动节点重排 · 拖动中心大脑旋转 · Shift 拖动平移 · 滚轮缩放</div></section>'
      + '<aside class="nn-right">' + card('智能体列表', 'agents', '<div class="nn-agent-grid">' + roster(schedule.units) + '</div>', '<span class="nn-live-label">可拖动</span>')
      + card('异构系统接入', 'systems', '<div class="nn-access" data-nn-access></div>', '<span data-nn-access-count></span>') + '</aside></div>'
      + '<div class="nn-bottom">'
      + card('实时数据监控', 'monitor', '<div class="nn-tabs" role="tablist" aria-label="实时监控类型"><button type="button" role="tab" aria-selected="true" data-nn-monitor-tab="traffic">接入与处理</button><button type="button" role="tab" aria-selected="false" data-nn-monitor-tab="agents">智能体处理量</button><button type="button" role="tab" aria-selected="false" data-nn-monitor-tab="occupancy">占用趋势</button><button type="button" role="tab" aria-selected="false" data-nn-monitor-tab="logs">日志 <span data-nn-log-count></span></button></div><div class="nn-monitor-tools"><span data-nn-monitor-summary>等待采样</span><select data-nn-monitor-agent-scope aria-label="智能体监控范围" hidden><option value="main">主智能体</option><option value="dispatch">调度子智能体</option><option value="process">工艺子智能体</option></select></div><div class="nn-monitor-chart" data-neural-metric="monitor"></div><div class="nn-logs nn-scroll" data-nn-logs role="log" hidden></div><div class="nn-occupancy" data-neural-metric="occupancy" hidden></div><small class="nn-monitor-note">当前信息流 · 每秒采样 · 处理事件不代表生产执行完成</small>')
      + card('在岗人员监控', 'people', '<div data-nn-people-summary></div><div class="nn-scroll nn-people-list" data-nn-people></div>') + '</div><div class="nn-beams" aria-hidden="true"></div>';
  }
  function inbox(vm, active) {
    return { tabs: vm.tabs.map(function (tab) { return '<button type="button" role="tab" aria-selected="' + (tab.id === active) + '" data-nn-inbox-tab="' + tab.id + '">' + tab.name + '<span>' + tab.count + '</span></button>'; }).join(''),
      records: vm.records.map(function (item) {
        var review = vm.reviews.find(function (row) { return item.category === 'review' && row.caseId === item.caseId; });
        var time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date(item.occurredAt));
        return '<article class="nn-message is-' + item.category + '" data-nn-node="' + esc(item.nodeId || (item.caseId === 'CASE-018' ? 'HY-018' : item.caseId === 'CASE-021' ? 'HY-021' : 'HY-025')) + '"> <div><time>' + time + '</time><b>' + esc(item.title) + '</b></div><p>' + esc(item.detail) + '</p>'
          + (review ? '<small>待处理：' + esc(review.assignees.join('、')) + ' · 已等待 ' + review.waitMinutes + ' 分钟</small>' : '') + '</article>';
      }).join('') || '<p class="nn-empty">暂无此类消息</p>' };
  }
  window.HangyuNeuralView = { shell: shell, tasks: tasks, detail: detail, inbox: inbox, esc: esc };
})();
