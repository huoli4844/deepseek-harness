/** 安全与环保视图模型：整理演示监控指标，不依赖 React、网络或宿主 API。 */
(function () {
  "use strict";

  /** 计算演示看板统计和趋势，不将样例读数表示为现场实时数据。 */
  function createViewModel(data) {
    var pending = data.alarms.filter(function (item) { return item.state !== "已处置"; });
    var major = data.alarms.filter(function (item) { return item.level === "较大"; }).length;
    var alertPoints = data.environment.filter(function (item) { return item.state !== "正常"; });
    var hazardsClosed = data.hazards.filter(function (item) { return item.state === "已闭环"; }).length;
    var hazardsOverdue = data.hazards.filter(function (item) { return item.state === "已超期"; }).length;
    var hazardRate = Math.round(hazardsClosed / data.hazards.length * 100) + "%";
    var missedRoutes = data.patrol.routes.filter(function (item) { return item.state === "漏检"; });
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
        return Object.assign({}, item, { thresholdProgress: progress });
      }),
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
        { label: "排放达标率", value: data.dischargeRate, statusText: "本月模拟口径" },
        { label: "监测点位", value: String(data.environment.length), statusText: "模拟点位" },
        { label: "异常 / 关注", value: String(alertPoints.length), statusText: "需巡查" },
        { label: "危废库存", value: data.waste.stock, statusText: "演示读数" }
      ],
      alarmKinds: Array.from(new Set(data.alarms.map(function (item) { return item.type; }))).map(function (type) {
        return { name: type, count: data.alarms.filter(function (item) { return item.type === type; }).length };
      })
    };
  }

  window.HangyuSafetyModel = { createViewModel: createViewModel };
})();
