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
      return '<article class="safety-metric" data-safety-metric="' + escape(item.key || "") + '"><span>' + escape(item.label) + '</span><strong>' + escape(item.value) + '</strong><em>' + escape(item.statusText) + '</em></article>';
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
        '<div class="safety-control-grid"><article class="safety-panel safety-video"><div class="safety-panel-title"><div><h3>视频监控墙</h3><p>视频素材用于演示监控布局，不对应航宇现场摄像头</p></div><span class="safety-status">' + viewModel.onlineCameraCount + ' 路素材 · ' + viewModel.maintenanceCameraCount + ' 路维护</span></div><div class="safety-camera-grid">' + cameras + '</div><div data-safety-timeline></div><p class="safety-video-note">画面来源：Pexels 公共素材。所有通道编号、位置与状态为界面演示信息。</p></article>' +
        '<aside class="safety-panel safety-alarm-rail"><div class="safety-panel-title"><div><h3>告警队列</h3><p>本地样例事件 · 非现场报警</p></div><span class="safety-status is-alert">' + viewModel.pendingAlarmCount + ' 项待处置</span></div><div class="safety-alarm-metrics">' + alarmMetrics + '</div><div class="safety-alarm-levels"><span><i class="is-major"></i>较大 ' + majorCount + '</span><span><i></i>一般 ' + generalCount + '</span></div><ol class="safety-alarm-list">' + alarms + '</ol></aside></div>' +
      '</section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>管理闭环</span><h2>隐患整改与巡检</h2></div><p>整改与巡检记录为演示样例</p></header>' +
        '<div class="safety-manage-grid">' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>隐患整改闭环</h3><p>发现 → 整改 → 复查的全流程跟踪</p></div>' + (viewModel.hazardsOverdue > 0 ? '<span class="safety-status is-alert">' + viewModel.hazardsOverdue + ' 项超期</span>' : '<span class="safety-status">无超期</span>') + '</div><ul class="safety-hazard-list">' + hazards + '</ul></article>' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>今日巡检与人员</h3><p>在场与持证数据为演示口径</p></div><span class="safety-status">样例统计</span></div><div class="safety-patrol-grid">' + patrolPanel(viewModel.patrol) + '</div>' + missedPatrol(viewModel.patrol) + routeList(viewModel.patrol.routes) + '</article>' +
        '</div>' +
      '</section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>趋势</span><h2>报警趋势与实时安全态势</h2></div><p>每日报警条数为模拟统计 · 实时安全指数每 1.5 秒刷新</p></header>' +
        '<div class="safety-trend-row"><article class="safety-panel">' + alarmTrendChart(viewModel.alarmTrend) + '</article><article class="safety-panel safety-kind-list"><h4>报警类型分布</h4>' + kinds + '</article></div>' +
        '<article class="safety-panel safety-live-panel">' + liveSafetyChart(viewModel.liveSafety) + '</article>' +
      '</section>' +
      '</section>' +
      '<section class="safety-tab-panel" id="safety-pane-environment" role="tabpanel" aria-labelledby="safety-tab-environment" data-safety-pane="environment" hidden>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>环境监测</span><h2>环境点位与趋势</h2></div><p>设备读数为模拟数据 · 阈值仅用于演示</p></header><div class="safety-metrics" aria-label="环境监测统计">' + environmentMetrics + '</div>' +
        '<div class="safety-point-grid">' + points + '</div><div class="safety-trend-heading"><h3>监测趋势</h3><span>实时模拟采样 · 每 1.5 秒刷新</span></div><div class="safety-trends">' + trends + '</div></section>' +
      '<section class="safety-section"><header class="safety-section-head"><div><span>环保管理</span><h2>能耗与合规</h2></div><p>能耗与危废数据为演示口径</p></header>' +
        '<div class="safety-manage-grid">' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>今日能耗</h3><p>环比昨日为演示计算</p></div><span class="safety-status">样例统计</span></div><div class="safety-energy-list">' + energyPanel(viewModel.energy) + '</div></article>' +
        '<article class="safety-panel"><div class="safety-panel-title"><div><h3>危废与证照</h3><p>转移联单与证照状态为演示信息</p></div><span class="safety-status">' + escape(viewModel.waste.transferNote) + '</span></div><div class="safety-waste-grid">' + wastePanel(viewModel.waste) + '</div></article>' +
        '</div>' +
      '</section>' +
      '</section>' +
      '</div><aside class="safety-assistant-rail" aria-label="智能问答"><div class="safety-assistant-target" data-assistant-target></div></aside></div>';
  }

  /** 生成一个视频墙通道，维护通道显示清晰的无信号状态；点击后切换下方报警甘特图。 */
  function cameraCard(camera) {
    var online = camera.state === "在线";
    var screen = camera.video
      ? '<video autoplay muted loop playsinline preload="metadata" aria-label="' + escape(camera.name) + '演示素材"><source src="' + escape(camera.video) + '" type="video/mp4"></video>'
      : '<div class="safety-no-signal"><span>信号中断</span><strong>设备维护中</strong></div>';
    return '<button type="button" class="safety-camera ' + (online ? "" : "is-maintenance") + '" data-safety-camera="' + escape(camera.id) + '" aria-pressed="false" title="查看 ' + escape(camera.name) + ' 的监控报警时段"><div class="safety-camera-screen">' + screen + '<div class="safety-camera-top"><span>' + escape(camera.id) + ' · ' + escape(camera.location) + '</span><b>演示素材</b></div><div class="safety-camera-bottom"><strong>' + escape(camera.name) + '</strong><span class="safety-camera-state ' + (online ? "is-online" : "") + '"><i></i>' + escape(online ? "素材循环" : "维护中") + '</span></div></div></button>';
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
      : '<div class="safety-meter"><i data-safety-point-meter style="width:' + item.thresholdProgress + '%"></i></div><small>演示阈值 ' + escape(item.limit) + ' ' + escape(item.unit) + '</small>';
    return '<article class="safety-point-card ' + (alert ? "is-attention" : "") + '" data-safety-point="' + escape(item.point) + '"><header><span>' + escape(item.point) + '</span><b class="safety-pill ' + (alert ? "is-major" : "is-normal") + '" data-safety-point-state>' + escape(item.state) + '</b></header><span class="safety-point-name">' + escape(item.area) + '</span><strong class="safety-point-value" data-safety-point-value>' + escape(item.value) + '<small> ' + escape(item.unit) + '</small></strong>' + meter + '<footer><span>' + escape(item.metric) + '</span><time data-safety-point-time>' + escape(item.time) + '</time></footer></article>';
  }

  /** 计算 7 点曲线的折线坐标与末点位置。 */
  function trendGeometry(trend) {
    var min = Math.min.apply(null, trend), max = Math.max.apply(null, trend);
    var spread = max - min || 1;
    var points = trend.map(function (value, index) {
      return (18 + index * 42) + "," + (68 - (value - min) / spread * 42);
    }).join(" ");
    var lastX = 18 + (trend.length - 1) * 42;
    var lastY = 68 - (trend[trend.length - 1] - min) / spread * 42;
    return { points: points, lastX: lastX, lastY: lastY };
  }

  /** 计算实时安全指数曲线的坐标与填充区域。 */
  function liveGeometry(trend) {
    var min = Math.min.apply(null, trend), max = Math.max.apply(null, trend);
    var spread = max - min || 1;
    var start = 8, end = 552, top = 12, bottom = 76;
    var step = trend.length > 1 ? (end - start) / (trend.length - 1) : 0;
    var coords = trend.map(function (value, index) {
      return [(start + index * step), bottom - (value - min) / spread * (bottom - top)];
    });
    var points = coords.map(function (point) { return point[0].toFixed(1) + "," + point[1].toFixed(1); }).join(" ");
    var last = coords[coords.length - 1];
    return {
      points: points,
      area: points + " " + end.toFixed(1) + "," + bottom + " " + start + "," + bottom,
      lastX: last[0].toFixed(1),
      lastY: last[1].toFixed(1)
    };
  }

  /** 渲染实时安全态势曲线面板。 */
  function liveSafetyChart(live) {
    var geometry = liveGeometry(live.trend);
    return '<div class="safety-live-head"><div><h4>实时安全态势</h4><p>' + escape(live.name) + ' · 模拟实时数据每 1.5 秒刷新</p></div><strong class="safety-live-current" data-safety-live-value>' + escape(String(live.value)) + '<small> ' + escape(live.unit) + '</small></strong></div>' +
      '<svg class="safety-live-chart" viewBox="0 0 560 92" role="img" aria-label="' + escape(live.name) + '模拟实时曲线"><path class="safety-trend-grid" d="M0 12H560M0 44H560M0 76H560"/><polygon class="safety-live-area" data-safety-live-area points="' + geometry.area + '"/><polyline class="safety-live-line" data-safety-live-line points="' + geometry.points + '"/><circle class="safety-live-dot" data-safety-live-dot cx="' + geometry.lastX + '" cy="' + geometry.lastY + '" r="4"/></svg>' +
      '<footer class="safety-live-footer"><span>最近 ' + live.trend.length + ' 次实时采样</span><b data-safety-live-state>' + escape(live.state) + '</b></footer>';
  }

  /** 将最新一次模拟采样同步到环境点卡片、趋势曲线、安全指数曲线和汇总指标。 */
  function update(root, viewModel) {
    viewModel.environment.forEach(function (item) {
      var alert = item.state !== "正常";
      var card = root.querySelector('[data-safety-point="' + item.point + '"]');
      if (card) {
        card.classList.toggle("is-attention", alert);
        var value = card.querySelector('[data-safety-point-value]');
        if (value) value.innerHTML = escape(item.value) + '<small> ' + escape(item.unit) + '</small>';
        var state = card.querySelector('[data-safety-point-state]');
        if (state) {
          state.textContent = item.state;
          state.className = "safety-pill " + (alert ? "is-major" : "is-normal");
        }
        var meter = card.querySelector('[data-safety-point-meter]');
        if (meter && item.thresholdProgress !== null) meter.style.width = item.thresholdProgress + '%';
        var time = card.querySelector('[data-safety-point-time]');
        if (time) time.textContent = item.time;
      }
      var trend = root.querySelector('[data-safety-trend="' + item.point + '"]');
      if (trend) {
        var geometry = trendGeometry(item.trend);
        trend.classList.toggle("is-alert", alert);
        var trendValue = trend.querySelector('[data-safety-trend-value]');
        if (trendValue) trendValue.innerHTML = escape(item.value) + ' <small>' + escape(item.unit) + '</small>';
        var line = trend.querySelector('[data-safety-trend-line]');
        if (line) line.setAttribute("points", geometry.points);
        var dot = trend.querySelector('[data-safety-trend-dot]');
        if (dot) {
          dot.setAttribute("cx", String(geometry.lastX));
          dot.setAttribute("cy", String(geometry.lastY));
        }
        var trendState = trend.querySelector('[data-safety-trend-state]');
        if (trendState) trendState.textContent = item.state;
      }
    });
    var alerts = viewModel.environmentMetrics.filter(function (item) { return item.key === "alerts"; })[0];
    var alertsMetric = root.querySelector('[data-safety-metric="alerts"] strong');
    if (alerts && alertsMetric) alertsMetric.textContent = alerts.value;
    var live = viewModel.liveSafety;
    if (live) {
      var liveGeometryResult = liveGeometry(live.trend);
      var liveValue = root.querySelector('[data-safety-live-value]');
      if (liveValue) liveValue.innerHTML = escape(String(live.value)) + '<small> ' + escape(live.unit) + '</small>';
      var area = root.querySelector('[data-safety-live-area]');
      if (area) area.setAttribute("points", liveGeometryResult.area);
      var liveLine = root.querySelector('[data-safety-live-line]');
      if (liveLine) liveLine.setAttribute("points", liveGeometryResult.points);
      var liveDot = root.querySelector('[data-safety-live-dot]');
      if (liveDot) {
        liveDot.setAttribute("cx", liveGeometryResult.lastX);
        liveDot.setAttribute("cy", liveGeometryResult.lastY);
      }
      var liveState = root.querySelector('[data-safety-live-state]');
      if (liveState) liveState.textContent = live.state;
    }
  }

  /** 将当前采样绘制为内联 SVG 曲线，不加载图表或网络资源。 */
  function trendCard(item) {
    var geometry = trendGeometry(item.trend);
    return '<article class="safety-trend-card" data-safety-trend="' + escape(item.point) + '"><div><span>' + escape(item.area) + ' · ' + escape(item.metric) + '</span><strong data-safety-trend-value>' + escape(item.value) + ' <small>' + escape(item.unit) + '</small></strong></div><svg viewBox="0 0 270 86" role="img" aria-label="' + escape(item.metric) + '近时段模拟趋势"><path class="safety-trend-grid" d="M0 18H270M0 43H270M0 68H270"/><polyline data-safety-trend-line points="' + geometry.points + '"/><circle data-safety-trend-dot cx="' + geometry.lastX + '" cy="' + geometry.lastY + '" r="3.5"/></svg><footer><span>模拟实时采样</span><b data-safety-trend-state>' + escape(item.state) + '</b></footer></article>';
  }

  /** 甘特图展示时段：12:00—16:00。 */
  var TIMELINE_START = 12 * 60;
  var TIMELINE_END = 16 * 60;

  /** 解析 HH:mm 为分钟数。 */
  function parseMinutes(value) {
    var match = /^(\d{1,2}):(\d{2})/.exec(String(value));
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }

  /** 格式化分钟数为 HH:mm。 */
  function formatMinutes(value) {
    var hours = Math.floor(value / 60), minutes = value % 60;
    return String(hours).padStart(2, "0") + ":" + String(minutes).padStart(2, "0");
  }

  /** 计算甘特条上一段区间的百分比位置。 */
  function timelinePlacement(start, end) {
    var total = TIMELINE_END - TIMELINE_START;
    return { left: (start - TIMELINE_START) / total * 100, width: (end - start) / total * 100 };
  }

  /** 生成所选视频通道的监控报警时段甘特图。 */
  function cameraTimeline(viewModel, cameraId) {
    var camera = viewModel.cameras.filter(function (item) { return item.id === cameraId; })[0];
    if (!camera) return "";
    var events = viewModel.alarms.filter(function (alarm) { return alarm.camera === cameraId; }).map(function (alarm) {
      var time = parseMinutes(alarm.time);
      if (time === null || time < TIMELINE_START || time > TIMELINE_END) return null;
      var start = Math.max(TIMELINE_START, time - 10);
      var end = Math.min(TIMELINE_END, time + 10);
      if (end <= start) return null;
      return { start: start, end: end, level: alarm.level === "较大" ? "alarm" : "warn", alarm: alarm };
    }).filter(Boolean).sort(function (left, right) { return left.start - right.start; });
    var segments = [];
    var cursor = TIMELINE_START;
    events.forEach(function (event) {
      if (event.start > cursor) segments.push({ start: cursor, end: event.start, level: "normal", label: "无异常", range: formatMinutes(cursor) + "—" + formatMinutes(event.start) });
      var start = Math.max(event.start, cursor);
      var end = Math.max(start, event.end);
      segments.push({ start: start, end: end, level: event.level, label: event.alarm.type, range: formatMinutes(start) + "—" + formatMinutes(end), alarm: event.alarm });
      cursor = Math.max(cursor, end);
    });
    if (cursor < TIMELINE_END) segments.push({ start: cursor, end: TIMELINE_END, level: "normal", label: "无异常", range: formatMinutes(cursor) + "—" + formatMinutes(TIMELINE_END) });
    var bars = segments.map(function (segment) {
      var placement = timelinePlacement(segment.start, segment.end);
      var title = segment.range + " " + segment.label + (segment.alarm ? "（" + segment.alarm.level + " · " + segment.alarm.state + "）" : "");
      return '<span class="safety-timeline-segment is-' + segment.level + '" style="left:' + placement.left.toFixed(2) + '%;width:' + placement.width.toFixed(2) + '%" title="' + escape(title) + '">' + (segment.level === "normal" ? "" : '<em>' + escape(segment.label) + '</em>') + '</span>';
    }).join("");
    var ticks = [];
    for (var minute = TIMELINE_START; minute <= TIMELINE_END; minute += 60) ticks.push('<span>' + formatMinutes(minute) + '</span>');
    var eventChips = events.length === 0
      ? '<span class="safety-timeline-empty">该时段无监控报警记录</span>'
      : events.map(function (event) {
        return '<span class="safety-timeline-event is-' + event.level + '"><i></i>' + escape(formatMinutes(event.start) + "—" + formatMinutes(event.end) + " " + event.alarm.type + " · " + event.alarm.level + "（" + event.alarm.state + "）") + '</span>';
      }).join("");
    var status = events.length === 0 ? "无异常" : events.length + " 项异常";
    return '<section class="safety-camera-timeline" aria-label="' + escape(camera.name) + '监控报警时段甘特图">' +
      '<header class="safety-timeline-head"><div><h4>' + escape(camera.id) + ' · ' + escape(camera.name) + '</h4><p>今日 12:00—16:00 监控报警状态 · 点击上方视频素材切换通道</p></div>' +
      '<span class="safety-status ' + (events.length === 0 ? "" : "is-alert") + '">' + escape(status) + '</span></header>' +
      '<div class="safety-timeline-legend"><span><i class="is-normal"></i>无异常</span><span><i class="is-warn"></i>一般告警</span><span><i class="is-alarm"></i>较大告警</span></div>' +
      '<div class="safety-timeline-track" role="img" aria-label="' + escape(camera.name) + ' 12:00 至 16:00 监控报警时段">' + bars + '</div>' +
      '<div class="safety-timeline-axis">' + ticks.join("") + '</div>' +
      '<div class="safety-timeline-events">' + eventChips + '</div>' +
    '</section>';
  }

  /** 更新所选视频通道的甘特图容器。 */
  function renderCameraTimeline(root, viewModel, cameraId) {
    var mount = root.querySelector('[data-safety-timeline]');
    if (mount) mount.innerHTML = cameraTimeline(viewModel, cameraId);
  }

  window.HangyuSafetyView = { render: render, update: update, cameraTimeline: cameraTimeline, renderCameraTimeline: renderCameraTimeline };
})();
