/** 智能工厂仿真展示与点位选择；消费独立样例，不请求后台、不执行业务写入。 */
(function () {
  "use strict";
  var demo = window.HangyuBrainDemo;
  var panel = document.querySelector('[data-brain-panel="factory"]');
  if (!demo || !panel) return;
  var map = panel.querySelector(".factory-map-stage");
  var selected = demo.factories[0];
  var eventCursor = 0;
  var paused = false;

  /** 生成明确带单位的概览指标。 */
  function metric(label, value, unit, note) {
    return '<div class="demo-metric"><span>' + label + '</span><div><b>' + value + '</b><small>' + unit + '</small></div><em>' + note + '</em></div>';
  }

  /** 生成可辨识屋顶、立面和窗带的等距厂房。 */
  function building(x, y, width, depth, height, name, amber) {
    var ink = amber ? "campus-amber" : "campus-cyan";
    var top = y - height;
    return '<g class="' + ink + '"><path class="building-left" d="M' + x + ' ' + y + 'l' + width + ' ' + width / 2 + 'v-' + height + 'l-' + width + ' -' + width / 2 + 'Z"/>' +
      '<path class="building-right" d="M' + (x + width) + ' ' + (y + width / 2) + 'l' + depth + ' -' + depth / 2 + 'v-' + height + 'l-' + depth + ' ' + depth / 2 + 'Z"/>' +
      '<path class="building-roof" d="M' + x + ' ' + top + 'l' + depth + ' -' + depth / 2 + ' ' + width + ' ' + width / 2 + ' -' + depth + ' ' + depth / 2 + 'Z"/>' +
      '<path class="building-window" d="M' + (x + 5) + ' ' + (top + 10) + 'l' + (width - 10) + ' ' + (width - 10) / 2 + 'm10 0 ' + (depth - 10) + ' -' + (depth - 10) / 2 + '"/>' +
      '<text x="' + (x + width / 2) + '" y="' + (y + width / 2 + 15) + '">' + name + '</text></g>';
  }

  /** 生成独立 SVG 厂区模型，用于基地详情。 */
  function campus() {
    return '<svg class="campus-model" viewBox="0 0 420 220" role="img" aria-label="工厂立体厂区示意模型">' +
      '<path class="campus-ground" d="M20 114 205 22 400 120 216 212Z"/><path class="campus-road" d="M60 130 236 42M150 178 326 90M103 73 292 168"/>' +
      building(72, 100, 59, 48, 28, "加工车间", false) + building(181, 68, 52, 39, 38, "总装中心", false) +
      building(164, 147, 60, 48, 25, "检测中心", true) + building(273, 114, 44, 36, 32, "智能仓储", false) +
      '<circle class="campus-particle" r="3"><animateMotion dur="5s" repeatCount="indefinite" path="M60 130 236 42"/></circle>' +
      '<circle class="campus-particle" r="3"><animateMotion dur="7s" repeatCount="indefinite" path="M103 73 292 168"/></circle></svg>';
  }

  panel.innerHTML = '<div class="demo-screen-head"><div><span class="demo-eyebrow">元枢航宇 / 制造空间</span><h1>智能工厂 <small>全国制造协同网络</small></h1></div>' +
    '<div class="demo-clock"><span class="demo-mode"></span><b id="factory-clock"></b><span>北京时间</span></div></div>' +
    '<div class="demo-summary">' + metric("协同基地", "5", "座", "合肥 / 六安 / 西安 / 成都 / 深圳") + metric("今日产出", "2,800", "件", "计划 3,190 件 · 完成 87.8%") +
    metric("设备运行", "104", "/ 128 台", "运行率 81.3% · 2 台异常") + metric("当班在岗", "398", "/ 426 人", "到岗率 93.4%") + metric("在制订单", "39", "单", "4 单重点跟踪 · 1 单紧急") + '</div>' +
    '<aside class="demo-left-rail"><section class="demo-section"><h2>制造基地负载 <span>点击联动</span></h2><div id="plant-load-list"></div></section>' +
    '<section class="demo-section"><h2>全域资源状态 <span>设备 / 人员 / 能源</span></h2><div class="resource-state-strip"><span>运行 <b>104</b></span><span>待机 <b>14</b></span><span>保养 <b>8</b></span><span>异常 <b>2</b></span></div>' +
    '<div class="resource-capacity"><div><span>人员协同</span><b>28 人</b><em>可调配支援</em></div><div><span>今日能耗</span><b>3,770</b><em>kWh · 累计</em></div></div>' +
    '<div class="demo-callout"><i></i><div><b>六安热处理窗口接近饱和</b><p>排产智能体已调整急单顺序，建议关注后续班次。</p></div></div></section></aside>' +
    '<div class="demo-map-caption"><span><i></i>全国制造网络</span><b>皖中 / 皖西双核协同</b><small>悬停查看 · 点击锁定基地</small></div>' +
    '<div class="factory-map-host"></div>' +
    '<aside class="demo-right-rail"><section class="demo-section factory-detail"><div class="factory-detail-head"><div><span id="factory-zone"></span><h2 id="factory-name"></h2></div><b id="factory-state" class="demo-status"></b></div>' + campus() +
    '<p id="factory-role" class="factory-role"></p><div class="factory-detail-grid" id="factory-detail-grid"></div>' +
    '<h3>产线执行实态 <span>负载</span></h3><div id="factory-lines"></div><div class="demo-callout"><i></i><div><b>当前关注</b><p id="factory-focus"></p></div></div></section></aside>' +
    '<div class="demo-log"><div class="demo-log-title"><i></i><b>协同事件流</b><button id="demo-pause" type="button">暂停</button></div><div id="demo-event"></div></div>' +
    '<section class="demo-order-dock"><header><h2>重点订单穿透 <span>从制造进度到交付窗口</span></h2><span>点击订单查看执行链</span></header><div id="demo-orders"></div></section>' +
    '<div class="demo-source-note">制造资源与运行状态</div>';
  panel.querySelector(".factory-map-host").appendChild(map);
  map.querySelectorAll(".factory-node, .map-depth-label, .map-axis").forEach(function (node) { node.remove(); });
  var routes = document.createElement("div");
  routes.className = "demo-map-routes";
  routes.innerHTML = '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M49 64Q62 33 73 59M55 49Q65 40 73 59M73 81Q91 68 73 59M66 56Q70 43 73 59"/></svg>' +
    '<span class="map-route-label">跨厂配套 / 成都 → 合肥</span>';
  map.appendChild(routes);
  demo.factories.forEach(function (factory) {
    var node = document.createElement("button");
    node.type = "button";
    node.className = "factory-node node-" + factory.id;
    node.setAttribute("data-factory", factory.id);
    node.setAttribute("aria-label", factory.name + "，查看运行实态");
    node.style.left = factory.position[0] + "%";
    node.style.top = factory.position[1] + "%";
    node.innerHTML = '<i class="map-building"><u></u><u></u><u></u></i><span>' + factory.name + '<small>' + factory.load + '% 负载</small></span>';
    map.appendChild(node);
  });
  panel.querySelector("#plant-load-list").innerHTML = demo.factories.map(function (factory) {
    return '<button type="button" class="plant-load-row" data-select-factory="' + factory.id + '"><span><b>' + factory.name + '</b><em>' + factory.role + '</em></span>' +
      '<div class="plant-load-meter"><i style="--load:' + factory.load + '%"></i></div><strong>' + factory.load + '<small>%</small></strong></button>';
  }).join("");

  /** 选择基地，同时更新模型详情、产线和地图高亮。 */
  function selectFactory(key) {
    var factory = demo.factories.find(function (item) { return item.id === key; });
    if (!factory) return;
    selected = factory;
    panel.querySelector("#factory-zone").textContent = factory.zone;
    panel.querySelector("#factory-name").textContent = factory.name;
    panel.querySelector("#factory-role").textContent = factory.role;
    panel.querySelector("#factory-state").textContent = factory.status;
    panel.querySelector("#factory-focus").textContent = factory.focus;
    panel.querySelector("#factory-detail-grid").innerHTML = metric("今日产出", factory.output, "件", "计划 " + factory.target + " 件") +
      metric("设备运行", factory.running, "/ " + factory.equipment, "异常 " + factory.fault + " 台") + metric("当班人员", factory.present, "人", "应到 " + factory.people + " 人") +
      metric("在制订单", factory.orders, "单", "良品率 " + factory.quality + "%");
    panel.querySelector("#factory-lines").innerHTML = factory.lines.map(function (line) {
      return '<div class="factory-line"><span>' + line[0] + '</span><div><i style="--load:' + line[1] + '%"></i></div><b>' + line[1] + '%</b><em>' + line[2] + '</em></div>';
    }).join("");
    panel.querySelectorAll("[data-select-factory], [data-factory]").forEach(function (node) {
      var active = (node.getAttribute("data-select-factory") || node.getAttribute("data-factory")) === key;
      node.classList.toggle("is-selected", active);
      node.setAttribute("aria-pressed", String(active));
    });
    window.dispatchEvent(new CustomEvent("hangyu-brain-factory-select", { detail: { id: factory.id } }));
  }

  /** 订单选择时显示工艺执行链，保留其他订单可见。 */
  function selectOrder(code) {
    var order = demo.orders.find(function (item) { return item.code === code; });
    if (!order) return;
    panel.querySelectorAll(".demo-order").forEach(function (node) { node.classList.toggle("is-selected", node.getAttribute("data-order") === code); });
    var old = panel.querySelector(".order-process-popover");
    if (old) old.remove();
    var detail = document.createElement("div");
    detail.className = "order-process-popover";
    detail.innerHTML = '<button type="button" aria-label="关闭订单执行链">×</button><h3>' + order.code + ' / ' + order.name + '</h3><p>工厂：' + order.plant + '　数量：' + order.quantity + ' 件　交付：' + order.due + '</p>' +
      '<div><span>工艺核定 ✓</span><i></i><span>物料齐套 ✓</span><i></i><b>' + order.stage + ' ' + order.progress + '%</b><i></i><span>交付复核</span></div><small>工单执行链</small>';
    detail.querySelector("button").addEventListener("click", function () { detail.remove(); });
    panel.appendChild(detail);
  }

  panel.querySelector("#demo-orders").innerHTML = demo.orders.map(function (order) {
    return '<button type="button" class="demo-order" data-order="' + order.code + '"><div><b>' + order.code + '</b><em class="order-level-' + order.level + '">' + order.level + '</em></div>' +
      '<h3>' + order.name + '<span>' + order.quantity + ' 件</span></h3><div class="order-progress"><i style="--load:' + order.progress + '%"></i></div>' +
      '<p><span>' + order.plant + ' / ' + order.stage + '</span><b>' + order.progress + '%</b></p><small>交付窗口 ' + order.due + '</small></button>';
  }).join("");
  panel.querySelectorAll("[data-select-factory]").forEach(function (node) {
    node.addEventListener("click", function () { selectFactory(node.getAttribute("data-select-factory")); });
  });
  panel.querySelectorAll("[data-order]").forEach(function (node) {
    node.addEventListener("click", function () { selectOrder(node.getAttribute("data-order")); });
  });

  /** 演示事件沿固定场景轮播，避免随机伪造生产实况。 */
  function renderEvent() {
    var event = demo.events[eventCursor % demo.events.length];
    panel.querySelector("#demo-event").innerHTML = '<time> ' + event.time + '</time><em>' + event.type + '</em><b>' + event.plant + '</b><span>' + event.text + '</span><strong>' + event.state + '</strong>';
  }
  panel.querySelector("#demo-pause").addEventListener("click", function (event) {
    paused = !paused;
    panel.classList.toggle("demo-paused", paused);
    event.currentTarget.textContent = paused ? "继续" : "暂停";
  });
  window.setInterval(function () { if (!paused) { eventCursor++; renderEvent(); } }, 5500);
  window.HangyuBrainFactory = { select: selectFactory, selected: function () { return selected.id; }, metric: metric };
  selectFactory("hefei");
  renderEvent();
})();
