/** 安全与环保纯展示层：将视图模型渲染为视频墙、监控信息和管理面板，不依赖网络或宿主 API。 */
(function () {
  "use strict";

  /** 转义演示数据中的文字，避免其进入 HTML 时被解释为标记。 */
  function escape(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  /** 渲染安全监控主视图。 */
  function render(viewModel) {
    var summary = viewModel.summary.map(function (item) {
      return '<article class="safety-summary-card"><span>' + escape(item.name) + '</span><strong>' + escape(item.value) + '</strong><em>' + escape(item.statusText) + '</em></article>';
    }).join("");
    var alarmMetrics = viewModel.safetyMetrics.map(function (item) {
      return '<article class="safety-alarm-metric"><span>' + escape(item.label) + '</span><strong>' + escape(item.value) + '</strong></article>';
    }).join("");
    var environmentMetrics = viewModel.environmentMetrics.map(function (item) {
      return '<article class="safety-metric"><span>' + escape(item.label) + '</span><strong>' + escape(item.value) + '</strong><em>' + escape(item.statusText) + '</em></article>';
    }).join("");
    var cameras = viewModel.cameras.map(cameraCard).join("");
    var alarms = viewModel.alarms.map(alarmRow).join("");
    var hazards = viewModel.hazards.map(hazardRow).join("");
    var kinds = viewModel.alarmKinds.map(function (item) {
      var width = Math.max(8, item.count / viewModel.alarms.length * 100);
      return '<div class="safety-kind"><span>' + escape(item.name) + '</span><i><b style="width:' + width + '%"></b></i><strong>' + escape(item.count) + '</strong></div>';
    }).join("");
    var points = viewModel.environment.map(environmentCard).join("");
    var trends = viewModel.environment.map(trendCard).join("");
    var majorCount = viewModel.alarms.filter(function (item) { return item.level === "较大"; }).length;
    var generalCount = viewModel.alarms.filter(function (item) { return item.level === "一般"; }).length;
    return '<div class="safety-dashboard"><div class="safety-main-column">' +
      '<div class="safety-tabs" role="tablist" aria-label="安全与环保监控视图">' +
        '<button type="button" role="tab" id="safety-tab-security" aria-selected="true" aria-controls="safety-pane-security" data-safety-tab="security">安全运行</button>' +
        '<button type="button" role="tab" id="safety-tab-environment" aria-selected="false" aria-controls="safety-pane-environment" data-safety-tab="environment">环境监测</button>' +
      '</div>' +
      '<section class="safety-tab-panel" id="safety-pane-security" role="tabpanel" aria-labelledby="safety-tab-security" data-safety-pane="security">' +
      '<section class="safety-summary" aria-label="安全运行概况">' + summary + '</section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>安全运行</span><h2>厂区视频与报警</h2></div><p>素材循环播放 · 告警为模拟记录</p></header>' +
        '<div class="safety-control-grid"><article class="safety-panel safety-video"><div class="safety-panel-title"><div><h3>视频监控墙</h3><p>视频素材用于演示监控布局，不对应航宇现场摄像头</p></div><span class="safety-status">' + viewModel.onlineCameraCount + ' 路素材 · ' + viewModel.maintenanceCameraCount + ' 路维护</span></div><div class="safety-camera-grid">' + cameras + '</div><p class="safety-video-note">画面来源：Pexels 公共素材。所有通道编号、位置与状态为界面演示信息。</p></article>' +
        '<aside class="safety-panel safety-alarm-rail"><div class="safety-panel-title"><div><h3>告警队列</h3><p>本地样例事件 · 非现场报警</p></div><span class="safety-status is-alert">' + viewModel.pendingAlarmCount + ' 项待处置</span></div><div class="safety-alarm-metrics">' + alarmMetrics + '</div><div class="safety-alarm-levels"><span><i class="is-major"></i>较大 ' + majorCount + '</span><span><i></i>一般 ' + generalCount + '</span></div><ol class="safety-alarm-list">' + alarms + '</ol></aside></div>' +
      '</section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>管理闭环</span><h2>隐患整改与巡检</h2></div><p>整改与巡检记录为演示样例</p></header>' +
        '<div class="safety-manage-grid">' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>隐患整改闭环</h3><p>发现 → 整改 → 复查的全流程跟踪</p></div>' + (viewModel.hazardsOverdue > 0 ? '<span class="safety-status is-alert">' + viewModel.hazardsOverdue + ' 项超期</span>' : '<span class="safety-status">无超期</span>') + '</div><ul class="safety-hazard-list">' + hazards + '</ul></article>' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>今日巡检与人员</h3><p>在场与持证数据为演示口径</p></div><span class="safety-status">样例统计</span></div><div class="safety-patrol-grid">' + patrolPanel(viewModel.patrol) + '</div>' + missedPatrol(viewModel.patrol) + routeList(viewModel.patrol.routes) + '</article>' +
        '</div>' +
      '</section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>趋势</span><h2>报警趋势与类型分布</h2></div><p>每日报警条数为模拟统计</p></header>' +
        '<div class="safety-trend-row"><article class="safety-panel">' + alarmTrendChart(viewModel.alarmTrend) + '</article><article class="safety-panel safety-kind-list"><h4>报警类型分布</h4>' + kinds + '</article></div>' +
      '</section>' +
      '</section>' +
      '<section class="safety-tab-panel" id="safety-pane-environment" role="tabpanel" aria-labelledby="safety-tab-environment" data-safety-pane="environment" hidden>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>环境监测</span><h2>环境点位与趋势</h2></div><p>设备读数为模拟数据 · 阈值仅用于演示</p></header><div class="safety-metrics" aria-label="环境监测统计">' + environmentMetrics + '</div>' +
        '<div class="safety-point-grid">' + points + '</div><div class="safety-trend-heading"><h3>监测趋势</h3><span>近 7 次模拟采样</span></div><div class="safety-trends">' + trends + '</div></section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>环保管理</span><h2>能耗与合规</h2></div><p>能耗与危废数据为演示口径</p></header>' +
        '<div class="safety-manage-grid">' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>今日能耗</h3><p>环比昨日为演示计算</p></div><span class="safety-status">样例统计</span></div><div class="safety-energy-list">' + energyPanel(viewModel.energy) + '</div></article>' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>危废与证照</h3><p>转移联单与证照状态为演示信息</p></div><span class="safety-status">' + escape(viewModel.waste.transferNote) + '</span></div><div class="safety-waste-grid">' + wastePanel(viewModel.waste) + '</div></article>' +
        '</div>' +
      '</section>' +
      '</section>' +
      '</div><aside class="safety-assistant-rail" aria-label="智能问答"><div class="safety-assistant-target" data-assistant-target></div></aside></div>';
  }

  /** 生成一个视频墙通道，维护通道显示清晰的无信号状态。 */
  function cameraCard(camera) {
    var online = camera.state === "在线";
    var screen = camera.video
      ? '<video autoplay muted loop playsinline preload="metadata" aria-label="' + escape(camera.name) + '演示素材"><source src="' + escape(camera.video) + '" type="video/mp4"></video>'
      : '<div class="safety-no-signal"><span>信号中断</span><strong>设备维护中</strong></div>';
    return '<article class="safety-camera ' + (online ? "" : "is-maintenance") + '"><div class="safety-camera-screen">' + screen + '<div class="safety-camera-top"><span>' + escape(camera.id) + ' · ' + escape(camera.location) + '</span><b>演示素材</b></div><div class="safety-camera-bottom"><strong>' + escape(camera.name) + '</strong><span class="safety-camera-state ' + (online ? "is-online" : "") + '"><i></i>' + escape(online ? "素材循环" : "维护中") + '</span></div></div></article>';
  }

  /** 渲染单条模拟安全事件。 */
  function alarmRow(item, index) {
    var levelClass = item.level === "较大" ? "is-major" : "";
    var stateClass = item.state === "已处置" ? "is-closed" : "";
    return '<li class="safety-alarm-item ' + levelClass + '"><span class="safety-alarm-index">' + String(index + 1).padStart(2, "0") + '</span><div class="safety-alarm-copy"><div><strong>' + escape(item.type) + '</strong><span class="safety-pill ' + levelClass + '">' + escape(item.level) + '</span></div><small>' + escape(item.area) + ' · ' + escape(item.camera) + '</small><footer><time>' + escape(item.time) + '</time><span class="safety-alarm-state ' + stateClass + '">' + escape(item.state) + '</span></footer></div></li>';
  }

  /** 渲染单条隐患整改记录，超期记录整行标红提醒。 */
  function hazardRow(item) {
    var stateClass = { "已超期": "is-overdue", "整改中": "is-open", "已闭环": "is-closed" }[item.state] || "";
    return '<li class="safety-hazard-item ' + (item.state === "已超期" ? "is-overdue" : "") + '"><div class="safety-hazard-copy"><div><strong>' + escape(item.desc) + '</strong><span class="safety-pill ' + (item.level === "较大" ? "is-major" : "") + '">' + escape(item.level) + '</span></div><small>' + escape(item.id) + ' · ' + escape(item.area) + ' · 责任人 ' + escape(item.owner) + '</small></div><footer><span>期限 ' + escape(item.due) + '</span><b class="safety-hazard-state ' + stateClass + '">' + escape(item.state) + '</b></footer></li>';
  }

  /** 渲染巡检与在场人员统计格。 */
  function patrolPanel(patrol) {
    var cells = [
      { label: "巡检完成", value: patrol.done + " / " + patrol.planned },
      { label: "今日在场", value: patrol.peopleOnSite + " 人" },
      { label: "外来承包商", value: patrol.contractors + " 人" },
      { label: "特种作业在岗", value: patrol.specialOpsOnDuty + " / " + patrol.specialOpsCertified + " 持证" }
    ];
    return cells.map(function (cell) {
      return '<div class="safety-patrol-cell"><span>' + escape(cell.label) + '</span><strong>' + escape(cell.value) + '</strong></div>';
    }).join("");
  }

  /** 渲染漏检巡检提示，无漏检时给出正常说明。 */
  function missedPatrol(patrol) {
    if (!patrol.missed.length) return '<p class="safety-video-note">今日巡检全部完成，无漏检记录。</p>';
    return '<p class="safety-video-note is-warn">漏检提示：' + patrol.missed.map(function (item) {
      return escape(item.name) + "（" + escape(item.time) + "）";
    }).join("、") + '，请安排补检。</p>';
  }

  /** 渲染巡检路线明细，逐条展示完成时间与状态。 */
  function routeList(routes) {
    return '<div class="safety-route-list"><h4>巡检路线明细</h4>' + routes.map(function (route) {
      var missed = route.state === "漏检";
      return '<div class="safety-route-row"><span>' + escape(route.name) + '</span><time>' + escape(route.time) + '</time><b class="' + (missed ? "is-missed" : "is-done") + '">' + escape(route.state) + '</b></div>';
    }).join("") + '</div>';
  }

  /** 将近 7 日报警条数绘制为内联 SVG 柱状图。 */
  function alarmTrendChart(trend) {
    var max = Math.max.apply(null, trend.map(function (item) { return item.count; })) || 1;
    var chartWidth = 560, chartHeight = 92, step = chartWidth / trend.length;
    var bars = trend.map(function (item, index) {
      var height = Math.round(item.count / max * 62);
      var x = Math.round(index * step + step * 0.18);
      var width = Math.round(step * 0.64);
      return '<rect x="' + x + '" y="' + (70 - height) + '" width="' + width + '" height="' + height + '" rx="3"><title>' + escape(item.day) + ' ' + escape(item.count) + ' 条</title></rect>' +
        '<text x="' + (x + width / 2) + '" y="84" text-anchor="middle">' + escape(item.day) + '</text>' +
        '<text x="' + (x + width / 2) + '" y="' + (66 - height) + '" text-anchor="middle" class="safety-bar-value">' + escape(item.count) + '</text>';
    }).join("");
    return '<svg class="safety-bar-chart" viewBox="0 0 620 96" role="img" aria-label="近 7 日安全报警条数模拟趋势"><line class="safety-bar-axis" x1="0" y1="70.5" x2="620" y2="70.5"/>' + bars + '</svg>';
  }

  /** 渲染今日能耗行，上升与下降分别着色。 */
  function energyPanel(energy) {
    return energy.map(function (item) {
      var direction = item.up ? "is-up" : "is-down";
      return '<div class="safety-energy-row"><span>' + escape(item.name) + '</span><strong>' + escape(item.value) + '<small> ' + escape(item.unit) + '</small></strong><b class="' + direction + '">' + escape(item.delta) + '</b></div>';
    }).join("");
  }

  /** 渲染危废库存与证照有效期，即将到期的证照标橙提醒。 */
  function wastePanel(waste) {
    var permits = waste.permits.map(function (permit) {
      var warn = permit.state === "即将到期";
      return '<div class="safety-permit-row"><span>' + escape(permit.name) + '</span><b class="' + (warn ? "is-warn" : "is-ok") + '">' + escape(permit.expire) + ' · ' + escape(permit.state) + '</b></div>';
    }).join("");
    return '<div class="safety-waste-cell"><span>危废暂存库存</span><strong>' + escape(waste.stock) + '</strong><small>' + escape(waste.transferNote) + '（' + escape(String(waste.transfers)) + ' 单）</small></div>' + permits;
  }

  /** 渲染单个模拟环境指标卡和其阈值占用比例。 */
  function environmentCard(item) {
    var alert = item.state !== "正常";
    var meter = item.thresholdProgress === null
      ? '<div class="safety-range-note">范围 ' + escape(item.limit) + ' ' + escape(item.unit) + '</div>'
      : '<div class="safety-meter"><i style="width:' + item.thresholdProgress + '%"></i></div><small>演示阈值 ' + escape(item.limit) + ' ' + escape(item.unit) + '</small>';
    return '<article class="safety-point-card ' + (alert ? "is-attention" : "") + '"><header><span>' + escape(item.point) + '</span><b class="safety-pill ' + (alert ? "is-major" : "is-normal") + '">' + escape(item.state) + '</b></header><span class="safety-point-name">' + escape(item.area) + '</span><strong class="safety-point-value">' + escape(item.value) + '<small> ' + escape(item.unit) + '</small></strong>' + meter + '<footer><span>' + escape(item.metric) + '</span><time>' + escape(item.time) + '</time></footer></article>';
  }

  /** 将近时段采样绘制为内联 SVG 曲线，不加载图表或网络资源。 */
  function trendCard(item) {
    var min = Math.min.apply(null, item.trend), max = Math.max.apply(null, item.trend);
    var spread = max - min || 1;
    var points = item.trend.map(function (value, index) {
      return (18 + index * 42) + "," + (68 - (value - min) / spread * 42);
    }).join(" ");
    var lastX = 18 + (item.trend.length - 1) * 42;
    var lastY = 68 - (item.trend[item.trend.length - 1] - min) / spread * 42;
    return '<article class="safety-trend-card"><div><span>' + escape(item.area) + ' · ' + escape(item.metric) + '</span><strong>' + escape(item.value) + ' <small>' + escape(item.unit) + '</small></strong></div><svg viewBox="0 0 270 86" role="img" aria-label="' + escape(item.metric) + '近时段模拟趋势"><path class="safety-trend-grid" d="M0 18H270M0 43H270M0 68H270"/><polyline points="' + points + '"/><circle cx="' + lastX + '" cy="' + lastY + '" r="3.5"/></svg><footer><span>模拟采样</span><b>' + escape(item.state) + '</b></footer></article>';
  }

  window.HangyuSafetyView = { render: render };
})();
