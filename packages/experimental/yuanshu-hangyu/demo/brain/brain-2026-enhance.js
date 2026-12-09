/**
 * 2026 大屏增强层：在四个视角的既有结构上追加摘要指标与对比信息。
 * 只读 window.HangyuOperating，不修改数据、不触发业务写入。
 */
(function () {
  "use strict";

  var D = window.HangyuOperating;
  if (!D) return;

  var nf = function (value, digits) {
    var number = Number(value);
    if (!isFinite(number)) return "—";
    return number.toLocaleString("zh-CN", {
      minimumFractionDigits: digits || 0,
      maximumFractionDigits: digits || 0
    });
  };
  var pct = function (value, total) {
    if (!total) return "—";
    return (value / total * 100).toFixed(1);
  };
  var sum = function (list, pick) {
    return list.reduce(function (total, item) {
      var value = pick(item);
      return total + (isFinite(value) ? Number(value) : 0);
    }, 0);
  };
  var avg = function (list, pick) {
    return list.length ? sum(list, pick) / list.length : 0;
  };

  /** 生成一枚摘要卡。 */
  function chip(label, value, unit, note, tone) {
    return '<div class="af26-chip' + (tone ? ' is-' + tone : '') + '">' +
      '<span>' + label + '</span>' +
      '<b>' + value + (unit ? '<i>' + unit + '</i>' : '') + '</b>' +
      (note ? '<em>' + note + '</em>' : '') +
      '</div>';
  }

  /** 生成摘要条。 */
  function strip(items) {
    return '<div class="af26-strip">' + items.join("") + '</div>';
  }

  /** 移除上一轮注入并挂到锚点之后。 */
  function mount(panel, anchor, key, html) {
    if (!panel) return;
    panel.querySelectorAll('[data-af26="' + key + '"]').forEach(function (node) {
      node.remove();
    });
    if (!anchor || !html) return;
    var wrap = document.createElement("div");
    wrap.dataset.af26 = key;
    wrap.innerHTML = html;
    anchor.insertAdjacentElement("afterend", wrap);
  }

  function plantList() {
    return D.executive && Array.isArray(D.executive.plants) ? D.executive.plants : [];
  }

  function overview() {
    var panel = document.querySelector('[data-brain-panel="overview"]');
    if (!panel) return;
    var plants = plantList();
    if (!plants.length) return;
    var revenue = sum(plants, function (plant) { return plant.actual; });
    var target = sum(plants, function (plant) { return plant.target; });
    var cost = sum(plants, function (plant) { return plant.costs.actual.reduce(function (a, b) { return a + b; }, 0); });
    var budget = sum(plants, function (plant) { return plant.costs.budget.reduce(function (a, b) { return a + b; }, 0); });
    var gross = revenue - cost;
    var margin = revenue ? gross / revenue * 100 : 0;
    var delivery = avg(plants, function (plant) { return plant.delivery; });
    var quality = avg(plants, function (plant) { return plant.quality; });
    var cash = sum(plants, function (plant) { return plant.cash; });
    var cashTarget = sum(plants, function (plant) { return plant.cashTarget; });
    var overdue = sum(plants, function (plant) { return plant.overdue; });
    var backlog = sum(plants, function (plant) { return plant.backlog; });
    var marginTarget = D.executive.marginTarget || 20;

    var items = [
      chip("交付及时率", delivery.toFixed(1), "%", "目标 ≥ " + (D.executive.deliveryTarget || 96) + "%", delivery < (D.executive.deliveryTarget || 96) ? "warn" : "good"),
      chip("质量合格率", quality.toFixed(1), "%", "目标 ≥ " + (D.executive.qualityTarget || 98.5) + "%", quality < (D.executive.qualityTarget || 98.5) ? "warn" : "good"),
      chip("现金回收", pct(cash, cashTarget), "%", nf(cash) + " / " + nf(cashTarget) + " 万元", cash / cashTarget < 0.95 ? "warn" : "good"),
      chip("逾期应收", nf(overdue), "万元", nf(overdue / (cash + overdue) * 100, 1) + "% 占应收", "bad"),
      chip("在手订单", nf(backlog), "万元", "四厂合计 · 交付压力", "")
    ];
    mount(panel, panel.querySelector(".ceo-metrics"), "overview-strip", strip(items));

    // 四厂对比行补充交付、质量、现金三个口径。
    panel.querySelectorAll(".ceo-plant-facts button").forEach(function (button) {
      if (button.querySelector(".af26-pf")) return;
      var id = button.getAttribute("data-exec-factory");
      var plant = plants.filter(function (item) { return item.id === id; })[0];
      if (!plant) return;
      button.insertAdjacentHTML("beforeend",
        '<small class="af26-pf" title="交付 / 质量 / 现金回收">交 ' + plant.delivery.toFixed(1) +
        ' · 质 ' + plant.quality.toFixed(1) + ' · 现 ' + pct(plant.cash, plant.cashTarget) + '</small>');
    });
  }

  function factory() {
    var panel = document.querySelector('[data-brain-panel="factory"]');
    if (!panel) return;
    var profiles = D.manufacturing && D.manufacturing.profiles;
    if (!profiles) return;
    var ids = Object.keys(profiles);
    var plans = ids.map(function (id) { return profiles[id]; });
    var staffPlan = sum(plans, function (item) { return item.staffPlan; });
    var staffActual = sum(plans, function (item) { return item.staffActual; });
    var kitReady = sum(plans, function (item) { return item.kitReady; });
    var kitTotal = sum(plans, function (item) { return item.kitTotal; });
    var inspectionDone = sum(plans, function (item) { return item.inspectionDone; });
    var inspectionTotal = sum(plans, function (item) { return item.inspectionTotal; });
    var transfers = D.manufacturing.transfers || [];
    var orders = D.orders || [];
    var orderAmount = sum(orders, function (item) { return item.amount; });
    var maxLoad = D.factories.reduce(function (peak, plant) {
      return plant.load > peak.load ? plant : peak;
    }, D.factories[0]);

    var items = [
      chip("当班出勤", staffActual + "/" + staffPlan, "人", pct(staffActual, staffPlan) + "% 到岗", staffActual < staffPlan ? "warn" : "good"),
      chip("物料齐套", kitReady + "/" + kitTotal, "项", pct(kitReady, kitTotal) + "% 齐套", kitReady < kitTotal ? "warn" : "good"),
      chip("安全巡检", inspectionDone + "/" + inspectionTotal, "项", pct(inspectionDone, inspectionTotal) + "% 完成", inspectionDone < inspectionTotal ? "warn" : "good"),
      chip("跨厂交接", transfers.length, "条", "均待承诺 / 接收确认", "warn"),
      chip("重点订单", orders.length, "笔", nf(orderAmount) + " 万元 · 进度按单列", ""),
      chip("负荷峰值", maxLoad.load, "%", maxLoad.name + " · 关注瓶颈工序", maxLoad.load >= 90 ? "warn" : "")
    ];
    mount(panel, panel.querySelector(".fc-metrics"), "factory-strip", strip(items));
  }

  function equipment() {
    var panel = document.querySelector('[data-brain-panel="equipment"]');
    if (!panel) return;
    var source = D.equipmentDesk;
    if (!source || !Array.isArray(source.machines)) return;
    var machines = source.machines;
    var byStatus = {};
    machines.forEach(function (machine) {
      byStatus[machine.status] = (byStatus[machine.status] || 0) + 1;
    });
    var hours = sum(machines, function (machine) { return machine.hours; });
    var planned = sum(machines, function (machine) { return machine.plannedHours; });
    var output = sum(machines, function (machine) { return machine.output; });
    var pendingMaint = (source.maintenance || []).filter(function (item) { return item.state === "计划待复核"; }).length;
    var faults = (byStatus["故障检查"] || 0) + (byStatus["缺料待机"] || 0);

    var items = [
      chip("展示设备", machines.length, "台", "四厂各 6 台", ""),
      chip("运行 / 可调配", (byStatus["运行"] || 0) + " / " + (byStatus["可调配"] || 0), "台", "运行 " + (byStatus["运行"] || 0) + " 台", "good"),
      chip("保养 / 待命", (byStatus["保养中"] || 0) + " / " + (byStatus["待命"] || 0), "台", "换型 " + (byStatus["换型"] || 0) + " 台", ""),
      chip("异常设备", faults, "台", "故障 " + (byStatus["故障检查"] || 0) + " · 缺料 " + (byStatus["缺料待机"] || 0), "bad"),
      chip("当日机时", hours.toFixed(1), "h", "计划 " + planned + "h · 利用率 " + pct(hours, planned) + "%", "warn"),
      chip("当日产出", nf(output), "件", "检修待复核 " + pendingMaint + " 项", "")
    ];
    mount(panel, panel.querySelector(".ed-metrics"), "equipment-strip", strip(items));
  }

  function agents() {
    var panel = document.querySelector('[data-brain-panel="agents"]');
    if (!panel) return;
    var source = D.agentDesk;
    if (!source) return;
    var resources = Array.isArray(source.resources) ? source.resources : [];
    var tokens = sum(resources, function (item) { return item.tokens; });
    var busiest = resources.reduce(function (peak, item) {
      var value = item.load.reduce(function (a, b) { return a + b; }, 0) / item.load.length;
      return value > peak.value ? { id: item.id, value: value } : peak;
    }, { id: "", value: 0 });
    var agentName = function (id) {
      var agent = (source.agents || []).filter(function (item) { return item.id === id; })[0];
      return agent ? agent.name : id;
    };
    var pending = (source.reviews || []).filter(function (item) { return item.state === "待人工审核"; }).length;
    var history = source.history || [];
    var closed = history.filter(function (item) { return item.category === "closed"; }).length;

    var items = [
      chip("最高负载", busiest.value.toFixed(1), "%", agentName(busiest.id), busiest.value > 45 ? "warn" : ""),
      chip("累计 tokens", nf(tokens), "", "采样消耗量，非绩效", ""),
      chip("待人工审核", pending, "项", "批准前不改派", pending ? "bad" : "good"),
      chip("消息记录", history.length, "条", "闭环 " + closed + " 条", ""),
      chip("接入系统", (source.systems || []).length, "类", "设备采集 / ERP / MES / QMS", "")
    ];
    mount(panel, panel.querySelector(".ad-status-strip"), "agents-strip", strip(items));

    var loads = resources.map(function (item) {
      var value = item.load.reduce(function (a, b) { return a + b; }, 0) / item.load.length;
      return '<div class="af26-load"><span>' + agentName(item.id) + '</span>' +
        '<i style="--v:' + value.toFixed(1) + '%"></i><b>' + value.toFixed(1) + '</b></div>';
    }).join("");
    mount(panel, panel.querySelector('[data-af26="agents-strip"]'), "agents-loads",
      '<div class="af26-loads">' + loads + '</div>');
  }

  function run(view) {
    try {
      if (view === "overview") overview();
      if (view === "factory") factory();
      if (view === "equipment") equipment();
      if (view === "agents") agents();
    } catch (cause) {
      // 单页增强失败不影响原页面。
      if (window.console && console.warn) console.warn("[brain-2026] enhance failed", view, cause);
    }
  }

  window.addEventListener("hangyu-executive-render", function () { run("overview"); });
  window.addEventListener("hangyu-factory-render", function () { run("factory"); });
  window.addEventListener("hangyu-equipment-render", function () { run("equipment"); });
  window.addEventListener("hangyu-agents-render", function () { run("agents"); });

  function all() {
    run("overview");
    run("factory");
    run("equipment");
    run("agents");
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", all);
  } else {
    all();
  }
})();
