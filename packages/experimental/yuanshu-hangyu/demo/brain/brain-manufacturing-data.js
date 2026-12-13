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
  /** 运行分页明细：产出、能耗、缺陷与齐套，各厂合计与当班场景保持同一口径。 */
  var ops={
    hefei:{
      production:{plan:[360,360,380,380,360,340,360],actual:[352,338,371,362,349,347,280],wip:186,bottleneck:"精加工",bottleneckLoad:92,perCapita:9.3,
        processes:[{name:"下料",plan:360,done:352},{name:"粗加工",plan:360,done:344},{name:"精加工",plan:360,done:286},{name:"热处理协同",plan:120,done:68},{name:"终检放行",plan:96,done:96}],
        teams:[{name:"精加工一班",plan:200,done:184},{name:"检测放行班",plan:96,done:96},{name:"热处理协同岗",plan:64,done:0}]},
      equipment:{oee:71.8,energyUnit:8.2,energy:[2886,2772,3042,2968,2862,2845,2296],
        downtime:[{name:"待前序等待",hours:3.4},{name:"换型调整",hours:1.8},{name:"刀具更换",hours:0.9},{name:"点检保养",hours:0.6},{name:"其他停机",hours:0.3}],
        maintenance:"MC-017 精度点检 12-12 10:00—14:00；热处理协同批次到位后优先补产"},
      quality:{rework:1.1,scrap:0.5,complaints:0,reworkTrend:[2.4,2.1,1.9,1.6,1.3,1.1],
        defects:[{name:"尺寸超差",value:18},{name:"表面划伤",value:11},{name:"装配间隙",value:7},{name:"材料批次",value:4},{name:"其他",value:3}],
        cost:{rework:86,scrap:24,screening:12},
        batches:[{id:"BT-HF-1207-01",orderId:"HY-018",qty:96,state:"已放行",note:"报告已复核，放行记录待签收"},{id:"BT-HF-1206-02",orderId:"HY-025",qty:184,state:"待复核",note:"等待六安批次配套检验"},{id:"BT-HF-1205-03",orderId:"HY-018",qty:88,state:"已放行",note:"客户抽检通过"}],
        note:"本月零客诉；HY-025 需与六安、天津对齐追溯批号"},
      material:{turns:6.4,inventory:5200,shortages:[{item:"HY-025 热处理批次",need:"412 件",state:"未交接",eta:"12-08 10:00",owner:"六安生产"}],
        suppliers:[{name:"江苏精铸",otd:94.2},{name:"宁波锻件",otd:91.5},{name:"无锡型材",otd:89.8},{name:"常州涂层",otd:95.6}],
        trend:[83.3,83.3,91.7,91.7,83.3,91.7,91.7],
        arrivals:[{name:"HY-018 尾批坯料",qty:"320 件",date:"12-08",state:"在途"},{name:"HY-025 热处理批次",qty:"412 件",date:"12-08",state:"待交接"}]}
    },
    tianjin:{
      production:{plan:[320,320,340,340,320,300,320],actual:[318,306,332,326,314,312,288],wip:142,bottleneck:"配套检测",bottleneckLoad:88,perCapita:11.1,
        processes:[{name:"配套加工",plan:168,done:168},{name:"配套检测",plan:120,done:120},{name:"连接件精整",plan:32,done:0}],
        teams:[{name:"配套加工班",plan:168,done:168},{name:"配套检测班",plan:120,done:120},{name:"精整准备班",plan:32,done:0}]},
      equipment:{oee:82.4,energyUnit:5.6,energy:[1781,1714,1859,1826,1758,1747,1613],
        downtime:[{name:"待总成配套",hours:2.1},{name:"换型调整",hours:1.2},{name:"点检保养",hours:0.7},{name:"刀具更换",hours:0.5},{name:"其他停机",hours:0.2}],
        maintenance:"TJ-02 检测台校准窗口 12-12；精整换型按 023-A 交付前置排"},
      quality:{rework:0.6,scrap:0.3,complaints:0,reworkTrend:[1.4,1.2,1,0.9,0.7,0.6],
        defects:[{name:"尺寸超差",value:6},{name:"表面缺陷",value:4},{name:"装配间隙",value:3},{name:"材料批次",value:2},{name:"其他",value:1}],
        cost:{rework:34,scrap:9,screening:6},
        batches:[{id:"BT-TJ-1207-01",orderId:"HY-025",qty:120,state:"已放行",note:"检测报告已复核，待合肥接收"},{id:"BT-TJ-1206-02",orderId:"HY-021",qty:168,state:"已放行",note:"配套件点检表已签收"},{id:"BT-TJ-1205-03",orderId:"HY-023",qty:84,state:"已放行",note:"客户抽检通过"}],
        note:"本月零客诉；配套检测资料需牵头厂接收确认"},
      material:{turns:5.2,inventory:3100,shortages:[],
        suppliers:[{name:"无锡型材",otd:96.8},{name:"常州涂层",otd:96},{name:"江苏精铸",otd:96.2},{name:"宁波锻件",otd:95.4}],
        trend:[100,100,90,100,100,100,100],
        arrivals:[{name:"HY-021 总成配套件",qty:"480 件",date:"12-12",state:"待到货"},{name:"HY-023 精整坯件",qty:"216 件",date:"12-09",state:"在途"}]}
    },
    nanchang:{
      production:{plan:[240,240,260,260,240,220,240],actual:[236,228,244,240,118,124,152],wip:96,bottleneck:"结构件成形",bottleneckLoad:88,perCapita:6.6,
        processes:[{name:"结构件成形",plan:176,done:112},{name:"备用单元加工",plan:40,done:40},{name:"首件确认",plan:24,done:0}],
        teams:[{name:"成形一班",plan:176,done:112},{name:"备用单元班",plan:40,done:40},{name:"首件检验组",plan:24,done:0}]},
      equipment:{oee:63.5,energyUnit:9.8,energy:[2313,2234,2391,2352,1156,1215,1490],
        downtime:[{name:"缺料待机",hours:3.5},{name:"压空管路检修",hours:0.8},{name:"换型调整",hours:0.6},{name:"点检保养",hours:0.4},{name:"其他停机",hours:0.2}],
        maintenance:"NC-01 成形机保养 12-13；补料复产前先确认压空管路复查"},
      quality:{rework:1.8,scrap:0.9,complaints:1,reworkTrend:[1.2,1.4,1.5,1.7,1.9,1.8],
        defects:[{name:"成形回弹",value:24},{name:"尺寸超差",value:15},{name:"材料批次",value:12},{name:"表面缺陷",value:9},{name:"其他",value:5}],
        cost:{rework:112,scrap:38,screening:18},
        batches:[{id:"BT-NC-1207-01",orderId:"HY-021",qty:112,state:"待复核",note:"补料复产后需重新首件确认"},{id:"BT-NC-1204-02",orderId:"HY-021",qty:228,state:"已放行",note:"回弹参数已调整"}],
        note:"1 起客诉跟踪（成形回弹）；复产前重新首件确认"},
      material:{turns:4.8,inventory:3600,shortages:[{item:"HY-021 坯料",need:"420 件",state:"未到货",eta:"12-10 承诺",owner:"采购 / 供应商"},{item:"HY-021 辅料涂层",need:"80 kg",state:"待到货",eta:"12-09",owner:"采购"}],
        suppliers:[{name:"宁波锻件",otd:86.2},{name:"江苏精铸",otd:88.4},{name:"无锡型材",otd:90.1},{name:"常州涂层",otd:92.6}],
        trend:[77.8,77.8,88.9,77.8,66.7,77.8,77.8],
        arrivals:[{name:"HY-021 坯料 首批",qty:"420 件",date:"12-10",state:"待回执"},{name:"压空管路备件",qty:"2 套",date:"12-09",state:"在途"}]}
    },
    luan:{
      production:{plan:[280,280,300,300,280,260,280],actual:[268,242,276,264,96,138,204],wip:118,bottleneck:"壳体热处理",bottleneckLoad:96,perCapita:9.7,
        processes:[{name:"壳体热处理",plan:200,done:144},{name:"替代炉试炉",plan:60,done:60},{name:"温控验收",plan:20,done:0}],
        teams:[{name:"热处理一班",plan:200,done:144},{name:"替代炉试炉组",plan:60,done:60},{name:"质量验收组",plan:20,done:0}]},
      equipment:{oee:58.2,energyUnit:14.2,energy:[3806,3436,3919,3749,1363,1960,2897],
        downtime:[{name:"温控偏差停机",hours:3.8},{name:"炉区复产检查",hours:1.6},{name:"换炉次准备",hours:0.9},{name:"点检保养",hours:0.5},{name:"其他停机",hours:0.3}],
        maintenance:"HT-02 校准试炉报告待质量验收；HT-03 替代窗口未批准，不得自行改派"},
      quality:{rework:2.4,scrap:0.8,complaints:0,reworkTrend:[2,2.2,2.3,2.5,2.6,2.4],
        defects:[{name:"硬度不符",value:19},{name:"表面氧化",value:14},{name:"尺寸变形",value:11},{name:"材料批次",value:8},{name:"其他",value:4}],
        cost:{rework:168,scrap:46,screening:22},
        batches:[{id:"BT-LA-1207-01",orderId:"HY-025",qty:144,state:"待验收",note:"试炉报告待质量验收，暂不放行"},{id:"BT-LA-1204-02",orderId:"HY-025",qty:268,state:"已放行",note:"客户抽检通过"},{id:"BT-LA-1202-03",orderId:"HY-025",qty:96,state:"停线复核",note:"硬度不符批次隔离待处置"}],
        note:"硬度不符集中在温控偏差班次；复产后按炉次逐批复核"},
      material:{turns:3.9,inventory:2800,shortages:[],
        suppliers:[{name:"宁波锻件",otd:86.4},{name:"江苏精铸",otd:87.8},{name:"常州涂层",otd:89.2},{name:"无锡型材",otd:90.4}],
        trend:[100,100,100,87.5,100,100,100],
        arrivals:[{name:"HT-03 备用炉备件",qty:"1 套",date:"12-08",state:"在途"},{name:"HY-025 后续坯料",qty:"260 件",date:"12-09",state:"在途"}]}
    },
  };
  Object.keys(ops).forEach(function(id){profiles[id].ops=ops[id];});
  var transfers=[
    {id:"X-025-1",orderId:"HY-025",from:"luan",to:"hefei",content:"热处理批次 / 质量放行单",due:"12-08 10:00",state:"待恢复承诺",owner:"六安生产负责人 → 合肥计划负责人",impact:"后序精加工开工窗口受阻",next:"复核 HT-02 试炉验收；HT-03 为待确认替代方案"},
    {id:"X-025-2",orderId:"HY-025",from:"tianjin",to:"hefei",content:"配套检测结果 / 追溯批号",due:"12-10 14:00",state:"待接收确认",owner:"天津质量负责人 → 合肥质量负责人",impact:"牵头厂需确认检测资料完整性",next:"核对报告版本与批号，补齐接收回执"},
    {id:"X-021-1",orderId:"HY-021",from:"nanchang",to:"tianjin",content:"成形批次 / 配套交接计划",due:"12-12 16:00",state:"待到货承诺",owner:"南昌计划负责人 → 天津生产负责人",impact:"配套加工完成后，总成衔接仍有缺料风险",next:"采购回传补料时间后，两厂共同复核交接日期"},
  ];
  data.manufacturing={profiles:profiles,transfers:transfers,opsMeta:{days:["12-01","12-02","12-03","12-04","12-05","12-06","12-07"],months:["7 月","8 月","9 月","10 月","11 月","12 月"]},asOf:"2026-12-07 16:00",start:"2026-12-07",end:"2026-12-13"};
})();
