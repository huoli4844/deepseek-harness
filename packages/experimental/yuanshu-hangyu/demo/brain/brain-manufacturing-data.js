/** 厂长驾驶舱独立仿真排程与保障数据；只关联已有订单资源，不生成生产指令或后台写入。 */
(function () {
  "use strict";
  var data=window.HangyuOperating;
  var profiles={
    hefei:{shiftPlan:360,staffPlan:32,staffActual:30,kitReady:11,kitTotal:12,inspectionDone:7,inspectionTotal:8,
      focus:"六安热处理交接决定后序加工窗口",material:"HY-025 后续热处理批次未交接，其他重点工单已齐套",people:"精加工岗位缺 2 人，支援需核对五轴操作资质",quality:"终检报告已复核；批次放行记录待签收",safety:"安全巡检 7 / 8 项，消防通道复查待闭环",
      tasks:[{id:"HF-01",workOrderId:"WO-025-B",label:"精加工 · 025-B",equipmentId:"EQ-HF-01",start:"2026-12-08",end:"2026-12-11",state:"待前序",reason:"六安批次未交接；窗口为计划，开工条件尚未满足"},{id:"HF-02",workOrderId:"WO-018-A",label:"终检 · 018-A",equipmentId:"EQ-HF-02",start:"2026-12-07",end:"2026-12-09",state:"执行中",reason:"检验报告已复核，按交付窗口完成放行"},{id:"HF-03",label:"MC-017 点检",equipmentId:"EQ-HF-01",start:"2026-12-12",end:"2026-12-13",state:"计划保养",reason:"预留润滑与精度点检窗口，不占用当前加工计划"}]},
    tianjin:{shiftPlan:320,staffPlan:26,staffActual:26,kitReady:10,kitTotal:10,inspectionDone:8,inspectionTotal:8,
      focus:"兼顾独立订单交付与两项跨厂配套",material:"重点工单齐套，协同总成仍等待南昌批次",people:"当班岗位已到位，检测与加工人员按资格排班",quality:"配套检测报告已复核，等待牵头厂接收确认",safety:"安全巡检 8 / 8 项，能源保障正常",
      tasks:[{id:"TJ-01",workOrderId:"WO-021-B",label:"配套加工 · 021-B",equipmentId:"EQ-TJ-01",start:"2026-12-07",end:"2026-12-09",state:"执行中",reason:"配套任务执行中；总成交接受南昌来料影响"},{id:"TJ-02",workOrderId:"WO-025-C",label:"配套检测 · 025-C",equipmentId:"EQ-TJ-02",start:"2026-12-07",end:"2026-12-10",state:"执行中",reason:"保留合肥壳体协同订单的检测窗口"},{id:"TJ-03",workOrderId:"WO-023-A",label:"连接件精整 · 023-A",equipmentId:"EQ-TJ-01",start:"2026-12-10",end:"2026-12-13",state:"计划接续",reason:"前序配套加工结束后换型，交付日期 12 月 14 日"}]},
    nanchang:{shiftPlan:240,staffPlan:24,staffActual:23,kitReady:7,kitTotal:9,inspectionDone:6,inspectionTotal:8,
      focus:"缺料恢复时间决定本周成形计划",material:"HY-021 坯料延迟，补料承诺待采购回执",people:"成形班组缺 1 人；备用加工单元有支援岗位",quality:"首件检验需在补料复产后重新确认",safety:"安全巡检 6 / 8 项，压空管路复查待完成",
      tasks:[{id:"NC-01",workOrderId:"WO-021-A",label:"结构件成形 · 021-A",equipmentId:"EQ-NC-01",start:"2026-12-08",end:"2026-12-12",state:"缺料等待",reason:"补料时间未确认，排程窗口暂不代表可开工"},{id:"NC-02",label:"备用单元点检",equipmentId:"EQ-NC-02",start:"2026-12-07",end:"2026-12-08",state:"支援准备",reason:"设备点检与支援技能核对，不替代成形工艺"},{id:"NC-03",label:"成形机保养",equipmentId:"EQ-NC-01",start:"2026-12-13",end:"2026-12-13",state:"计划保养",reason:"检修窗口如需变更，应先复核复产计划"}]},
    luan:{shiftPlan:280,staffPlan:22,staffActual:21,kitReady:8,kitTotal:8,inspectionDone:5,inspectionTotal:7,
      focus:"恢复热处理能力，保障合肥后序衔接",material:"重点工单物料已齐套，当前瓶颈为温控校准",people:"设备工程师处理中，热处理岗位缺 1 人",quality:"HT-02 试炉报告待验收，验收前不得恢复批次放行",safety:"安全巡检 5 / 7 项，炉区复产检查尚未闭环",
      tasks:[{id:"LA-01",workOrderId:"WO-025-A",label:"壳体热处理 · 025-A",equipmentId:"EQ-LA-01",start:"2026-12-08",end:"2026-12-11",state:"设备受阻",reason:"温控偏差，校准和质量验收前不能按计划开工"},{id:"LA-02",label:"HT-02 校准试炉",equipmentId:"EQ-LA-01",start:"2026-12-07",end:"2026-12-07",state:"待验收",reason:"孙强已提交诊断记录，试炉报告待质量验收"},{id:"LA-03",label:"HT-03 替代窗口",equipmentId:"EQ-LA-02",start:"2026-12-08",end:"2026-12-10",state:"待人工确认",reason:"仅为备选方案；资质和炉次窗口核对后仍需负责人批准，当前未改派"}]},
  };
  var transfers=[
    {id:"X-025-1",orderId:"HY-025",from:"luan",to:"hefei",content:"热处理批次 / 质量放行单",due:"12-08 10:00",state:"待恢复承诺",owner:"六安生产负责人 → 合肥计划负责人",impact:"后序精加工开工窗口受阻",next:"复核 HT-02 试炉验收；HT-03 为待确认替代方案"},
    {id:"X-025-2",orderId:"HY-025",from:"tianjin",to:"hefei",content:"配套检测结果 / 追溯批号",due:"12-10 14:00",state:"待接收确认",owner:"天津质量负责人 → 合肥质量负责人",impact:"牵头厂需确认检测资料完整性",next:"核对报告版本与批号，补齐接收回执"},
    {id:"X-021-1",orderId:"HY-021",from:"nanchang",to:"tianjin",content:"成形批次 / 配套交接计划",due:"12-12 16:00",state:"待到货承诺",owner:"南昌计划负责人 → 天津生产负责人",impact:"配套加工完成后，总成衔接仍有缺料风险",next:"采购回传补料时间后，两厂共同复核交接日期"},
  ];
  data.manufacturing={profiles:profiles,transfers:transfers,asOf:"2026-12-07 16:00",start:"2026-12-07",end:"2026-12-13"};
})();
