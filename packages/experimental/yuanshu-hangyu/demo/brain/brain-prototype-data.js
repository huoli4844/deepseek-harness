/** 智慧脑独立仿真场景数据；仅供原型演示，不连接生产系统或混入实时数据。 */
(function () {
  "use strict";
  var factories = [
    { id: "hefei", name: "合肥工厂", zone: "安徽 · 精密制造中心", role: "精密加工 / 总装交付", equipment: 42, running: 36, standby: 3, maintenance: 2, fault: 1,
      people: 146, present: 138, orders: 12, output: 864, target: 1000, quality: 99.2, load: 86, energy: 1280,
      position: [73, 59], status: "运行中", focus: "五轴加工中心主轴温升预警", lines: [["精密加工线", 92, "运行"], ["部件装配线", 85, "运行"], ["综合检测线", 68, "换型"]] },
    { id: "luan", name: "六安工厂", zone: "安徽 · 成形制造中心", role: "成形制造 / 热处理", equipment: 32, running: 27, standby: 3, maintenance: 2, fault: 0,
      people: 108, present: 102, orders: 9, output: 720, target: 800, quality: 98.8, load: 91, energy: 1060,
      position: [66, 56], status: "高负载", focus: "急单插入，热处理窗口已重排", lines: [["热气胀形线", 96, "运行"], ["热处理线", 91, "运行"], ["精整检测线", 83, "运行"]] },
    { id: "xian", name: "西安基地", zone: "陕西 · 研发试制基地", role: "研发试制 / 工艺验证", equipment: 20, running: 13, standby: 4, maintenance: 2, fault: 1,
      people: 62, present: 57, orders: 5, output: 186, target: 240, quality: 99.6, load: 68, energy: 460,
      position: [55, 49], status: "试制中", focus: "新工艺首件验证进行中", lines: [["试制加工线", 74, "运行"], ["材料实验室", 62, "验证"], ["工艺验证线", 68, "运行"]] },
    { id: "chengdu", name: "成都基地", zone: "四川 · 配套制造基地", role: "结构件加工 / 配套协同", equipment: 18, running: 15, standby: 2, maintenance: 1, fault: 0,
      people: 64, present: 61, orders: 7, output: 438, target: 500, quality: 99.1, load: 82, energy: 580,
      position: [49, 64], status: "运行中", focus: "跨厂配套件已发往合肥", lines: [["结构件加工线", 88, "运行"], ["表面处理线", 79, "运行"], ["配套装配线", 80, "运行"]] },
    { id: "south", name: "深圳基地", zone: "广东 · 电子集成基地", role: "电子集成 / 测试交付", equipment: 16, running: 13, standby: 2, maintenance: 1, fault: 0,
      people: 46, present: 40, orders: 6, output: 592, target: 650, quality: 99.5, load: 78, energy: 390,
      position: [73, 81], status: "运行中", focus: "控制组件完成终检，等待转运", lines: [["电子集成线", 84, "运行"], ["可靠性测试线", 72, "测试"], ["组件装配线", 78, "运行"]] },
  ];
  var orders = [
    { code: "HY-025", name: "薄壁成形件", plant: "六安", quantity: 120, progress: 76, stage: "热处理", due: "今日 18:00", level: "紧急" },
    { code: "HY-018", name: "精密支承组件", plant: "合肥", quantity: 80, progress: 92, stage: "终检", due: "今日 16:30", level: "正常" },
    { code: "HY-021", name: "航空结构件", plant: "成都", quantity: 160, progress: 58, stage: "精加工", due: "明日 10:00", level: "协同" },
    { code: "HY-023", name: "控制模块", plant: "深圳", quantity: 60, progress: 84, stage: "可靠性测试", due: "明日 12:00", level: "正常" },
  ];
  var events = [
    { time: "14:32:08", type: "预警", plant: "合肥", text: "MC-017 主轴温升偏高，设备智能体已生成巡检任务", owner: "设备保障组", state: "处理中" },
    { time: "14:31:46", type: "调度", plant: "六安", text: "HY-025 急单进入热处理窗口，关联工单重新排序", owner: "排产智能体", state: "已重排" },
    { time: "14:31:12", type: "协同", plant: "成都 → 合肥", text: "结构配套件完成出库，跨厂转运任务已创建", owner: "物流协同组", state: "运输中" },
    { time: "14:30:38", type: "质量", plant: "深圳", text: "控制模块终检通过，检测记录归入交付证据链", owner: "质量智能体", state: "已闭环" },
    { time: "14:30:05", type: "人员", plant: "合肥", text: "装配岗位技能匹配完成，两名人员转入总装支援", owner: "生产班组长", state: "已确认" },
  ];
  var agents = [
    { name: "调度智能体", task: "五基地协同任务路由", done: 128, queued: 6, load: 64, state: "执行中" },
    { name: "工艺智能体", task: "薄壁件工艺版本复核", done: 86, queued: 3, load: 48, state: "校核中" },
    { name: "排产智能体", task: "六安急单窗口重排", done: 94, queued: 4, load: 87, state: "求解中" },
    { name: "质量智能体", task: "终检记录与证据归档", done: 72, queued: 2, load: 56, state: "执行中" },
    { name: "采购智能体", task: "关键材料到货跟踪", done: 61, queued: 5, load: 42, state: "跟踪中" },
    { name: "仓储智能体", task: "跨厂配套出库核对", done: 108, queued: 2, load: 63, state: "核对中" },
    { name: "交付智能体", task: "交付窗口与订单复核", done: 54, queued: 1, load: 36, state: "复核中" },
  ];
  window.HangyuBrainDemo = { kind: "simulation", factories: factories, orders: orders, events: events, agents: agents };
})();
