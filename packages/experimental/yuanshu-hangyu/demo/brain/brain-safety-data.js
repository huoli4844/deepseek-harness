/** 安全与环保演示数据源：提供虚构监控记录和公开素材，不连接现场设备或后台接口。 */
(function () {
  "use strict";

  window.HangyuSafetyData = {
    safeDays: 328,
    cameras: [
      { id: "CAM-01", name: "装配车间全景", location: "合肥一厂 · 装配区", state: "在线", video: "assets/safety/camera-wide.mp4", sourceId: "38806070" },
      { id: "CAM-02", name: "自动化设备工位", location: "合肥一厂 · 设备区", state: "在线", video: "assets/safety/camera-machinery.mp4", sourceId: "32386600" },
      { id: "CAM-03", name: "包装流水线", location: "合肥一厂 · 包装区", state: "在线", video: "assets/safety/camera-packaging.mp4", sourceId: "10615247" },
      { id: "CAM-04", name: "东侧物流通道", location: "合肥一厂 · 物流区", state: "维护", video: "", sourceId: "" }
    ],
    alarms: [
      { type: "未佩戴护目镜", time: "14:28:16", area: "总装车间 A 区", level: "一般", state: "待确认", camera: "CAM-01" },
      { type: "通道占用", time: "14:12:43", area: "东侧物流通道", level: "较大", state: "处理中", camera: "CAM-04" },
      { type: "人员靠近设备", time: "13:56:08", area: "热处理炉前", level: "一般", state: "已处置", camera: "CAM-02" },
      { type: "危化品区域滞留", time: "13:21:35", area: "危化品暂存间", level: "较大", state: "已处置", camera: "CAM-03" },
      { type: "未佩戴安全帽", time: "12:48:51", area: "总装车间 A 区", level: "一般", state: "已处置", camera: "CAM-01" }
    ],
    alarmTrend: [
      { day: "12-09", count: 4 },
      { day: "12-10", count: 6 },
      { day: "12-11", count: 3 },
      { day: "12-12", count: 7 },
      { day: "12-13", count: 5 },
      { day: "12-14", count: 2 },
      { day: "12-15", count: 5 }
    ],
    hazards: [
      { id: "HD-05", desc: "配电柜前堆放包装纸箱", area: "总装车间 A 区", level: "较大", owner: "李建国", due: "12-14", state: "已超期" },
      { id: "HD-06", desc: "灭火器压力表指针低于绿区", area: "包装车间 B 区", level: "一般", owner: "王强", due: "12-16", state: "整改中" },
      { id: "HD-07", desc: "应急照明灯故障", area: "危化品暂存间", level: "较大", owner: "赵敏", due: "12-17", state: "整改中" },
      { id: "HD-03", desc: "检修平台护栏螺栓松动", area: "设备区 2F", level: "一般", owner: "陈磊", due: "12-12", state: "已闭环" },
      { id: "HD-02", desc: "地面油污未及时清理", area: "装配区", level: "一般", owner: "刘洋", due: "12-11", state: "已闭环" }
    ],
    patrol: {
      planned: 6,
      done: 5,
      routes: [
        { name: "装配区早间巡检", time: "08:00", state: "已完成" },
        { name: "设备区运行点检", time: "10:00", state: "已完成" },
        { name: "危化品暂存间检查", time: "11:30", state: "已完成" },
        { name: "包装车间 B 区巡检", time: "13:00", state: "已完成" },
        { name: "污水总排口巡查", time: "13:40", state: "已完成" },
        { name: "夜班东侧通道巡检", time: "02:00", state: "漏检" }
      ],
      peopleOnSite: 246,
      contractors: 12,
      specialOpsOnDuty: 16,
      specialOpsCertified: 18
    },
    environment: [
      { point: "ENV-01", area: "热处理排气口", metric: "颗粒物", value: 18, unit: "mg/m³", limit: 30, state: "正常", time: "14:32:08", trend: [15, 16, 14, 18, 17, 19, 18], sim: { min: 10, max: 29, step: 2.2, decimals: 0 } },
      { point: "ENV-02", area: "喷涂废气出口", metric: "VOCs", value: 76, unit: "mg/m³", limit: 80, state: "关注", time: "14:31:54", trend: [61, 64, 67, 70, 73, 78, 76], sim: { min: 58, max: 84, step: 3.4, decimals: 0 } },
      { point: "ENV-03", area: "厂界东侧", metric: "噪声", value: 62, unit: "dB(A)", limit: 70, state: "正常", time: "14:31:47", trend: [59, 60, 61, 63, 62, 64, 62], sim: { min: 54, max: 72, step: 2, decimals: 0 } },
      { point: "ENV-04", area: "污水总排口", metric: "pH", value: 6.4, unit: "pH", limit: "6.0–9.0", state: "正常", time: "14:31:32", trend: [6.6, 6.5, 6.4, 6.3, 6.5, 6.4, 6.4], sim: { min: 6.0, max: 8.6, step: 0.14, decimals: 1 } },
      { point: "ENV-05", area: "危废暂存间", metric: "温度", value: 27.8, unit: "℃", limit: 35, state: "正常", time: "14:31:18", trend: [26.8, 27.1, 27.3, 27.4, 27.6, 27.9, 27.8], sim: { min: 24, max: 34, step: 0.45, decimals: 1 } }
    ],
    liveSafety: {
      name: "厂区安全指数",
      unit: "分",
      trend: [88, 89, 87, 90, 91, 90, 92, 91, 93, 92, 94, 93],
      sim: { min: 80, max: 97, step: 2.4, decimals: 0 }
    },
    dischargeRate: "98.6%",
    energy: [
      { name: "用电量", value: "4.6", unit: "万kWh", delta: "+3.2%", up: true },
      { name: "用水量", value: "820", unit: "吨", delta: "-5.1%", up: false },
      { name: "天然气", value: "2,150", unit: "m³", delta: "+1.8%", up: true }
    ],
    waste: {
      stock: "3.2 吨",
      transfers: 2,
      transferNote: "本月转移联单已归档",
      permits: [
        { name: "排污许可证", expire: "2027-05-31", state: "正常" },
        { name: "安全生产标准化证书", expire: "2026-03-15", state: "即将到期" }
      ]
    }
  };
})();
