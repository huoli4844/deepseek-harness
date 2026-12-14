/** 老板执行视角：展示设备影响、人员成果与问题闭环；仅消费独立仿真模型，不请求接口或写入业务。 */
(function () {
  "use strict";
  var data = window.HangyuOperating;
  if (!data) return;
  var definitions = {
    people: { label: "组织执行与工作成果", description: "从岗位任务，追到当天产出、成果与验收", list: "人员与岗位", detail: "今日计划—执行—成果", items: data.people, key: "personId" },
  };
  var states = {};

  /** 文本统一转义，避免场景文案形成可执行标记。 */
  function esc(value) { return String(value === undefined || value === null ? "— — —" : value).replace(/[&<>"']/g, function (char) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]; }); }
  /** 只根据场景原值表达风险，不把缺失值判为正常。 */
  function tone(value) { return /异常|预警|受阻|风险|待确认|待复核|暂停|故障|待验收|缺料|待前序|待质量/.test(value || "") ? "attention" : /完成|闭环|通过|运行|已验收/.test(value || "") ? "steady" : "neutral"; }
  /** 查找稳定工厂标识对应的业务名称。 */
  function plantName(id) { var plant = data.factories.find(function (item) { return item.id === id; }); return plant ? plant.name : "跨厂协同"; }
  /** 从设备工单或员工订单关系找到唯一订单。 */
  function relatedOrder(item) {
    return data.orders.find(function (order) { return order.id === item.orderId || (order.workOrders || []).some(function (work) { return (typeof work === "string" ? work : work.id) === item.workOrderId; }); });
  }
  /** 关联对象统一沿共享入口下钻。 */
  function action(label, kind, id) { return '<button type="button" class="xe-link" data-xe-action="' + kind + '" data-xe-id="' + esc(id) + '">' + esc(label) + '</button>'; }
  /** 语义字段清单替代无关统计卡。 */
  function fields(rows) { return '<dl class="xe-fields">' + rows.map(function (row) { return '<div><dt>' + esc(row[0]) + '</dt><dd>' + esc(row[1]) + '</dd></div>'; }).join("") + '</dl>'; }
  /** 工作阶段明确表达输入、执行、成果和验收。 */
  function phase(name, value, active) { return '<article class="xe-phase' + (active ? ' is-current' : '') + '"><span>' + esc(name) + '</span><p>' + esc(value) + '</p></article>'; }

  /** 人员详情以交付成果和验收作为终点。 */
  function personDetail(item) {
    var order = relatedOrder(item), equipment = data.equipment.filter(function (candidate) { return candidate.personId === item.id; });
    return '<div class="xe-object-heading"><span>' + esc(item.id) + ' / ' + esc(plantName(item.factoryId)) + '</span><h2>' + esc(item.name) + '<small>' + esc(item.role) + '</small></h2><b class="xe-state ' + tone(item.status) + '">' + esc(item.status) + '</b></div>' +
      fields([["所属部门", item.department], ["关联工单", item.workOrderId], ["订单责任", order ? order.id + " / " + order.name : item.orderId], ["任务状态", item.status]]) +
      '<div class="xe-phases xe-work-phases">' + phase("今日计划", item.task, true) + phase("执行关联", item.workOrderId ? "按工单 " + item.workOrderId + " 执行，成果与订单同步归集" : "按岗位任务执行") + phase("工作成果", item.result) + phase("验收反馈", item.acceptance) + '</div>' +
      '<section class="xe-deliverable"><span>成果交付</span><h3>' + esc(item.result) + '</h3><p>' + esc(item.acceptance) + '</p><small>没有验收记录时不视为已完成。</small></section>' +
      '<div class="xe-related">' + (order ? action("查看关联订单", "order", order.id) : "") + action("进入" + plantName(item.factoryId), "factory", item.factoryId) + equipment.map(function (machine) { return action("查看设备 " + machine.id, "equipment", machine.id); }).join("") + '</div>';
  }

  /** 问题闭环突出经营影响、人工确认与证据，而非智能体技术负载。 */
  function caseDetail(item) {
    var order = relatedOrder(item), steps = item.steps || [];
    return '<div class="xe-object-heading"><span>' + esc(item.id) + '</span><h2>' + esc(item.title) + '</h2><b class="xe-state ' + tone(item.state) + '">' + esc(item.state) + '</b></div>' +
      '<section class="xe-impact"><span>经营影响</span><h3>' + esc(item.impact) + '</h3><p>问题责任：' + esc(item.owner) + (order ? " / 关联订单 " + esc(order.id) : "") + '</p>' + (order ? action("穿透到订单执行", "order", order.id) : "") + '</section>' +
      '<div class="xe-case-flow">' + steps.map(function (step, index) { return '<article class="xe-case-step ' + tone(step.state) + '"><div><span>' + (index + 1) + '</span><h3>' + esc(step.name) + '</h3><b>' + esc(step.state) + '</b></div><p>' + esc(step.result) + '</p></article>'; }).join("") + '</div>' +
      '<div class="xe-governance"><b>决策与执行边界</b><p>方案展示、人工复核、执行验证分别留痕。本原型不提交批准、调配或排产写操作。</p></div>';
  }

  /** 列表当前范围和选中对象始终一致。 */
  function visibleItems(view) {
    var state = states[view], items = definitions[view].items || [];
    return items.filter(function (item) {
      if (view !== "agents") {
        if (state.factoryId !== "all" && item.factoryId !== state.factoryId) return false;
        if (!state.departmentId) return true;
        var plant = data.factories.find(function (entry) { return entry.id === state.factoryId; });
        var department = plant && plant.departments.find(function (entry) { return entry.id === state.departmentId; });
        if (!department) return false;
        if (view === "people") return item.department === department.name;
        return department.lines.some(function (line) { return line.equipment === item.id; }) || data.people.some(function (person) { return person.id === item.personId && person.department === department.name; });
      }
      if (state.factoryId === "all") return true;
      var order = relatedOrder(item); return order && ((order.factories || []).includes(state.factoryId) || order.lead === state.factoryId);
    });
  }
  /** 渲染可选择队列，并保留跨页面带入的对象。 */
  function render(view) {
    var state = states[view], panel = document.querySelector('[data-brain-panel="' + view + '"]');
    var items = visibleItems(view), selected = items.find(function (item) { return item.id === state.selectedId; }) || items[0];
    if (selected) state.selectedId = selected.id;
    panel.querySelector(".xe-scope").innerHTML = '<button type="button" data-xe-filter="all" aria-pressed="' + (state.factoryId === "all") + '">公司全域</button>' + data.factories.map(function (plant) { return '<button type="button" data-xe-filter="' + esc(plant.id) + '" aria-pressed="' + (state.factoryId === plant.id) + '">' + esc(plant.name) + '</button>'; }).join("");
    panel.querySelector(".xe-list-count").textContent = items.length + " 项 / " + (state.departmentId ? "所选部门" : "当前范围");
    panel.querySelector(".xe-object-list").innerHTML = items.map(function (item) {
      var status = item.status || item.state, title = view === "people" ? item.name + " / " + item.role : view === "agents" ? item.title : item.id + " / " + item.name;
      var note = view === "people" ? item.task : view === "agents" ? item.impact : plantName(item.factoryId) + " / " + (item.workOrderId || "未分配工单");
      return '<button type="button" class="xe-object-row' + (selected && item.id === selected.id ? ' is-selected' : '') + '" data-xe-select="' + esc(item.id) + '" aria-pressed="' + !!(selected && item.id === selected.id) + '"><span><b>' + esc(title) + '</b><em class="' + tone(status) + '">' + esc(status) + '</em></span><p>' + esc(note) + '</p></button>';
    }).join("") || '<p class="xe-empty">当前工厂没有登记此类记录。</p>';
    panel.querySelector(".xe-detail-content").innerHTML = selected ? (view === "people" ? personDetail(selected) : caseDetail(selected)) : '<div class="xe-empty">选择其他工厂查看执行记录。</div>';
  }

  /** 统一处理对象选择、范围和共享业务下钻。 */
  function interact(view, event) {
    var button = event.target.closest("button"); if (!button) return;
    var state = states[view], filter = button.getAttribute("data-xe-filter"), selection = button.getAttribute("data-xe-select"), kind = button.getAttribute("data-xe-action"), id = button.getAttribute("data-xe-id");
    if (filter) { state.factoryId = filter; state.departmentId = null; render(view); }
    if (selection) { state.selectedId = selection; render(view); }
    if (!kind) return;
    var ui = window.HangyuOperatingUI; if (!ui) return;
    if (kind === "order") ui.openOrder(id);
    if (kind === "factory") ui.openFactory(id);
    if (kind === "person") ui.navigate("people", { personId: id });
    if (kind === "equipment") ui.navigate("equipment", { equipmentId: id });
  }

  Object.keys(definitions).forEach(function (view) {
    var definition = definitions[view], panel = document.querySelector('[data-brain-panel="' + view + '"]');
    if (!panel) return;
    panel.className = "brain-view xe-view";
    states[view] = { factoryId: "all", departmentId: null, selectedId: null };
    panel.innerHTML = '<div class="xe-root"><header class="xe-heading"><div><span class="xe-subtitle">' + esc(definition.description) + '</span><h1>' + esc(definition.label) + '</h1></div><div class="xe-simulation"><small>当日执行口径 / 北京时间</small></div></header><div class="xe-scope" aria-label="工厂范围"></div><div class="xe-body"><section class="xe-queue"><header><h2>' + definition.list + '</h2><span class="xe-list-count"></span></header><div class="xe-object-list"></div></section><section class="xe-detail"><header><h2>' + definition.detail + '</h2><span>对象、订单与责任关联</span></header><div class="xe-detail-content"></div></section></div></div>';
    panel.addEventListener("click", function (event) { interact(view, event); });
    render(view);
  });
  window.addEventListener("hangyu-operating-navigate", function (event) {
    var view = event.detail.view, definition = definitions[view]; if (!definition) return;
    var context = event.detail.context || {}, state = states[view]; if (!state) return;
    if (context[definition.key]) { state.selectedId = context[definition.key]; state.factoryId = "all"; state.departmentId = null; }
    else if (context.factoryId) { state.factoryId = context.factoryId; state.departmentId = context.departmentId || null; }
    render(view);
  });
})();
