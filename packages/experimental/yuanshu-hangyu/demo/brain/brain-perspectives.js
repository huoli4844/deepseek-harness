/** 设备、智能体和人员仿真视角；只消费显式样例，不请求后台或执行实际操作。 */
(function () {
  "use strict";
  var demo = window.HangyuBrainDemo;
  var factory = window.HangyuBrainFactory;
  if (!demo || !factory) return;
  var metric = factory.metric;

  /** 为每个视角生成一致的数据口径与指标层级。 */
  function shell(title, subtitle, metrics, content) {
    return '<div class="demo-screen-head"><div><span class="demo-eyebrow">元枢航宇 / 全域协同</span><h1>' + title + '<small>' + subtitle + '</small></h1></div>' +
      '<div class="demo-clock"><span class="demo-mode"></span><span>制造协同场景</span></div></div><div class="demo-summary">' + metrics + '</div>' +
      '<div class="demo-perspective-content">' + content + '</div><div class="demo-source-note">人员、设备与任务协同</div>';
  }

  /** 把样例事件变为可读的责任、状态和业务影响。 */
  function eventRows(events) {
    return events.map(function (event) {
      return '<div class="demo-list-row"><b>' + event.plant + ' / ' + event.type + '</b><small>' + event.state + '</small><p>' + event.text + '</p><span>责任：' + event.owner + '</span><small> ' + event.time + '</small></div>';
    }).join("");
  }

  var equipment = document.querySelector('[data-brain-panel="equipment"]');
  var cells = Array.from({ length: 42 }, function (_, index) {
    var state = index === 16 ? "异常" : index === 27 || index === 31 ? "保养" : index > 38 ? "待机" : "运行";
    var style = state === "异常" ? " is-fault" : state === "保养" ? " is-warn" : "";
    return '<div class="machine-cell' + style + '">MC-' + String(index + 1).padStart(3, "0") + '<small>' + state + '</small></div>';
  }).join("");
  equipment.innerHTML = shell("设备资源实态", "从运行单元到保障闭环",
    metric("设备总量", 128, "台", "覆盖 5 个制造基地") + metric("运行设备", 104, "台", "运行率 81.3%") + metric("待机可调配", 14, "台", "跨厂资源池") + metric("保养中", 8, "台", "按计划维护") + metric("异常设备", 2, "台", "合肥 / 西安各 1 台"),
    '<section class="demo-section"><h2>合肥设备单元 <span>42 台全量设备 / 运行状态</span></h2><div class="perspective-machine-grid">' + cells + '</div>' +
    '<div class="demo-callout"><i></i><div><b>MC-017 / 五轴加工中心</b><p>主轴温升偏高，当前工单完成后进入检查窗口。替代设备 MC-012 已纳入可用资源池。</p></div></div></section>' +
    '<section class="demo-section"><h2>设备保障任务 <span>状态与责任闭环</span></h2>' + eventRows([demo.events[0], { plant: "西安", type: "检修", state: "待确认", text: "试制单元传感器信号漂移，已发起校准检查。", owner: "试制设备组", time: "14:28:16" },
      { plant: "六安", type: "保养", state: "已安排", text: "热处理炉定期维护窗口已避开急单关键工序。", owner: "设备保障组", time: "14:26:40" }]) + '</section>');

  var agents = document.querySelector('[data-brain-panel="agents"]');
  var done = demo.agents.reduce(function (sum, agent) { return sum + agent.done; }, 0);
  var queued = demo.agents.reduce(function (sum, agent) { return sum + agent.queued; }, 0);
  agents.innerHTML = shell("智能体实态", "任务、负载与协同结果",
    metric("协同智能体", demo.agents.length, "个", "制造全链路能力编组") + metric("今日完成", done, "项", "任务累计") + metric("待处理任务", queued, "项", "按优先级执行") + metric("高负载节点", 1, "个", "排产智能体 87%") + metric("人工复核", 3, "项", "关键决策等待确认"),
    '<section class="demo-section"><h2>能力编组与执行队列 <span>当前任务 / 已完成 / 队列</span></h2><div class="agent-demo-grid">' + demo.agents.map(function (agent) {
      return '<article class="agent-demo-card"><h3>' + agent.name + '<span>' + agent.state + '</span></h3><p>' + agent.task + '</p><div><span><b>' + agent.done + '</b>完成</span><span><b>' + agent.queued + '</b>队列</span><span><b>' + agent.load + '%</b>负载</span></div></article>';
    }).join("") + '</div></section><section class="demo-section"><h2>跨智能体协同链 <span>执行记录</span></h2>' + eventRows([demo.events[1], demo.events[3], demo.events[2]]) +
    '<div class="demo-callout"><i></i><div><b>人工复核窗口</b><p>急单优先级调整、跨厂设备改派、交付窗口变更需由责任人确认。本视图仅展示状态。</p></div></div></section>');

  var people = document.querySelector('[data-brain-panel="people"]');
  people.innerHTML = shell("全员动态", "岗位、班组与协作事件",
    metric("本班应到", 426, "人", "制造 / 质量 / 保障岗位") + metric("当前在岗", 398, "人", "到岗率 93.4%") + metric("可支援人员", 28, "人", "依岗位技能匹配") + metric("跨岗协同", 12, "项", "本班协作任务") + metric("待确认事项", 3, "项", "班组长处理窗口"),
    '<section class="demo-section"><h2>基地班组在岗 <span>每个光点表示岗位活跃示意</span></h2>' + demo.factories.map(function (plant) {
      var dots = Array.from({ length: 28 }, function (_, index) { return '<i class="' + (index < Math.round(plant.present / plant.people * 28) ? "" : "is-away") + '"></i>'; }).join("");
      return '<div class="person-team"><span>' + plant.name + '</span><div>' + dots + '</div><b>' + plant.present + '<small> / ' + plant.people + '</small></b></div>';
    }).join("") + '<div class="demo-callout"><i></i><div><b>合肥总装支援</b><p>已匹配两名具备装配资质的可支援人员，班组长已确认本班岗位调整。</p></div></div></section>' +
    '<section class="demo-section"><h2>全员协作动态 <span>岗位协作 / 任务流转</span></h2>' + eventRows([demo.events[4], demo.events[2], demo.events[3]]) + '</section>');
})();
