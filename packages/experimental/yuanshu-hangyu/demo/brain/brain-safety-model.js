/** 安全与环保视图模型：整理演示监控指标，不依赖 React、网络或宿主 API。 */
(function () {
  "use strict";

  /** 按小数位四舍五入模拟读数。 */
  function round(value, decimals) {
    var factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  /** 解析区间型阈值（例如 pH 6.0–9.0）。 */
  function parseRange(limit) {
    var match = /(\d+(?:\.\d+)?)\s*[–\-~]\s*(\d+(?:\.\d+)?)/.exec(String(limit));
    return match ? [Number(match[1]), Number(match[2])] : null;
  }

  /** 按演示阈值判定点位状态。 */
  function limitState(value, limit) {
    var range = typeof limit === "string" ? parseRange(limit) : null;
    if (range) {
      var margin = (range[1] - range[0]) * 0.1;
      if (value < range[0] || value > range[1]) return "异常";
      if (value < range[0] + margin || value > range[1] - margin) return "关注";
      return "正常";
    }
    var max = Number(limit);
    if (!Number.isFinite(max) || max <= 0) return "正常";
    if (value > max) return "异常";
    if (value >= max * 0.9) return "关注";
    return "正常";
  }

  /** 计算数值占演示上限的百分比。 */
  function progressOf(value, limit) {
    var max = Number(limit);
    return Number.isFinite(value) && Number.isFinite(max) && max > 0
      ? Math.min(100, Math.round(value / max * 100))
      : null;
  }

  /** 当前时间按 HH:mm:ss 展示。 */
  function formatClock(date) {
    function pad(value) { return String(value).padStart(2, "0"); }
    return pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
  }

  /** 安全指数状态。 */
  function safetyState(value) {
    if (value >= 90) return "良好";
    if (value >= 84) return "平稳";
    return "关注";
  }

  /** 计算演示看板统计和趋势，不将样例读数表示为现场实时数据。 */
  function createViewModel(data) {
    var pending = data.alarms.filter(function (item) { return item.state !== "已处置"; });
    var major = data.alarms.filter(function (item) { return item.level === "较大"; }).length;
    var alertPoints = data.environment.filter(function (item) { return item.state !== "正常"; });
    var hazardsClosed = data.hazards.filter(function (item) { return item.state === "已闭环"; }).length;
    var hazardsOverdue = data.hazards.filter(function (item) { return item.state === "已超期"; }).length;
    var hazardRate = Math.round(hazardsClosed / data.hazards.length * 100) + "%";
    var missedRoutes = data.patrol.routes.filter(function (item) { return item.state === "漏检"; });
    var liveSource = data.liveSafety || {
      name: "厂区安全指数", unit: "分", trend: [88, 90, 92], sim: { min: 80, max: 97, step: 2, decimals: 0 },
    };
    var liveValue = Number(liveSource.trend[liveSource.trend.length - 1]);
    return {
      safeDays: data.safeDays,
      cameras: data.cameras,
      alarms: data.alarms,
      alarmTrend: data.alarmTrend,
      hazards: data.hazards,
      hazardsOverdue: hazardsOverdue,
      patrol: Object.assign({}, data.patrol, { missed: missedRoutes }),
      energy: data.energy,
      waste: data.waste,
      dischargeRate: data.dischargeRate,
      environment: data.environment.map(function (item) {
        var value = Number(item.value), limit = Number(item.limit);
        var progress = Number.isFinite(value) && Number.isFinite(limit) && limit > 0
          ? Math.min(100, Math.round(value / limit * 100))
          : null;
        return Object.assign({}, item, { trend: item.trend.slice(), thresholdProgress: progress });
      }),
      liveSafety: {
        name: liveSource.name,
        unit: liveSource.unit,
        trend: liveSource.trend.slice(),
        sim: Object.assign({}, liveSource.sim),
        value: liveValue,
        state: safetyState(liveValue),
      },
      onlineCameraCount: data.cameras.filter(function (item) { return item.state === "在线" && item.video; }).length,
      maintenanceCameraCount: data.cameras.filter(function (item) { return item.state !== "在线"; }).length,
      pendingAlarmCount: pending.length,
      summary: [
        { name: "连续安全生产", value: data.safeDays + " 天", statusText: "样例累计" },
        { name: "今日安全报警", value: String(data.alarms.length), statusText: "待处置 " + pending.length + " 项" },
        { name: "隐患整改率", value: hazardRate, statusText: "本月 " + data.hazards.length + " 项 · 超期 " + hazardsOverdue + " 项" },
        { name: "巡检完成", value: data.patrol.done + " / " + data.patrol.planned, statusText: "漏检 " + missedRoutes.length + " 项" }
      ],
      safetyMetrics: [
        { label: "今日报警", value: String(data.alarms.length), statusText: "模拟统计" },
        { label: "待处置", value: String(pending.length), statusText: "含待确认与处理中" },
        { label: "较大等级", value: String(major), statusText: "模拟统计" }
      ],
      environmentMetrics: [
        { key: "discharge", label: "排放达标率", value: data.dischargeRate, statusText: "本月模拟口径" },
        { key: "points", label: "监测点位", value: String(data.environment.length), statusText: "模拟点位" },
        { key: "alerts", label: "异常 / 关注", value: String(alertPoints.length), statusText: "需巡查" },
        { key: "waste", label: "危废库存", value: data.waste.stock, statusText: "演示读数" }
      ],
      alarmKinds: Array.from(new Set(data.alarms.map(function (item) { return item.type; }))).map(function (type) {
        return { name: type, count: data.alarms.filter(function (item) { return item.type === type; }).length };
      })
    };
  }

  /** 推进一次模拟实时采样：环境点位与安全指数按随机游走更新，并重算状态、阈值和趋势。 */
  function step(viewModel, random) {
    var nextRandom = typeof random === "function" ? random : Math.random;
    var clock = formatClock(new Date());
    viewModel.environment.forEach(function (item) {
      var sim = item.sim || { min: Number(item.value) * 0.7, max: Number(item.value) * 1.3, step: 1, decimals: 0 };
      var current = Number(item.value);
      var anchor = item.trend.reduce(function (total, value) { return total + Number(value); }, 0) / item.trend.length;
      var next = current + (anchor - current) * 0.18 + (nextRandom() - 0.5) * sim.step * 2;
      next = round(Math.max(sim.min, Math.min(sim.max, next)), sim.decimals);
      item.value = next;
      item.trend = item.trend.slice(1).concat(next);
      item.time = clock;
      item.state = limitState(next, item.limit);
      item.thresholdProgress = progressOf(next, item.limit);
    });
    var live = viewModel.liveSafety;
    if (live) {
      var sim = live.sim || { min: 80, max: 97, step: 2, decimals: 0 };
      var current = Number(live.value);
      var anchor = live.trend.reduce(function (total, value) { return total + Number(value); }, 0) / live.trend.length;
      var next = round(Math.max(sim.min, Math.min(sim.max,
        current + (anchor - current) * 0.2 + (nextRandom() - 0.5) * sim.step * 2)), sim.decimals);
      live.value = next;
      live.trend = live.trend.slice(1).concat(next);
      live.state = safetyState(next);
    }
    var alerts = viewModel.environment.filter(function (item) { return item.state !== "正常"; }).length;
    viewModel.environmentMetrics.forEach(function (item) {
      if (item.key === "alerts") item.value = String(alerts);
    });
    return viewModel;
  }

  window.HangyuSafetyModel = { createViewModel: createViewModel, step: step };
})();
