/** 市场 / 项目 / 财务中心：只读取经营投影，按经营者关注重排指标、图表与清单。 */
(function () {
  "use strict";
  var source = window.HangyuOperating.executive;

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (char) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char];
    });
  }
  function amount(value) { return Number(value).toLocaleString("zh-CN"); }
  function sum(list, pick) { return list.reduce(function (total, item) { return total + Number(pick(item) || 0); }, 0); }
  function months() { return Array.from({ length: 12 }, function (_, index) { return (index + 1) + "月"; }); }
  var DAY = 86400000;
  function day(value) { return new Date(value + "T00:00:00"); }
  function days(from, to) { return Math.round((to - from) / DAY); }
  function monthDay(value) { return (value.getMonth() + 1) + "-" + String(value.getDate()).padStart(2, "0"); }
  function plantName(id) { var plant = source.plants.filter(function (item) { return item.id === id; })[0]; return plant ? plant.name : id; }
  function heading(title, note) { return '<header class="ceo-section-head"><h2>' + esc(title) + '</h2><span>' + esc(note) + '</span></header>'; }
  function chart(key, spec) {
    return '<div class="ceo-chart" data-executive-chart="' + esc(key) + '" data-chart-spec="' + esc(JSON.stringify(spec)) + '"><span class="ceo-chart-loading">正在绘制经营图表…</span></div>';
  }
  function metric(label, value, unit, note, warn) {
    return '<div class="ceo-metric' + (warn ? ' is-warning' : '') + '"><span>' + esc(label) + '</span><strong>' + value + (unit ? '<small>' + esc(unit) + '</small>' : '') + '</strong><p>' + esc(note) + '</p></div>';
  }
  function metrics(rows, label) { return '<div class="ceo-metrics" aria-label="' + esc(label) + '">' + rows.join("") + '</div>'; }
  /** 经营者洞察条：每张卡只回答一个“所以呢”，不重复图表。 */
  function insights(items) {
    return '<div class="ceo-insights">' + items.map(function (item) {
      return '<article class="ceo-insight is-' + (item.tone || "neutral") + '"><span>' + esc(item.label) + '</span><b>' + esc(item.title) + '</b><p>' + esc(item.detail) + '</p><em>' + esc(item.metric) + '</em></article>';
    }).join("") + '</div>';
  }
  function panel(title, note, body) { return '<section class="ceo-chart-panel">' + heading(title, note) + body + '</section>'; }
  function listPanel(title, note, rows) {
    return panel(title, note, '<div class="ceo-center-rows">' + rows.join("") + '</div>');
  }
  /** 按订单权重分摊新签订单，尾差落在 12 月，保证合计等于累计新签。 */
  function monthlyIntake(vm) {
    var weights = months().map(function (_, index) { return sum(vm.plants, function (plant) { return plant.orderWeights[index]; }); });
    var total = weights.reduce(function (value, item) { return value + item; }, 0), allocated = 0;
    return weights.map(function (value, index) {
      var result = index === 11 ? vm.intake - allocated : Math.round(vm.intake * value / total);
      allocated += result;
      return result;
    });
  }
  function monthlyRevenue(vm) {
    return vm.charts.revenue.data.series[0].values;
  }
  /** 市场中心：新签、商机、报价、赢单与客户集中度放在同一转化口径下。 */
  function market(vm) {
    var order = monthlyIntake(vm), revenue = monthlyRevenue(vm);
    var opportunity = Math.round(vm.intake / 0.32), quotes = Math.round(vm.intake / 0.55);
    var monthly = vm.actual / source.closedMonth;
    var rows = [
      metric("新签订单", amount(vm.intake), "", "订单收入比 " + vm.bookToBill.toFixed(2), false),
      metric("商机金额", amount(opportunity), "", "按赢单率 32% 折算", false),
      metric("报价金额", amount(quotes), "", "报价 → 合同 55%", false),
      metric("赢单率", "32.0", "%", "合同 / 商机 · 仿真口径", false),
      metric("平均转化周期", "68", "天", "线索 → 合同", false),
      metric("订单收入比", vm.bookToBill.toFixed(2), "", "新签 / 已结账收入", vm.bookToBill < 1),
      metric("前两大客户占比", vm.top2Share.toFixed(0), "%", "集团客户集中度", vm.top2Share > 35),
      metric("在手订单", amount(vm.backlog), "", "覆盖 " + (monthly ? (vm.backlog / monthly).toFixed(1) : "0.0") + " 个月", false)
    ];
    var trend = { kind: "bar", compact: true, stacked: false, title: "月度新签与收入转化", unit: "万元", data: { labels: months(), series: [{ name: "新签订单", values: order }, { name: "营业收入", values: revenue }] } };
    var customers = { kind: "bar", compact: true, stacked: false, title: "集团客户收入结构", unit: "%", data: { labels: source.customers.map(function (item) { return item.name; }), series: [{ name: "收入占比", values: source.customers.map(function (item) { return item.share; }) }] } };
    var plants = { kind: "bar", compact: true, stacked: false, title: "各厂新签与在手订单", unit: "万元", data: { labels: vm.plants.map(function (plant) { return plant.name; }), series: [{ name: "新签订单", values: vm.plants.map(function (plant) { return plant.intake; }) }, { name: "在手订单", values: vm.plants.map(function (plant) { return plant.backlog; }) }] } };
    var stages = [["线索", Math.round(vm.intake / 0.18)], ["商机", opportunity], ["报价", quotes], ["中标", Math.round(vm.intake / 0.82)], ["合同", vm.intake]];
    var max = stages[0][1] || 1;
    var funnel = '<div class="ceo-funnel">' + stages.map(function (stage) {
      return '<div class="ceo-funnel-row"><span>' + stage[0] + '</span><i style="width:' + Math.max(6, stage[1] / max * 100) + '%"></i><b>' + amount(stage[1]) + '</b></div>';
    }).join("") + '<p class="ceo-funnel-note">合同 / 线索 18% · 商机赢单 32% · 平均周期 68 天</p></div>';
    return metrics(rows, "市场中心") + insights([
      { label: "增长质量", title: "订单增长有支撑", detail: "新签订单 " + amount(vm.intake) + "，订单收入比 " + vm.bookToBill.toFixed(2) + "；在手订单覆盖 " + (monthly ? (vm.backlog / monthly).toFixed(1) : "0.0") + " 个月。", metric: "在手 " + amount(vm.backlog) + " 万元", tone: "good" },
      { label: "转化瓶颈", title: "商机到合同仅 32%", detail: "报价到合同 55%；赢单率提升 3pp，可多转约 " + amount(Math.round(vm.intake / 0.32 * 0.03)) + " 万元合同。", metric: "平均周期 68 天", tone: "warn" },
      { label: "结构风险", title: "前两大客户占 " + vm.top2Share.toFixed(0) + "%", detail: (vm.plants.slice().sort(function (a, b) { return a.intake - b.intake; })[0].name) + "新签最低，订单储备偏薄；需补充新客户与新赛道订单。", metric: "重点客户 " + (source.customers.length - 1) + " 家", tone: "warn" }
    ]) + '<div class="ceo-chart-grid">' +
      panel("月度新签与收入转化", "订单转收入 · 金额单位：万元", chart("market-trend", trend)) +
      panel("订单转化漏斗", "线索 → 合同 · 仿真口径", funnel) +
      panel("集团客户收入结构", "前两大客户合计 " + vm.top2Share.toFixed(0) + "%", chart("market-customers", customers)) +
      panel("各厂新签与在手订单", "金额单位：万元", chart("market-plants", plants)) +
      '</div>';
  }
  /** 项目中心：项目级进度甘特 + 交付风险，先看项目再看工厂。 */
  function project(vm) {
    var plan3 = sum(vm.plants, function (plant) { return plant.deliveryPlan.reduce(function (total, value) { return total + value; }, 0); });
    var orders = (window.HangyuOperating.orders || []).filter(function (order) {
      return vm.id === "all" || order.factories.indexOf(vm.id) >= 0;
    });
    var peak = vm.plants.reduce(function (best, plant) { return plant.load > best.load ? plant : best; }, vm.plants[0]);
    var monthly = vm.actual / source.closedMonth;
    var rows = [
      metric("在执行项目", amount(orders.length), "个", "重点项目 · 甘特覆盖", false),
      metric("在手项目金额", amount(vm.backlog), "", "覆盖 " + (monthly ? (vm.backlog / monthly).toFixed(1) : "0.0") + " 个月", false),
      metric("未来 3 月计划交付", amount(plan3), "", "12 月 " + amount(vm.plants.reduce(function (total, plant) { return total + plant.deliveryPlan[0]; }, 0)), false),
      metric("12 月风险待交", amount(vm.risk), "", "占 12 月计划 " + (plan3 ? (vm.plants.reduce(function (total, plant) { return total + plant.deliveryRisk[0]; }, 0) / vm.plants.reduce(function (total, plant) { return total + plant.deliveryPlan[0]; }, 0) * 100).toFixed(1) : "0.0") + "%", vm.risk > 0),
      metric("准时交付率", vm.otd.toFixed(1), "%", "目标 ≥ " + source.deliveryTarget + "%", vm.otd < source.deliveryTarget),
      metric("项目毛利率", vm.margin.toFixed(1), "%", "目标 ≥ " + source.marginTarget + "%", vm.margin < source.marginTarget),
      metric("负荷峰值", peak.load, "%", peak.name + " · 关注瓶颈工序", peak.load >= 90),
      metric("供应商达交", vm.supplierOtd.toFixed(1), "%", "支撑项目齐套", vm.supplierOtd < 90)
    ];
    var today = day(source.asOf), windowStart = today, windowEnd = new Date(today.getTime() + 7 * DAY);
    var items = orders.map(function (order) {
      var due = day(order.due), start = new Date(due.getTime() - 21 * DAY);
      if (start < windowStart) windowStart = start;
      if (due > windowEnd) windowEnd = due;
      return { order: order, start: start, due: due };
    });
    windowStart = new Date(windowStart.getTime() - 2 * DAY);
    windowEnd = new Date(windowEnd.getTime() + 3 * DAY);
    var span = Math.max(1, days(windowStart, windowEnd));
    function pct(value) { return Math.max(0, Math.min(100, days(windowStart, value) / span * 100)); }
    var todayPct = pct(today);
    var riskCount = items.filter(function (item) {
      return item.order.status !== "正常" || (days(today, item.due) <= 3 && item.order.progress < 90);
    }).length;
    var totalAmount = items.reduce(function (total, item) { return total + Number(item.order.amount || 0); }, 0);
    var firstDue = items.slice().sort(function (a, b) { return a.due - b.due; })[0];
    var workMap = {};
    (window.HangyuOperating.workOrders || []).forEach(function (work) { workMap[work.id] = work; });
    var ticks = [0, 0.25, 0.5, 0.75, 1].map(function (ratio) { return monthDay(new Date(windowStart.getTime() + span * ratio * DAY)); });
    var axis = '<div class="ceo-gantt-axis"><span>项目 / 客户</span><div class="ceo-gantt-ticks">' + ticks.map(function (label) { return '<span>' + label + '</span>'; }).join("") + '</div><span>进度</span><span>状态</span></div>';
    var body = items.map(function (item) {
      var order = item.order, left = pct(item.start), right = pct(item.due), width = Math.max(1, right - left);
      var warn = order.status !== "正常", fill = width * order.progress / 100;
      var stageRows = (order.workOrders || []).map(function (id, index) {
        var work = workMap[id];
        if (!work) return "";
        var segLeft = left + width * index / order.workOrders.length, segWidth = width / order.workOrders.length;
        return '<div class="ceo-gantt-row is-stage" data-gantt-work="' + esc(work.id) + '" title="' + esc(work.result) + '"><div class="ceo-gantt-info"><span>' + esc(plantName(work.factoryId)) + ' · ' + esc(work.name) + '</span></div>' +
          '<div class="ceo-gantt-track"><i class="ceo-gantt-seg" style="left:' + segLeft + '%;width:' + segWidth + '%"></i><i class="ceo-gantt-fill is-stage" data-stage-fill data-width="' + segWidth + '" style="left:' + segLeft + '%;width:' + segWidth * work.progress / 100 + '%"></i><i class="ceo-gantt-today" style="left:' + todayPct + '%"></i></div>' +
          '<div class="ceo-gantt-progress"><b data-gantt-work-progress>' + work.progress + '%</b></div>' +
          '<div class="ceo-gantt-status ' + (work.status === "正常" ? 'is-good' : 'is-risk') + '">' + esc(work.status) + '</div></div>';
      }).join("");
      return '<div class="ceo-gantt-row is-project" data-gantt-order="' + esc(order.id) + '"><div class="ceo-gantt-info"><b>' + esc(order.id) + '</b><span>' + esc(order.name) + '</span><em>' + esc(order.customer) + ' · ' + esc(plantName(order.lead)) + '牵头</em></div>' +
        '<div class="ceo-gantt-track"><i class="ceo-gantt-plan" style="left:' + left + '%;width:' + width + '%"></i><i class="ceo-gantt-fill ' + (warn ? 'is-risk' : '') + '" data-gantt-fill data-width="' + width + '" style="left:' + left + '%;width:' + fill + '%"></i><i class="ceo-gantt-milestone" style="left:' + (left + width * 0.2) + '%" title="投产"></i><i class="ceo-gantt-milestone" style="left:' + (left + width * 0.55) + '%" title="首件"></i><i class="ceo-gantt-milestone" style="left:' + right + '%" title="交付"></i><i class="ceo-gantt-today" style="left:' + todayPct + '%"></i></div>' +
        '<div class="ceo-gantt-progress"><b data-gantt-progress>' + order.progress + '%</b><span>' + esc(order.due.slice(5)) + '</span></div>' +
        '<div class="ceo-gantt-status ' + (warn ? 'is-risk' : 'is-good') + '">' + esc(order.status) + '</div></div>' + stageRows;
    }).join("");
    var summary = '<div class="ceo-gantt-summary"><span><b>' + items.length + '</b> 个项目</span><span><b class="' + (riskCount ? 'ceo-warn' : '') + '">' + riskCount + '</b> 个存在风险</span>' +
      '<span>最早到期 <b>' + (firstDue ? monthDay(firstDue.due) : "—") + '</b></span><span>重点订单金额 <b>' + amount(totalAmount) + '</b> 万元</span>' +
      '<span class="ceo-gantt-legend"><i class="is-plan"></i>计划 <i class="is-fill"></i>已完成 <i class="is-milestone"></i>里程碑 <i class="is-today"></i>今日</span></div>';
    var delivery = vm.charts.delivery;
    var backlogRisk = { kind: "bar", compact: true, stacked: false, title: "各厂在手项目与风险", unit: "万元", data: { labels: vm.plants.map(function (plant) { return plant.name; }), series: [{ name: "在手订单", values: vm.plants.map(function (plant) { return plant.backlog; }) }, { name: "风险待交", values: vm.plants.map(function (plant) { return plant.deliveryRisk.reduce(function (total, value) { return total + value; }, 0); }) }] } };
    return metrics(rows, "项目中心") + '<div class="ceo-project-body">' +
      panel("项目进度与甘特", "重点项目 · 计划周期按 21 天估算 · 今日 " + monthDay(today), summary + (items.length ? '<div class="ceo-gantt">' + axis + '<div class="ceo-gantt-body">' + body + '</div></div>' : '<div class="ceo-empty">当前工厂范围没有项目数据</div>')) +
      '<div class="ceo-project-lower">' +
        panel("未来三个月交付压力", "按牵头工厂归属 / 万元", chart("project-delivery", delivery)) +
        panel("各厂在手项目与风险", "金额单位：万元", chart("project-backlog", backlogRisk)) +
      '</div></div>';
  }
  /** 财务中心：收入成本、回款逾期、成本偏差和分厂财务清单。 */
  function finance(vm) {
    var costVariance = vm.costVariance;
    var rows = [
      metric("营业收入", amount(vm.actual), "", "目标完成 " + (vm.actual / vm.target * 100).toFixed(1) + "%", false),
      metric("营业成本", amount(vm.costActual), "", "同收入预算 " + amount(vm.costBudget), false),
      metric("毛利额", amount(vm.gross), "", "毛利率 " + vm.margin.toFixed(1) + "%", false),
      metric("毛利率", vm.margin.toFixed(1), "%", "目标 ≥ " + source.marginTarget + "%", vm.margin < source.marginTarget),
      metric("累计回款", amount(vm.cash), "", "回款目标达成 " + vm.cashRate.toFixed(1) + "%", vm.cashRate < 100),
      metric("逾期应收", amount(vm.overdue), "", "占应收 " + vm.overdueRate.toFixed(1) + "%", vm.overdue > 0),
      metric("成本偏差", (costVariance > 0 ? "+" : "") + amount(costVariance), "", (costVariance > 0 ? "超支 " : "节约 ") + Math.abs(costVariance / vm.costBudget * 100).toFixed(1) + "%", costVariance > 0),
      metric("现金周期", Math.round(vm.cashCycle), "天", "应收 + 存货 - 应付", vm.cashCycle > 90)
    ];
    var receivable = { kind: "bar", compact: true, stacked: false, title: "各厂应收与逾期", unit: "万元", data: { labels: vm.plants.map(function (plant) { return plant.name; }), series: [{ name: "应收", values: vm.plants.map(function (plant) { return plant.receivable; }) }, { name: "逾期", values: vm.plants.map(function (plant) { return plant.overdue; }) }] } };
    var costRank = vm.plants.map(function (plant) {
      var actual = plant.costs.actual.reduce(function (total, value) { return total + value; }, 0);
      var budget = plant.costs.budget.reduce(function (total, value) { return total + value; }, 0);
      return { name: plant.name, variance: actual - budget };
    }).sort(function (a, b) { return b.variance - a.variance; }).slice(0, 2).map(function (item) { return item.name; }).join("、");
    var list = vm.plants.map(function (plant) {
      var actual = plant.costs.actual.reduce(function (total, value) { return total + value; }, 0);
      var budget = plant.costs.budget.reduce(function (total, value) { return total + value; }, 0);
      var variance = Math.round(actual - budget);
      return '<article class="ceo-decision"><div><span>' + esc(plant.name) + '</span><b class="' + (plant.overdue ? 'ceo-warn' : '') + '">逾期 ' + amount(plant.overdue) + '</b></div>' +
        '<h3>应收 ' + amount(plant.receivable) + ' · 回款 ' + amount(plant.cash) + ' 万元</h3>' +
        '<p>回款达成 ' + (plant.cash / plant.cashTarget * 100).toFixed(1) + '% · 成本偏差 ' + (variance > 0 ? '+' : '') + amount(variance) + ' 万元</p>' +
        '<footer><span>毛利率 ' + plant.margin.toFixed(1) + '%</span><time>预算 ' + amount(budget) + '</time></footer></article>';
    });
    return metrics(rows, "财务中心") + insights([
      { label: "利润质量", title: "毛利率低于目标 " + (source.marginTarget - vm.margin).toFixed(1) + "pp", detail: "成本偏差 " + (costVariance > 0 ? "+" : "") + amount(Math.round(costVariance)) + " 万元（" + Math.abs(costVariance / vm.costBudget * 100).toFixed(1) + "%），" + costRank + "成本压力最大。", metric: "毛利 " + amount(Math.round(vm.gross)) + " 万元", tone: "warn" },
      { label: "现金回收", title: "回款率 " + vm.cashRate.toFixed(1) + "%，逾期 " + amount(vm.overdue), detail: "六安、南昌逾期合计 " + amount(sum(vm.plants.filter(function (plant) { return plant.id === "luan" || plant.id === "nanchang"; }), function (plant) { return plant.overdue; })) + " 万元；延迟回收将挤压 12 月现金安排。", metric: "现金周期 " + Math.round(vm.cashCycle) + " 天", tone: "warn" },
      { label: "营运资金", title: "存货占用 " + amount(vm.inventory) + " 万元", detail: "应收 " + amount(vm.receivable) + "、应付 " + amount(vm.payables) + "；现金周期 " + Math.round(vm.cashCycle) + " 天，周转效率尚可。", metric: "回款 " + amount(vm.cash) + " 万元", tone: "good" }
    ]) + '<div class="ceo-chart-grid">' +
      panel("营业收入与预算", "1—11 月 · 金额单位：万元", chart("finance-revenue", vm.charts.revenue)) +
      panel("成本预算与偏差", "同收入规模预算 / 万元", chart("finance-cost", vm.charts.cost)) +
      panel("各厂应收与逾期", "金额单位：万元", chart("finance-receivable", receivable)) +
      listPanel("分厂财务清单", "回款、逾期与成本偏差", list) +
      '</div>';
  }
  /** 实时仿真只改甘特进度条和数字，不重建图表，避免闪烁与滚动丢失。 */
  function refreshGantt(root) {
    if (!root) return;
    var orders = window.HangyuOperating.orders || [], works = window.HangyuOperating.workOrders || [];
    root.querySelectorAll("[data-gantt-order]").forEach(function (row) {
      var order = orders.filter(function (item) { return item.id === row.dataset.ganttOrder; })[0];
      if (!order) return;
      var fill = row.querySelector("[data-gantt-fill]"), value = row.querySelector("[data-gantt-progress]");
      if (fill) fill.style.width = Number(fill.dataset.width) * order.progress / 100 + "%";
      if (value) value.textContent = order.progress + "%";
    });
    root.querySelectorAll("[data-gantt-work]").forEach(function (row) {
      var work = works.filter(function (item) { return item.id === row.dataset.ganttWork; })[0];
      if (!work) return;
      var fill = row.querySelector("[data-stage-fill]"), value = row.querySelector("[data-gantt-work-progress]");
      if (fill) fill.style.width = Number(fill.dataset.width) * work.progress / 100 + "%";
      if (value) value.textContent = work.progress + "%";
    });
  }
  window.HangyuExecutiveCenters = { market: market, project: project, finance: finance, refreshGantt: refreshGantt };
})();
